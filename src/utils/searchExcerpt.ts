// A search result's excerpt, built from Pagefind's result data in place
// of Pagefind's own excerpt.
//
// An entry's topics are indexed so a post tagged "cascade" is found by
// "cascade" (EntryFooter.astro), and Pagefind puts them at the end of
// its text: "… css, grid, layout." Pagefind's excerpt goes wherever the
// matches are densest, which is often that list. This one leaves the
// topics out: it picks its window from the prose alone, and a post that
// matched only by a topic shows its opening words.
//
// Pagefind's word locations count words split on whitespace, the same
// split as here.

export interface ExcerptSource {
	/** The entry's indexed text (Pagefind's `content`). */
	content: string;
	/** Where the query matched (Pagefind's `weighted_locations`). */
	locations: { location: number; weight: number }[];
	/** The entry's topics (Pagefind's `filters.tag`). */
	tags?: string[];
}

const escapeHTML = (text: string) =>
	text.replace(
		/[&<>"']/g,
		(char) =>
			({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
				char
			]!,
	);

// "grid," and "til." are the topics grid and til.
const bareWord = (word: string) => word.replace(/[,.]+$/, '');

/** Where the prose ends: before the trailing topics, if they're there. */
export function proseLength(words: string[], tags: string[] = []): number {
	if (tags.length === 0 || tags.length > words.length) return words.length;
	// In any order: Pagefind's filter values needn't follow the text's.
	const tail = new Set(words.slice(-tags.length).map(bareWord));
	const isTopics = tail.size === tags.length && tags.every((t) => tail.has(t));
	return isTopics ? words.length - tags.length : words.length;
}

/**
 * The excerpt as HTML: escaped words, matches in <mark>, and "…" where
 * the prose goes on before or after it.
 */
export function searchExcerpt(
	{ content, locations, tags }: ExcerptSource,
	length = 35,
): string {
	const words = content.split(/\s+/);
	const end = proseLength(words, tags);

	const matches = new Map<number, number>();
	for (const { location, weight } of locations) {
		if (location < end) matches.set(location, weight);
	}

	// Try a window around each match, a third of it before the match, and
	// keep the one holding the most match weight; the earliest on a tie.
	const latestStart = Math.max(0, end - length);
	let start = 0;
	let bestScore = 0;
	for (const location of [...matches.keys()].sort((a, b) => a - b)) {
		const candidate = Math.min(
			Math.max(0, location - Math.floor(length / 3)),
			latestStart,
		);
		let score = 0;
		for (const [other, weight] of matches) {
			if (other >= candidate && other < candidate + length) score += weight;
		}
		if (score > bestScore) {
			bestScore = score;
			start = candidate;
		}
	}

	const stop = Math.min(start + length, end);
	const html = words
		.slice(start, stop)
		.map((word, i) =>
			matches.has(start + i)
				? `<mark>${escapeHTML(word)}</mark>`
				: escapeHTML(word),
		)
		.join(' ');

	return `${start > 0 ? '…' : ''}${html}${stop < end ? '…' : ''}`;
}
