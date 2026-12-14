// Topic and person pages that match a search (src/pages/search/pages.json.ts
// lists them). A page matches when every word of the query starts a word
// of its name, so "css" finds the topic css, "jer" and "keith" both find
// Jeremy Keith, and "web perf" finds web-performance. Hyphens, accents
// and case don't count.

export interface SearchPage {
	name: string;
	url: string;
	/** How many entries the page lists. */
	count: number;
}

const words = (text: string) =>
	text
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/**
 * The pages whose names match the query: an exact name first, then the
 * ones with the most entries.
 */
export function matchPages(
	pages: readonly SearchPage[],
	query: string,
	limit = 5,
): SearchPage[] {
	const queryWords = words(query);
	if (queryWords.length === 0) return [];
	const exact = queryWords.join(' ');

	return pages
		.map((page) => ({ page, nameWords: words(page.name) }))
		.filter(({ nameWords }) =>
			queryWords.every((q) => nameWords.some((n) => n.startsWith(q))),
		)
		.sort(
			(a, b) =>
				Number(b.nameWords.join(' ') === exact) -
					Number(a.nameWords.join(' ') === exact) ||
				b.page.count - a.page.count,
		)
		.slice(0, limit)
		.map(({ page }) => page);
}
