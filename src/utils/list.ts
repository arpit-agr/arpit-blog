/**
 * Lists written as prose: "a, b and c", or "a, b or c". British English,
 * so no comma before "and" or "or".
 */

const formats = {
	conjunction: new Intl.ListFormat('en-GB', { type: 'conjunction' }),
	disjunction: new Intl.ListFormat('en-GB', { type: 'disjunction' }),
};

export type ListPart<T> = { item: T } | { literal: string };

/**
 * The items in order with the words between them (", ", " and " or " or "), for
 * markup that renders each item itself, as a link say. The words don't
 * depend on the items, so each is formatted as its index. (Not as an
 * empty string: ListFormat drops those, and the words with them.)
 */
export function listParts<T>(
	items: readonly T[],
	type: keyof typeof formats = 'conjunction',
): ListPart<T>[] {
	return formats[type]
		.formatToParts(items.map((_, i) => String(i)))
		.map((part) =>
			part.type === 'element'
				? { item: items[Number(part.value)] }
				: { literal: part.value },
		);
}
