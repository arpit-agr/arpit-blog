/**
 * Topics are tags: what I write about. People are never tags; they're
 * Sources (see `@utils/sources`).
 */

export interface Topic {
	tag: string;
	count: number;
}

/** Every tag with the number of entries that carry it, A to Z. */
export function countTopics(
	entries: readonly { data: { tags: readonly string[] } }[],
): Topic[] {
	const counts = new Map<string, number>();
	for (const entry of entries) {
		for (const tag of entry.data.tags) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}
	return [...counts]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => a.tag.localeCompare(b.tag, 'en'));
}

/**
 * A tag needs this many published entries to be a topic: a page of its
 * own, a place in Topics, search and the sidebar, and a link in entry
 * footers. A tag on one entry connects nothing yet, so it stays out of
 * sight until a second entry joins it.
 */
export const MIN_TOPIC_ENTRIES = 2;

/** The tags that are topics, with their counts, A to Z. */
export function listedTopics(
	entries: readonly { data: { tags: readonly string[] } }[],
): Topic[] {
	return countTopics(entries).filter(({ count }) => count >= MIN_TOPIC_ENTRIES);
}
