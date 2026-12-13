/**
 * What to call an entry wherever it has to be named: lists, "Linked from",
 * Sources, collections, `<title>` and search.
 *
 * Articles and links use their title. Notes have none, so they use their
 * first sentence. Pure, so it runs in Node as well as Astro.
 */

const MAX = 90;

/** Markdown to plain text, keeping the text of links and inline code. */
function plain(s: string): string {
	return s
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/`([^`]*)`/g, (_, code: string) => code.replace(/</g, '\u0000'))
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\u0000/g, '<')
		.replace(/[*_]/g, '');
}

/**
 * The first sentence of the first paragraph of prose, cut at a word boundary
 * with "…" when it runs past 90 characters. Code, quotes, images, tables,
 * HTML and MDX imports are skipped.
 */
export function firstSentence(body: string): string {
	const paragraph =
		body
			.split(/\n\s*\n/)
			.map((p) => p.trim())
			.find((p) => p && !/^(```|<|>|!\[|\||import )/.test(p)) ?? '';
	const text = plain(paragraph).replace(/\s+/g, ' ').trim();
	const sentence = text.match(/^.+?[.?!:](?=\s|$)/)?.[0] ?? text;
	return sentence.length > MAX
		? sentence
				.slice(0, sentence.lastIndexOf(' ', MAX - 3))
				.replace(/[,;:]$/, '') + '…'
		: sentence;
}

/**
 * The whole body as plain text, one paragraph per line pair. Quotes are
 * wrapped in quotation marks; code blocks, images, tables, HTML and MDX
 * imports are dropped.
 */
export function plainText(body: string): string {
	return body
		.replace(/```[\s\S]*?```/g, '\n\n')
		.split(/\n\s*\n/)
		.map((p) => p.trim())
		.filter((p) => p && !/^(<|!\[|\||import )/.test(p))
		.map((p) => {
			const quote = p.startsWith('>');
			const text = plain(p.replace(/^>\s?/gm, '')).replace(/\s+/g, ' ').trim();
			return text && quote ? `“${text}”` : text;
		})
		.filter(Boolean)
		.join('\n\n');
}

export function entryName(entry: {
	collection: string;
	body?: string;
	data: { title?: string };
}): string {
	return entry.collection === 'notes'
		? firstSentence(entry.body ?? '')
		: (entry.data.title ?? '');
}
