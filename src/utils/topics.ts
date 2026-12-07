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
