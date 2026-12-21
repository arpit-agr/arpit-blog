import { searchExcerpt } from '@utils/searchExcerpt';
import { matchPages } from '@utils/searchPages';
import { checkWords, dropFiller, rewrite } from '@utils/searchFallback';
import { formatShortDay } from '@utils/date';
import { joinChosen } from '@utils/joinChosen';
import { listParts } from '@utils/list';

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
const allOf = new Intl.ListFormat('en', { type: 'conjunction' });
const quoted = (words) => words.map((word) => `‘${word}’`);
const PAGE_SIZE = 20;
// How many topics the facets offer besides the chosen ones, until Show
// more asks for the rest.
const MAX_TAGS = 12;
// The kind facet, in the site's order.
const KIND_FACETS = [
	['notes', 'Notes'],
	['links', 'Links'],
	['articles', 'Articles'],
];
// How long a search runs before screen readers are told it's searching.
const SLOW_SEARCH_MS = 1000;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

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
		// The query whose results the status counts, if it counts any.
		this.shownQuery = null;
		// What the results are narrowed to, and how they're sorted. The
		// facet buttons are rebuilt by every search, so these are kept
		// here rather than read from them.
		this.selectedKinds = new Set();
		this.selectedTags = new Set();
		this.newest = false;
		// The facets (SearchFacets.astro), the sidebar column they live in,
		// and the Filter disclosure they move to when the column falls
		// below the results.
		this.facets = null;
		this.sidebar = null;
		this.aside = null;
		this.filters = null;
		this.facetsShown = false;
		this.sortButton = null;
		this.clearFacets = null;
		// Show more: whether every topic shows, and the counts the facets
		// were last drawn from, to draw them again with or without.
		this.moreTags = null;
		this.allTags = false;
		this.lastFacets = null;
		// The tags that are topics, with a page (from /search/pages.json).
		this.topicNames = null;
		// Each facet's button, kept across searches (facetButton).
		this.facetButtons = new Map();
		this.text = null;
		this.searchPages = null;
		this.pages = null;
		this.suggestions = null;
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
		// Escaped, with the matches in <mark> and without the topics.
		const excerpt = searchExcerpt({
			content: result.content,
			locations: result.weighted_locations,
			tags: result.filters.tag,
			title: result.meta.title,
		});

		// Its view transition name, from its URL, so a sort or facet can
		// move it to its new place (swap). A custom property, only used
		// while that runs (search-page.css): named all the time, results
		// would join the cross-document transitions too.
		const name = this.escapeHTML(`result-${CSS.escape(result.url)}`);

		return `
			<li class="search-result flow" style="--result-name: ${name}">
				<h3 class="entry-title"><a href="${url}">${title}</a></h3>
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
	// "… in notes or links tagged css and grid": the "or" says the kinds
	// are a union, the "and" that the topics narrow.
	scope() {
		const kinds = this.pressedKinds();
		const tags = [...this.selectedTags];
		return (
			(kinds.length ? ` in ${anyOf.format(kinds)}` : '') +
			(tags.length ? ` tagged ${allOf.format(tags)}` : '')
		);
	}

	updateUI(count, query, isLoading = false, missed = []) {
		let titleText = 'Search';
		// The status either side of the query, where its link may go; with
		// nothing after, there's no query in it.
		let before = 'Results';
		let after = '';

		const scope = this.scope();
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
			.then((pages) => {
				this.topicNames = new Set(pages.topics.map(({ name }) => name));
				return pages;
			})
			.catch((error) => {
				console.error('Error loading topic and person pages:', error);
				return { topics: [], people: [] };
			});
		return this.pages;
	}

	// Each group lists its matches as a sentence, like the sidebar's
	// Topics: "css (34), css-grid (5) and layout (3)." It hides when it
	// has none; the block hides when both do.
	renderPages(pages, query) {
		let any = false;
		for (const section of this.searchPages.querySelectorAll('[data-pages]')) {
			const matches = matchPages(pages[section.dataset.pages] ?? [], query);
			section.querySelector('p').replaceChildren(
				...listParts(matches).map((part) => {
					if ('literal' in part) return part.literal;
					const { name, url, count } = part.item;
					// A name and its count wrap together.
					const item = document.createElement('span');
					item.className = 'text-nowrap';
					const link = document.createElement('a');
					link.href = url;
					link.textContent = name;
					const total = document.createElement('span');
					total.className = 'count';
					total.textContent = `(${count})`;
					item.append(link, ' ', total);
					return item;
				}),
				matches.length ? '.' : '',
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

	// Puts new results in place with `render`, which only writes: what it
	// shows is loaded first. After a sort or a facet (`animate`), in a
	// view transition (search-page.css): results that stay slide to their
	// new places, the rest fade out or in. A newer search makes the
	// render a no-op, so a transition that ends late can't bring back
	// results the newer one replaced.
	swap(render, { animate, isStale }) {
		const update = () => {
			if (!isStale()) render();
		};
		if (!animate || !document.startViewTransition || reduceMotion.matches) {
			update();
			return;
		}

		// Only the results are snapshotted: while the class is on, the
		// page isn't, so the status, sort and facets update in place.
		const root = document.documentElement;
		root.classList.add('moving-results');
		// A second press before the first transition ends skips it (as
		// book-filters.js does); the rejections that raises can be
		// ignored. Only the latest transition takes the class off.
		const transition = document.startViewTransition(update);
		this.latestTransition = transition;
		transition.ready.catch(() => {});
		transition.updateCallbackDone.catch(() => {});
		transition.finished
			.catch(() => {})
			.then(() => {
				if (transition !== this.latestTransition) return;
				root.classList.remove('moving-results');
			});
	}

	async performSearch(value, { animate = false } = {}) {
		const searchId = ++this.latestSearch;
		const isStale = () => searchId !== this.latestSearch;

		if (value.length > 1) {
			// 1. A new query says "Searching…" at once. A sort or facet
			// re-runs the query shown: its status stays until the new one,
			// as the longer "Searching…" would wrap the sort onto a line
			// of its own and back on a narrow screen.
			if (value !== this.shownQuery) this.updateUI(0, value, true);
			this.searchResults.classList.remove('hidden');
			this.suggestions.hidden = true;
			this.setBusy(value);

			const [pagefind, pages] = await Promise.all([
				this.getLibrary(),
				this.getPages(),
			]);
			if (isStale()) return;
			if (!pagefind) {
				this.showLoadError();
				return;
			}

			const run = (query, kinds) => this.run(pagefind, query, kinds);
			const load = (search) => this.load(search);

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

			const totals =
				search.results.length || search.unfilteredResultCount
					? await this.kindTotals(search, (kinds) => run(query, kinds))
					: {};
			if (isStale()) return;

			// 2. Update with the actual results
			const count = search.results.length;
			this.swap(
				() => {
					this.renderPages(pages, expandAliases(value));
					this.searchResultsList.innerHTML = firstPage
						.map((result) => this.createResultHTML(result))
						.join('');
					this.unshown = search.results.slice(PAGE_SIZE);
					this.updateMore();
					this.renderFacets(totals, search.filters?.tag ?? {}, count);
					this.renderSort(count);
					this.setBusy(null);
					// After a rewrite, the count is for what was searched.
					this.updateUI(count, missed.length ? query : value, false, missed);
					this.shownQuery = value;
					this.searchResultsList.classList.toggle(
						'search-results-notfound',
						count === 0,
					);
				},
				{ animate, isStale },
			);
		} else if (value.length === 1) {
			// One letter: only the status shows, asking for another. The
			// facets stay as they were until there's something to search.
			this.setBusy(null);
			this.clearResults();
			this.suggestions.hidden = false;
			this.updateUI(0, value);
			this.searchResults.classList.remove('hidden');
			this.searchPages.hidden = true;
			this.sortButton.hidden = true;
			this.shownQuery = null;
		} else {
			this.shownQuery = null;
			await this.browse(isStale, animate);
		}
	}

	// Pagefind, searched for `query` within the facets chosen. Always both
	// filters: an empty `any` or `all` matches every entry, and Pagefind
	// only counts by a filter it was given. Kinds widen (any of them),
	// topics narrow (all of them). With no query there's no relevance to
	// rank by, so it's newest first.
	run(pagefind, query, kinds = this.pressedKinds()) {
		const newest = query === null || this.newestFirst();
		return pagefind.search(query, {
			filters: {
				collection: { any: kinds },
				tag: { all: [...this.selectedTags] },
			},
			...(newest && { sort: { date: 'desc' } }),
		});
	}

	// Only the first page's data loads now (each result is a fetch); the
	// rest wait for Show more. Loaded before the old results go, so the
	// list never flashes empty.
	load(search) {
		return Promise.all(
			search.results.slice(0, PAGE_SIZE).map((result) => result.data()),
		);
	}

	// Each kind's count ignores the kinds pressed, so it says what pressing
	// it would add, but counts within the topics pressed. Pagefind's
	// filtered counts honour every filter and its totals none, so with
	// both pressed it takes a search without the kinds.
	async kindTotals(search, runWithKinds) {
		if (this.pressedKinds().length === 0)
			return search.filters?.collection ?? {};
		if (this.selectedTags.size === 0)
			return search.totalFilters?.collection ?? {};
		return (await runWithKinds([])).filters?.collection ?? {};
	}

	// No query: the facets for every entry, as a way in besides typing,
	// with suggestions. With a facet chosen, its entries, newest first:
	// "12 entries in notes tagged css".
	// Pagefind didn't download. Say so, rather than "Searching…" for ever
	// or nothing at all; the next search tries again.
	showLoadError() {
		this.setBusy(null);
		this.shownQuery = null;
		this.searchResultsCount.textContent =
			'Search couldn’t load. Check your connection and try again.';
		this.announcer.textContent = this.searchResultsCount.textContent;
	}

	async browse(isStale, animate) {
		this.setBusy(null);
		this.searchPages.hidden = true;
		// Newest first is the only order without a query.
		this.sortButton.hidden = true;

		const [pagefind] = await Promise.all([this.getLibrary(), this.getPages()]);
		if (isStale()) return;

		const filtered =
			this.pressedKinds().length > 0 || this.selectedTags.size > 0;
		if (!pagefind) {
			// A facet link (?tag=css) asked for something: say it couldn't
			// be had. With nothing asked, the suggestions are enough.
			if (filtered) {
				this.clearResults();
				this.suggestions.hidden = true;
				this.searchResults.classList.remove('hidden');
				this.showLoadError();
			}
			return;
		}
		if (!filtered) {
			const all = await pagefind.filters();
			if (isStale()) return;
			this.clearResults();
			this.updateUI(0, '');
			this.searchResults.classList.add('hidden');
			this.suggestions.hidden = false;
			const total = Object.values(all.collection ?? {}).reduce(
				(sum, n) => sum + n,
				0,
			);
			this.renderFacets(all.collection ?? {}, all.tag ?? {}, total);
			return;
		}

		const search = await this.run(pagefind, null);
		if (isStale()) return;
		const firstPage = await this.load(search);
		if (isStale()) return;
		// With no query, Pagefind's totals count nothing (a search for
		// no words matches nothing until a filter narrows it), so with no
		// topic chosen, the kinds' counts are every entry's.
		const totals =
			this.selectedTags.size === 0
				? ((await pagefind.filters()).collection ?? {})
				: await this.kindTotals(search, (kinds) =>
						this.run(pagefind, null, kinds),
					);
		if (isStale()) return;

		const count = search.results.length;
		const status = `${count} ${count === 1 ? 'entry' : 'entries'}${this.scope()}`;
		this.swap(
			() => {
				this.suggestions.hidden = true;
				this.searchResults.classList.remove('hidden');
				this.searchResultsList.innerHTML = firstPage
					.map((result) => this.createResultHTML(result))
					.join('');
				this.unshown = search.results.slice(PAGE_SIZE);
				this.updateMore();
				this.searchResultsList.classList.toggle(
					'search-results-notfound',
					count === 0,
				);
				this.renderFacets(totals, search.filters?.tag ?? {}, count);
				this.searchResultsCount.textContent = status;
				this.announcer.textContent = status;
				document.title = `${status} - Search | Arpit's Blog`;
			},
			// From the facets for every entry to the first chosen, the
			// results only appear: nothing to move from.
			{
				animate: animate && !this.searchResults.classList.contains('hidden'),
				isStale,
			},
		);
	}

	// A toggle button, "html (2)": pressed when chosen. Each facet keeps
	// its button from one search to the next, only updated: focusgroup
	// remembers the last button used in a group by the element itself,
	// so a new one in its place would send Shift+Tab back to the first.
	facetButton(facet, value, label, count) {
		const key = `${facet}:${value}`;
		let button = this.facetButtons.get(key);
		if (!button) {
			button = document.createElement('button');
			button.type = 'button';
			button.dataset.variant = 'outline';
			button.dataset.facet = facet;
			button.value = value;
			const total = document.createElement('span');
			total.className = 'count';
			button.append(`${label} `, total);
			this.facetButtons.set(key, button);
		}
		const chosen = (
			facet === 'kind' ? this.selectedKinds : this.selectedTags
		).has(value);
		button.setAttribute('aria-pressed', String(chosen));
		// Dimmed when chosen and the query has left it nothing.
		button.toggleAttribute('data-empty', count === 0);
		button.querySelector('.count').textContent = `(${count})`;
		return button;
	}

	// The facets for these results, each with how many results it would
	// leave. Chosen ones come first and always stay, so they can be
	// unpressed. Others show only if choosing them would change the
	// results: a topic on every result narrows nothing, and with no kind
	// chosen, nor does the only kind there is. Rebuilt for each search,
	// so the button that had focus gets it back, or the nearest one.
	renderFacets(kindCounts, tagCounts, total) {
		// Clear filters hides itself: its focus goes to the first facet.
		const active = document.activeElement;
		const focused =
			active === this.clearFacets
				? { facet: null, value: null }
				: active?.dataset.facet
					? { facet: active.dataset.facet, value: active.value }
					: null;

		const kinds = KIND_FACETS.filter(([value]) => {
			const count = kindCounts[value] ?? 0;
			return (
				this.selectedKinds.has(value) ||
				(count > 0 && (this.selectedKinds.size > 0 || count < total))
			);
		})
			// Chosen first, so the "or" between them reads as a phrase.
			.sort(([a], [b]) => this.selectedKinds.has(b) - this.selectedKinds.has(a))
			.map(([value, label]) =>
				this.facetButton('kind', value, label, kindCounts[value] ?? 0),
			);

		this.lastFacets = [kindCounts, tagCounts, total];
		// Only topics: a tag on one entry has no page and isn't shown
		// anywhere else (MIN_TOPIC_ENTRIES), though Pagefind still has it.
		const isTopic = (tag) => !this.topicNames || this.topicNames.has(tag);
		const offered = Object.entries(tagCounts)
			.filter(
				([tag, n]) =>
					isTopic(tag) && !this.selectedTags.has(tag) && n > 0 && n < total,
			)
			.sort(([a, m], [b, n]) => n - m || a.localeCompare(b))
			.map(([tag]) => tag);
		const others = this.allTags ? offered : offered.slice(0, MAX_TAGS);
		this.moreTags.hidden = offered.length <= MAX_TAGS;
		this.moreTags.setAttribute('aria-expanded', String(this.allTags));
		this.moreTags.textContent = this.allTags
			? 'Show fewer topics'
			: // How many more buttons, not "all 60": that would read as a
				// filter for every topic.
				`Show ${offered.length - MAX_TAGS} more ${offered.length - MAX_TAGS === 1 ? 'topic' : 'topics'}`;
		const tags = [...this.selectedTags, ...others].map((tag) =>
			this.facetButton('tag', tag, tag, tagCounts[tag] ?? 0),
		);

		// Kinds widen ("Notes or Links"), topics narrow ("css and layout").
		for (const [facet, items, word] of [
			['kind', kinds, 'or'],
			['tag', tags, 'and'],
		]) {
			const group = this.facets.querySelector(`[data-facet="${facet}"]`);
			const pressed = (button) =>
				button.getAttribute('aria-pressed') === 'true';
			group.replaceChildren(
				...joinChosen(
					items.filter(pressed),
					items.filter((button) => !pressed(button)),
					word,
				),
			);
			group.parentElement.hidden = items.length === 0;
		}

		const chosen = this.selectedKinds.size + this.selectedTags.size;
		this.filters.querySelector('summary').textContent = chosen
			? `Filter · ${chosen} chosen`
			: 'Filter';
		this.clearFacets.hidden = chosen === 0;
		this.showFacets(kinds.length + tags.length > 0);

		if (focused) {
			const buttons = (facet) => [
				...this.facets.querySelectorAll(
					facet ? `button[data-facet="${facet}"]` : 'button[data-facet]',
				),
			];
			const next =
				buttons(focused.facet).find(
					(button) => button.value === focused.value,
				) ??
				buttons(focused.facet)[0] ??
				buttons()[0];
			(next ?? this.text).focus();
		}
	}

	showFacets(shown) {
		this.facetsShown = shown;
		this.placeFacets();
	}

	// In the sidebar column while it's beside the results; in the Filter
	// disclosure above them once it falls below (when it's wider than
	// half the window, as site-sidebar.css also judges). Fallen below,
	// the column has nothing left to show, so it goes.
	placeFacets() {
		const stacked =
			this.sidebar.getBoundingClientRect().width > window.innerWidth / 2;
		if (stacked && this.facets.parentElement !== this.filters) {
			this.filters.append(this.facets);
		} else if (!stacked && this.facets.parentElement !== this.aside) {
			this.aside.append(this.facets);
		}
		this.facets.hidden = !this.facetsShown;
		this.filters.hidden = !(this.facetsShown && stacked);
		this.aside.hidden = stacked;
	}

	// The Newest first toggle: only worth offering with two results or more.
	renderSort(count) {
		this.sortButton.setAttribute('aria-pressed', String(this.newest));
		this.sortButton.hidden = count < 2;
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
		return [...this.selectedKinds];
	}

	newestFirst() {
		return this.newest;
	}

	// The query, facets and sort live in the URL (?q=css&kind=notes,links
	// &tag=grid&sort=newest), so a search can be shared or come back to.
	updateURL(query) {
		const url = new URL(window.location);
		const set = (key, value) =>
			value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
		set('q', query);
		set('kind', this.pressedKinds().join(','));
		set('tag', [...this.selectedTags].join(','));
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
		this.searchPages = document.querySelector('.search-pages');
		this.suggestions = document.querySelector('.search-suggestions');
		this.announcer = document.getElementById('search-announcer');
		this.moreButton = document.querySelector('.search-more');
		this.moreButton.addEventListener('click', () => this.showMore());

		this.text = text;
		this.facets = document.querySelector('.search-facets');
		this.aside = this.facets.parentElement;
		this.sidebar = this.aside.closest('.search-sidebar');
		this.filters = document.querySelector('.search-filters');
		this.sortButton = document.querySelector('.search-sort');
		this.clearFacets = this.facets.querySelector('.search-facets-clear');
		this.moreTags = this.facets.querySelector('.search-facets-more');

		const params = new URLSearchParams(window.location.search);
		const fromURL = (key) =>
			new Set((params.get(key) ?? '').split(',').filter(Boolean));
		this.selectedKinds = fromURL('kind');
		this.selectedTags = fromURL('tag');
		this.newest = params.get('sort') === 'newest';

		// The sidebar falls below the results, or comes back beside them,
		// as the window resizes: the facets follow it.
		new ResizeObserver(() => this.placeFacets()).observe(this.sidebar);

		// A facet or a sort changes the search at once, here: no typing to
		// wait for, and no page load.
		this.facets.addEventListener('click', (event) => {
			const button = event.target.closest('button[data-facet]');
			if (!button) return;

			const { facet } = button.dataset;
			const { value } = button;
			const chosen = facet === 'kind' ? this.selectedKinds : this.selectedTags;
			if (chosen.has(value)) chosen.delete(value);
			else chosen.add(value);
			// Shows the press at once; the search then rebuilds the facets.
			button.setAttribute('aria-pressed', String(chosen.has(value)));

			this.updateURL(text.value);
			this.performSearch(text.value, { animate: true });
		});

		// Every topic, or back to the most common: the same counts drawn
		// again, so no search. It stays as it is for the searches after.
		this.moreTags.addEventListener('click', () => {
			this.allTags = !this.allTags;
			if (this.lastFacets) this.renderFacets(...this.lastFacets);
		});

		// Every chosen kind and topic at once; the query stays.
		this.clearFacets.addEventListener('click', () => {
			this.selectedKinds.clear();
			this.selectedTags.clear();
			this.updateURL(text.value);
			this.performSearch(text.value, { animate: true });
		});

		this.sortButton.addEventListener('click', () => {
			this.newest = !this.newest;
			this.sortButton.setAttribute('aria-pressed', String(this.newest));
			this.updateURL(text.value);
			this.performSearch(text.value, { animate: true });
		});

		// Arrow keys between a group's buttons come from focusgroup. Where
		// it isn't built in, load the polyfill (as book-filters.js does).
		const supportsFocusgroup =
			'focusgroup' in HTMLElement.prototype ||
			'focusGroup' in HTMLElement.prototype;
		if (!supportsFocusgroup) {
			import('@microsoft/focusgroup-polyfill/shadowless').then(
				({ polyfill }) => {
					for (const group of this.facets.querySelectorAll(
						'[role="toolbar"]',
					)) {
						polyfill(group);
					}
				},
			);
		}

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

			const initialQuery = params.get('q') ?? '';
			text.value = initialQuery;
			if (!initialQuery) {
				// Arriving with nothing to search: offer some, and the facets
				// for every entry, and be ready to type.
				// Warmed up here too: focus() fires no focus event while the
				// window itself isn't focused.
				this.suggestions.hidden = false;
				text.focus();
				this.warmUp();
			}
			this.performSearch(initialQuery);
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
