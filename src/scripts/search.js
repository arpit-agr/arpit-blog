import { searchExcerpt } from '@utils/searchExcerpt';
import { matchPages } from '@utils/searchPages';
import { checkWords, dropFiller, rewrite } from '@utils/searchFallback';
import { formatShortDay } from '@utils/date';

/**
 * Utility: Debounce
 * https://github.com/antonmedv/textarea/blob/7ab14e5df775a4f5e2d53465c1842889c16f91e4/index.html#L121C3-L127C4
 */
const debounce = (fn, ms) => {
	let timer;
	return function (...args) {
		clearTimeout(timer);
		timer = setTimeout(() => fn.apply(this, args), ms);
	};
};

const KINDS = { notes: 'Note', links: 'Link', articles: 'Article' };
const anyOf = new Intl.ListFormat('en', { type: 'disjunction' });
const quoted = (words) => words.map((word) => `‘${word}’`);
const PAGE_SIZE = 20;
// How long a search runs before screen readers are told it's searching.
const SLOW_SEARCH_MS = 1000;

// Numeronyms the posts spell out. Pagefind doesn't index "a11y" as a
// word, so on its own it loosely matches most of the site.
const ALIASES = { a11y: 'accessibility' };
const expandAliases = (query) =>
	query.replace(
		/[\p{L}\p{N}]+/gu,
		(word) => ALIASES[word.toLowerCase()] ?? word,
	);

class Search {
	constructor() {
		this.searchResults = null;
		this.searchResultsList = null;
		this.searchResultsCount = null;
		this.pagefind = null;
		// Bumped by every search, so one that finishes late can tell
		// a newer one has started and drop its results.
		this.latestSearch = 0;
		this.searchControls = null;
		this.kindButtons = [];
		this.sortButton = null;
		this.searchPages = null;
		this.pages = null;
		this.suggestions = null;
		this.noResults = null;
		this.announcer = null;
		this.moreButton = null;
		// Results found but not shown yet: Show more loads them.
		this.unshown = [];
		this.slowSearch = null;

		this.debouncedSearch = debounce(this.performSearch, 300);
	}

	clearResults() {
		this.searchResultsCount.textContent = 'Results';
		this.searchResultsList.innerHTML = '';
		this.unshown = [];
		this.updateMore();
	}

	escapeHTML(str) {
		if (!str) return '';
		return str.replace(
			/[&<>"']/g,
			(m) =>
				({
					'&': '&amp;',
					'<': '&lt;',
					'>': '&gt;',
					'"': '&quot;',
					"'": '&#39;',
				})[m],
		);
	}

	createResultHTML(result) {
		const kind = result.filters.collection?.[0];
		// The same short day as CompactEntryList, e.g. "13 May 2026".
		const date = formatShortDay(new Date(result.meta.date));

		const url = this.escapeHTML(result.url);
		const title = this.escapeHTML(result.meta.title || result.url);
		// Links carry their site, e.g. "(web.dev)", for the bracket.
		const site = result.meta.site
			? ` <span class="entry-title-source">(${this.escapeHTML(result.meta.site)})</span>`
			: '';
		// Escaped, with the matches in <mark> and without the topics.
		const excerpt = searchExcerpt({
			content: result.content,
			locations: result.weighted_locations,
			tags: result.filters.tag,
			title: result.meta.title,
		});

		return `
			<li class="search-result flow">
				<h3 class="entry-title"><a href="${url}">${title}</a>${site}</h3>
				<p>${excerpt}</p>
				<p class="entry-footer">${KINDS[kind] ?? ''} · <time datetime="${this.escapeHTML(result.meta.date)}">${date}</time></p>
			</li>
		`;
	}

	// A link to this page searching for `query`, with the kinds and sort
	// as they are. A click runs it in place (hydrate); the href is for
	// opening it in a new tab.
	searchLink(query) {
		const url = new URL(window.location);
		url.searchParams.set('q', query);
		const link = document.createElement('a');
		link.href = url;
		link.textContent = query;
		return link;
	}

	/**
	 * The status above the results, and the page title. "Searching…" and
	 * the one-letter hint are only shown: screen readers hear the final
	 * status alone, from the live region, not every step to it.
	 *
	 * `missed` are the words of the query in no entry. With them, `query`
	 * is what was searched instead, and it's a link to that search: "21
	 * results for ‘accessibility’, no matches found for ‘accessibilityx’".
	 */
	updateUI(count, query, isLoading = false, missed = []) {
		let titleText = 'Search';
		// The status either side of the query, where its link may go; with
		// nothing after, there's no query in it.
		let before = 'Results';
		let after = '';

		// "… in notes or links": the "or" says the kinds are a union.
		const kinds = this.pressedKinds();
		const scope = kinds.length ? ` in ${anyOf.format(kinds)}` : '';
		const corrected = missed.length
			? `, no matches found for ${anyOf.format(quoted(missed))}`
			: '';

		if (query.length === 1) {
			before = 'Keep typing: searches start at two letters';
		} else if (isLoading) {
			before = `Searching for ‘${query}’…`;
		} else if (query.length > 1) {
			if (count > 0) {
				const plural = count !== 1 ? 's' : '';
				before = `${count} result${plural} for ‘`;
			} else {
				before = 'No matches found for ‘';
			}
			after = `’${scope}${corrected}`;
		}
		const statusText = after ? `${before}${query}${after}` : before;

		if (after) {
			titleText = `${statusText} - Search`;
			this.announcer.textContent = statusText;
		}
		if (query.length <= 1) this.announcer.textContent = '';
		this.searchResultsCount.replaceChildren(
			...(after
				? [before, missed.length ? this.searchLink(query) : query, after]
				: [before]),
		);
		document.title = `${titleText} | Arpit's Blog`;
	}

	// Pagefind, loaded once: its script, then its index's entry file
	// (init). One promise, so the warm-up on focus and the first search
	// share a download. A failed load is forgotten, so the next search
	// tries again rather than failing for good on one dropped request.
	//
	// The path is a variable so Vite leaves the import to the browser: in
	// dev it would try to resolve /pagefind/ as a module of the project,
	// which isn't there, and fail the whole script.
	getLibrary() {
		const pagefindUrl = '/pagefind/pagefind.js';
		this.pagefind ??= import(/* @vite-ignore */ pagefindUrl)
			.then(async (pagefind) => {
				await pagefind.options({ excerptLength: 35 });
				await pagefind.init();
				return pagefind;
			})
			.catch((error) => {
				console.error('Error loading Pagefind:', error);
				this.pagefind = null;
				return null;
			});
		return this.pagefind;
	}

	// The first search would otherwise wait for Pagefind and the topic
	// and person list to download. Start both as soon as the field is
	// used, before a word is finished.
	warmUp() {
		this.getLibrary();
		this.getPages();
	}

	// While the 300ms debounce waits, fetch the index files this query
	// will need, so the search itself has less to download.
	preload(value) {
		if (value.length < 2) return;
		this.getLibrary().then((pagefind) =>
			pagefind?.preload(expandAliases(value)),
		);
	}

	// The topic and person pages (src/pages/search/pages.json.ts), fetched
	// once. If they can't be had, search goes on with entries alone.
	getPages() {
		this.pages ??= fetch('/search/pages.json')
			.then((response) => response.json())
			.catch((error) => {
				console.error('Error loading topic and person pages:', error);
				return { topics: [], people: [] };
			});
		return this.pages;
	}

	// Each group lists its matches as links with their entry counts, and
	// hides when it has none; the block hides when both do.
	renderPages(pages, query) {
		let any = false;
		for (const section of this.searchPages.querySelectorAll('[data-pages]')) {
			const matches = matchPages(pages[section.dataset.pages] ?? [], query);
			section.querySelector('ul').replaceChildren(
				...matches.map(({ name, url, count }) => {
					const item = document.createElement('li');
					const link = document.createElement('a');
					link.href = url;
					link.textContent = name;
					const total = document.createElement('span');
					total.className = 'count';
					total.textContent = `(${count})`;
					item.append(link, ' ', total);
					return item;
				}),
			);
			section.hidden = matches.length === 0;
			any ||= matches.length > 0;
		}
		this.searchPages.hidden = !any;
	}

	// While a search runs, what's shown belongs to the last query: mark it
	// busy (search-page.css fades it if the wait is noticeable). Screen
	// readers otherwise hear only the final status, so a search slower
	// than a second also announces that it's searching.
	setBusy(value) {
		clearTimeout(this.slowSearch);
		if (value === null) {
			this.searchResults.removeAttribute('aria-busy');
			return;
		}
		this.searchResults.setAttribute('aria-busy', 'true');
		this.slowSearch = setTimeout(() => {
			this.announcer.textContent = `Searching for ‘${value}’…`;
		}, SLOW_SEARCH_MS);
	}

	async performSearch(value) {
		const searchId = ++this.latestSearch;
		const isStale = () => searchId !== this.latestSearch;

		if (value.length > 1) {
			// 1. Show the "Searching..." state immediately
			this.updateUI(0, value, true);
			this.searchResults.classList.remove('hidden');
			this.suggestions.hidden = true;
			this.setBusy(value);

			const [pagefind, pages] = await Promise.all([
				this.getLibrary(),
				this.getPages(),
			]);
			if (isStale()) return;
			if (!pagefind) {
				// Pagefind didn't download. Say so, rather than "Searching…"
				// for ever; the next search tries again.
				this.setBusy(null);
				this.searchResultsCount.textContent =
					'Search couldn’t load. Check your connection and try again.';
				this.announcer.textContent = this.searchResultsCount.textContent;
				return;
			}

			const kinds = this.pressedKinds();
			const run = (query) =>
				pagefind.search(query, {
					// Always a collection filter: an empty `any` matches every
					// kind, and Pagefind only counts by kind when filtering.
					filters: { collection: { any: kinds } },
					// Without a sort, Pagefind ranks by relevance.
					...(this.newestFirst() && { sort: { date: 'desc' } }),
				});
			// Only the first page's data loads now (each result is a fetch);
			// the rest wait for Show more. Loaded before the old results go,
			// so the list never flashes empty.
			const load = (search) =>
				Promise.all(search.results.slice(0, PAGE_SIZE).map((r) => r.data()));

			// Filler ("why is", "the") left out, as Pagefind would otherwise
			// want it in every result. In quotes, the words are the phrase.
			const exact = value.includes('"');
			let query = exact
				? expandAliases(value)
				: dropFiller(expandAliases(value));
			let search = await run(query);
			if (isStale()) return;
			let firstPage = await load(search);
			if (isStale()) return;

			// A word in no entry, Pagefind cuts short and searches anyway
			// ("inclusive" finds "in"): search without it, or for the word
			// it's close to, and say so (@utils/searchFallback). A query
			// in quotes is exact already, so it can't fall back.
			let missed = [];
			if (!exact) {
				const checks = await checkWords(
					query,
					firstPage.flatMap((result) => {
						const content = result.content.split(/\s+/);
						return result.locations.map((i) => content[i] ?? '');
					}),
					async (word) =>
						(await pagefind.search(`"${word}"`)).results.length > 0,
				);
				if (isStale()) return;
				const rewritten = rewrite(checks);
				if (rewritten !== null) {
					// With nothing left to search for, there are simply no
					// matches: the status says so, nothing more to explain.
					if (rewritten) {
						missed = checks
							.filter((c) => c.status !== 'found')
							.map((c) => c.word);
						query = rewritten;
						search = await run(query);
						if (isStale()) return;
						firstPage = await load(search);
						if (isStale()) return;
					} else {
						search = { results: [], unfilteredResultCount: 0 };
						firstPage = [];
					}
				}
			}

			this.renderPages(pages, expandAliases(value));
			this.searchResultsList.innerHTML = firstPage
				.map((result) => this.createResultHTML(result))
				.join('');
			this.unshown = search.results.slice(PAGE_SIZE);
			this.updateMore();

			// Each kind's count ignores the kinds pressed, so it says what
			// pressing it would add. With no match at all there is nothing
			// to filter, so the controls go; with a filter pressed they
			// stay, or there'd be no way to unpress it.
			const totals = search.totalFilters?.collection ?? {};
			for (const button of this.kindButtons) {
				const total = totals[button.value] ?? 0;
				button.querySelector('.count').textContent = `(${total})`;
				// Dimmed, not disabled: a pressed kind can reach 0 as the
				// query changes, and it still has to be unpressable.
				button.toggleAttribute('data-empty', total === 0);
			}
			this.searchControls.hidden =
				search.unfilteredResultCount === 0 && kinds.length === 0;

			// 2. Update with the actual results
			const count = search.results.length;
			this.setBusy(null);
			// After a rewrite, the count is for what was searched.
			this.updateUI(count, missed.length ? query : value, false, missed);
			this.searchResultsList.classList.toggle(
				'search-results-notfound',
				count === 0,
			);

			// No match isn't the end: other words, the topic and people
			// pages, or the same search on DuckDuckGo (as without JavaScript).
			this.noResults.hidden = count > 0;
			const elsewhere = new URL('https://duckduckgo.com/');
			elsewhere.searchParams.set('q', value);
			elsewhere.searchParams.set('sites', 'arpit.blog');
			this.noResults.querySelector('.search-elsewhere').href = elsewhere;
		} else {
			this.setBusy(null);
			this.clearResults();
			this.suggestions.hidden = false;
			this.updateUI(0, value);
			// One letter: only the status shows, asking for another.
			const oneLetter = value.length === 1;
			this.searchResults.classList.toggle('hidden', !oneLetter);
			this.searchPages.hidden = true;
			this.searchControls.hidden = true;
			this.noResults.hidden = true;
		}
	}

	// "Show 20 more", or as many as are left; hidden when none are.
	updateMore() {
		const next = Math.min(this.unshown.length, PAGE_SIZE);
		this.moreButton.hidden = next === 0;
		this.moreButton.textContent = `Show ${next} more`;
	}

	// The next page, after the ones shown. Focus goes to its first result,
	// so a keyboard carries on where the list grew rather than at the
	// button, which has moved down or gone.
	async showMore() {
		const searchId = this.latestSearch;
		const page = this.unshown.slice(0, PAGE_SIZE);
		// Says it's working. aria-disabled, not disabled: a disabled button
		// drops keyboard focus, and the click handler ignores it meanwhile.
		if (this.moreButton.getAttribute('aria-disabled') === 'true') return;
		this.moreButton.setAttribute('aria-disabled', 'true');
		this.moreButton.textContent = 'Loading…';

		const results = await Promise.all(page.map((r) => r.data()));
		this.moreButton.removeAttribute('aria-disabled');
		if (searchId !== this.latestSearch) return;

		const firstNew = this.searchResultsList.children.length;
		this.searchResultsList.insertAdjacentHTML(
			'beforeend',
			results.map((result) => this.createResultHTML(result)).join(''),
		);
		this.unshown = this.unshown.slice(page.length);
		this.updateMore();
		this.searchResultsList.children[firstNew]?.querySelector('a')?.focus();
	}

	pressedKinds() {
		return this.kindButtons
			.filter((button) => button.getAttribute('aria-pressed') === 'true')
			.map((button) => button.value);
	}

	newestFirst() {
		return this.sortButton?.getAttribute('aria-pressed') === 'true';
	}

	// The query, kinds and sort live in the URL (?q=css&kind=notes,links
	// &sort=newest), so a search can be shared or come back to.
	updateURL(query) {
		const url = new URL(window.location);
		const set = (key, value) =>
			value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
		set('q', query);
		set('kind', this.pressedKinds().join(','));
		set('sort', this.newestFirst() ? 'newest' : '');
		window.history.replaceState({}, '', url);
	}

	hydrate() {
		const form = document.getElementById('search-form');
		const text = document.getElementById('search-term');
		const clearButton = document.querySelector('.clear-btn');

		this.searchResults = document.getElementById('search-results');
		this.searchResultsList = document.getElementById('search-results-list');
		this.searchResultsCount = document.getElementById('search-results-count');
		this.searchControls = document.querySelector('.search-controls');
		this.searchPages = document.querySelector('.search-pages');
		this.suggestions = document.querySelector('.search-suggestions');
		this.noResults = document.querySelector('.search-noresults');
		this.announcer = document.getElementById('search-announcer');
		this.moreButton = document.querySelector('.search-more');
		this.moreButton.addEventListener('click', () => this.showMore());

		const toolbar = this.searchControls?.querySelector('[role="toolbar"]');
		this.kindButtons = Array.from(toolbar?.querySelectorAll('button') ?? []);
		this.sortButton = this.searchControls?.querySelector('[name="sort"]');

		// Arrow keys between the kinds come from focusgroup. Where it isn't
		// built in, load the polyfill (as book-filters.js does).
		const supportsFocusgroup =
			'focusgroup' in HTMLElement.prototype ||
			'focusGroup' in HTMLElement.prototype;
		if (toolbar && !supportsFocusgroup) {
			import('@microsoft/focusgroup-polyfill/shadowless').then(({ polyfill }) =>
				polyfill(toolbar),
			);
		}

		const params = new URLSearchParams(window.location.search);
		const initialKinds = (params.get('kind') ?? '').split(',');
		for (const button of this.kindButtons) {
			button.setAttribute(
				'aria-pressed',
				String(initialKinds.includes(button.value)),
			);
		}
		this.sortButton?.setAttribute(
			'aria-pressed',
			String(params.get('sort') === 'newest'),
		);

		// A kind or the sort changes the search at once: no typing to wait for.
		this.searchControls?.addEventListener('click', (event) => {
			const button = event.target.closest('button');
			if (!button) return;

			const pressed = button.getAttribute('aria-pressed') === 'true';
			button.setAttribute('aria-pressed', String(!pressed));

			this.updateURL(text.value);
			this.performSearch(text.value);
		});

		// Clear does nothing on an empty field, so it says so.
		const updateClear = () => {
			if (clearButton) clearButton.disabled = !text.value;
		};

		// A suggestion searches here and now, without reloading the page.
		// It hides once the search runs, so focus goes back to the field.
		this.suggestions.addEventListener('click', (event) => {
			const link = event.target.closest('a');
			if (!link) return;
			event.preventDefault();

			text.value = link.textContent;
			this.updateURL(text.value);
			updateClear();
			this.performSearch(text.value);
			text.focus();
		});

		// So does the corrected search the status links to: its words go
		// in the field, ready to type on from.
		this.searchResultsCount.addEventListener('click', (event) => {
			const link = event.target.closest('a');
			if (!link) return;
			event.preventDefault();

			text.value = link.textContent;
			this.updateURL(text.value);
			updateClear();
			this.performSearch(text.value);
			text.focus();
		});

		if (form) form.addEventListener('submit', (e) => e.preventDefault());

		if (text) {
			text.addEventListener('focus', () => this.warmUp(), { once: true });

			text.addEventListener('input', (event) => {
				const value = event.target.value;
				this.debouncedSearch(value);
				this.preload(value);
				this.updateURL(value);
				updateClear();
				// The status says it's searching from the first keystroke, not
				// from when the debounce ends. The fade waits for the search
				// itself (setBusy): from here, typing a word on a fast
				// connection would fade the results for no wait at all.
				if (value.length > 1) this.updateUI(0, value, true);
			});

			const initialQuery = params.get('q');
			if (initialQuery) {
				text.value = initialQuery;
				this.performSearch(initialQuery);
			} else {
				// Arriving with nothing to search: offer some, and be ready
				// to type. Warmed up here too: focus() fires no focus event
				// while the window itself isn't focused.
				this.suggestions.hidden = false;
				text.focus();
				this.warmUp();
			}
			updateClear();
		}

		if (clearButton) {
			clearButton.addEventListener('click', () => {
				if (text) {
					text.value = '';
					text.dispatchEvent(new Event('input', { bubbles: true }));
					text.focus();
				}
			});
		}
	}
}

const search = new Search();
search.hydrate();
