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

// Numeronyms the posts spell out. Pagefind doesn't index "a11y" as a
// word, so on its own it loosely matches most of the site.
const ALIASES = { a11y: 'accessibility' };
const expandAliases = (query) =>
	query.replace(/[\p{L}\p{N}]+/gu, (word) => ALIASES[word.toLowerCase()] ?? word);

class Search {
	constructor() {
		this.searchResults = null;
		this.searchResultsList = null;
		this.searchResultsCount = null;
		this.pagefind = null;
		// Bumped by every search, so one that finishes late can tell
		// a newer one has started and drop its results.
		this.latestSearch = 0;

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
		// Escape all `<`, then restore Pagefind's <mark> highlights.
		const excerpt = result.excerpt
			.replace(/</g, '&lt;')
			.replace(/&lt;mark>/g, '<mark>')
			.replace(/&lt;\/mark>/g, '</mark>');

		return `
			<li class="search-result flow">
				<h3 class="entry-title"><a href="${url}">${title}</a>${site}</h3>
				<p>${result.locations[0] > 35 ? '…' : ''}${excerpt}${
					result.word_count > result.excerpt.split(' ').length ? '…' : ''
				}</p>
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

		if (isLoading) {
			statusText = `Searching for '${query}'...`;
		} else if (query && query.length > 1) {
			if (count > 0) {
				const plural = count !== 1 ? 's' : '';
				statusText = `${count} result${plural} for '${query}'`;
			} else {
				statusText = `No matches found for '${query}'`;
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

	async performSearch(value) {
		const searchId = ++this.latestSearch;
		const isStale = () => searchId !== this.latestSearch;

		if (value.length > 1) {
			// 1. Show the "Searching..." state immediately
			this.updateUI(0, value, true);
			this.searchResults.classList.remove('hidden');

			const pagefind = await this.getLibrary();
			if (!pagefind || isStale()) return;

			const search = await pagefind.search(expandAliases(value));
			if (isStale()) return;

			const results = await Promise.all(search.results.map((r) => r.data()));
			if (isStale()) return;

			this.searchResultsList.innerHTML = results
				.map((result) => this.createResultHTML(result))
				.join('');

			// 2. Update with the actual results
			this.updateUI(results.length, value, false);
			this.searchResultsList.classList.toggle(
				'search-results-notfound',
				results.length === 0,
			);
		} else {
			this.clearResults();
			this.searchResults.classList.add('hidden');
			this.updateUI(0, '');
		}
	}

	hydrate() {
		const form = document.getElementById('search-form');
		const text = document.getElementById('search-term');
		const clearButton = document.querySelector('.clear-btn');

		this.searchResults = document.getElementById('search-results');
		this.searchResultsList = document.getElementById('search-results-list');
		this.searchResultsCount = document.getElementById('search-results-count');

		if (form) form.addEventListener('submit', (e) => e.preventDefault());

		if (text) {
			text.addEventListener('input', (event) => {
				const value = event.target.value;
				this.debouncedSearch(value);

				const url = new URL(window.location);
				if (value) url.searchParams.set('q', value);
				else url.searchParams.delete('q');
				window.history.replaceState({}, '', url);
			});

			const params = new URLSearchParams(window.location.search);
			const initialQuery = params.get('q');
			if (initialQuery) {
				text.value = initialQuery;
				this.performSearch(initialQuery);
			}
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
