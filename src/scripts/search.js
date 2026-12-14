import { searchExcerpt } from '@utils/searchExcerpt';
import { matchPages } from '@utils/searchPages';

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

		this.debouncedSearch = debounce(this.performSearch, 300);
	}

	clearResults() {
		this.searchResultsCount.textContent = 'Results';
		this.searchResultsList.innerHTML = '';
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
		const date = new Intl.DateTimeFormat('en-IN', {
			year: 'numeric',
			month: 'long',
			day: 'numeric',
			timeZone: 'Asia/Kolkata',
		}).format(new Date(result.meta.date));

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
		});

		return `
			<li class="search-result flow">
				<h3 class="entry-title"><a href="${url}">${title}</a>${site}</h3>
				<p>${excerpt}</p>
				<p class="entry-footer">${KINDS[kind] ?? ''} · <time datetime="${this.escapeHTML(result.meta.date)}">${date}</time></p>
			</li>
		`;
	}

	/**
	 * Updates the UI text.
	 * Added a 'isLoading' parameter to handle the "Searching..." state.
	 */
	updateUI(count, query, isLoading = false) {
		let statusText = 'Results';
		let titleText = 'Search';

		// "… in notes or links": the "or" says the kinds are a union.
		const kinds = this.pressedKinds();
		const scope = kinds.length ? ` in ${anyOf.format(kinds)}` : '';

		if (isLoading) {
			statusText = `Searching for '${query}'...`;
		} else if (query && query.length > 1) {
			if (count > 0) {
				const plural = count !== 1 ? 's' : '';
				statusText = `${count} result${plural} for '${query}'${scope}`;
			} else {
				statusText = `No matches found for '${query}'${scope}`;
			}
			titleText = `${statusText} - Search`;
		}

		this.searchResultsCount.textContent = statusText;
		document.title = `${titleText} | Arpit's Blog`;
	}

	async getLibrary() {
		if (!this.pagefind) {
			try {
				this.pagefind = await import('/pagefind/pagefind.js');
				await this.pagefind.options({ excerptLength: 35 });
			} catch (error) {
				console.error('Error loading Pagefind:', error);
			}
		}
		return this.pagefind;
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

	async performSearch(value) {
		const searchId = ++this.latestSearch;
		const isStale = () => searchId !== this.latestSearch;

		if (value.length > 1) {
			// 1. Show the "Searching..." state immediately
			this.updateUI(0, value, true);
			this.searchResults.classList.remove('hidden');
			this.suggestions.hidden = true;

			const [pagefind, pages] = await Promise.all([
				this.getLibrary(),
				this.getPages(),
			]);
			if (!pagefind || isStale()) return;

			const kinds = this.pressedKinds();
			const search = await pagefind.search(expandAliases(value), {
				// Always a collection filter: an empty `any` matches every
				// kind, and Pagefind only counts by kind when filtering.
				filters: { collection: { any: kinds } },
				// Without a sort, Pagefind ranks by relevance.
				...(this.newestFirst() && { sort: { date: 'desc' } }),
			});
			if (isStale()) return;

			const results = await Promise.all(search.results.map((r) => r.data()));
			if (isStale()) return;

			this.renderPages(pages, expandAliases(value));
			this.searchResultsList.innerHTML = results
				.map((result) => this.createResultHTML(result))
				.join('');

			// Each kind's count ignores the kinds pressed, so it says what
			// pressing it would add. With no match at all there is nothing
			// to filter, so the controls go; with a filter pressed they
			// stay, or there'd be no way to unpress it.
			const totals = search.totalFilters?.collection ?? {};
			for (const button of this.kindButtons) {
				button.querySelector('.count').textContent =
					`(${totals[button.value] ?? 0})`;
			}
			this.searchControls.hidden =
				search.unfilteredResultCount === 0 && kinds.length === 0;

			// 2. Update with the actual results
			this.updateUI(results.length, value, false);
			this.searchResultsList.classList.toggle(
				'search-results-notfound',
				results.length === 0,
			);

			// No match isn't the end: other words, the topic and people
			// pages, or the same search on DuckDuckGo (as without JavaScript).
			this.noResults.hidden = results.length > 0;
			const elsewhere = new URL('https://duckduckgo.com/');
			elsewhere.searchParams.set('q', value);
			elsewhere.searchParams.set('sites', 'arpit.blog');
			this.noResults.querySelector('.search-elsewhere').href = elsewhere;
		} else {
			this.clearResults();
			this.searchResults.classList.add('hidden');
			this.suggestions.hidden = false;
			this.updateUI(0, '');
		}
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

		if (form) form.addEventListener('submit', (e) => e.preventDefault());

		if (text) {
			text.addEventListener('input', (event) => {
				const value = event.target.value;
				this.debouncedSearch(value);
				this.updateURL(value);
				updateClear();
			});

			const initialQuery = params.get('q');
			if (initialQuery) {
				text.value = initialQuery;
				this.performSearch(initialQuery);
			} else {
				// Arriving with nothing to search: offer some, and be ready
				// to type.
				this.suggestions.hidden = false;
				text.focus();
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
