/**
 * Lists written as prose: "a, b and c". British English, so no comma
 * before "and".
 */

const conjunction = new Intl.ListFormat('en-GB', { type: 'conjunction' });

export type ListPart<T> = { item: T } | { literal: string };

/**
 * The items in order with the words between them (", ", " and "), for
 * markup that renders each item itself, as a link say. The words don't
 * depend on the items, so each is formatted as its index. (Not as an
 * empty string: ListFormat drops those, and the words with them.)
 */
export function listParts<T>(items: readonly T[]): ListPart<T>[] {
	return conjunction
		.formatToParts(items.map((_, i) => String(i)))
		.map((part) =>
			part.type === 'element'
				? { item: items[Number(part.value)] }
				: { literal: part.value },
		);
}
