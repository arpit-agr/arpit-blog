/**
 * What to call an entry wherever it has to be named: lists, "Linked from",
 * Sources, collections, `<title>` and search.
 *
 * Articles and links use their title. Notes have none, so they use their
 * first sentence. Pure, so it runs in Node as well as Astro.
 */

const MAX = 90;

// Private-use characters that mark a link's text while the body is
// flattened, so its position can be found in the finished text. The
// character after CLOSE says which URL it was (ID + its index in `urls`).
const OPEN = '\uE000';
const CLOSE = '\uE001';
const ID = 0xe100;
const MARKED = /\uE000([^\uE000\uE001]*)\uE001([\uE100-\uEFFF])/g;

/**
 * Markdown to plain text, keeping the text of links and inline code. With
 * `urls`, each link's text is wrapped in markers and its URL pushed there.
 */
function plain(s: string, urls?: string[]): string {
	const link = (text: string, url: string) => {
		if (!urls || !text.trim()) return text;
		urls.push(url);
		return OPEN + text + CLOSE + String.fromCharCode(ID + urls.length - 1);
	};
	return s
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/`([^`]*)`/g, (_, code: string) =>
			code.replace(/</g, '\u0000').replace(/\[/g, '\u0002'),
		)
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\(([^)\s]*)[^)]*\)/g, (_, text: string, url: string) =>
			link(text, url),
		)
		.replace(
			/<a\s[^>]*?href="([^"]*)"[^>]*>([^<]*)<\/a>/g,
			(_, url: string, text: string) => link(text, url),
		)
		.replace(/<[^>]+>/g, ' ')
		.replace(/\u0000/g, '<')
		.replace(/\u0002/g, '[')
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

/** A link in plain text: `text.slice(start, end)` is its text. */
export interface TextLink {
	start: number;
	end: number;
	url: string;
}

/**
 * The whole body as plain text, one paragraph per line pair, with where each
 * link's text sits in it. Quotes are wrapped in quotation marks; code blocks,
 * images, tables, HTML and MDX imports are dropped. URLs are as written, so
 * a relative one still needs resolving against the entry's URL.
 */
export function plainTextWithLinks(body: string): { text: string; links: TextLink[] } {
	const urls: string[] = [];
	const marked = body
		.replace(/```[\s\S]*?```/g, '\n\n')
		.split(/\n\s*\n/)
		.map((p) => p.trim())
		.filter((p) => p && !/^(<|!\[|\||import )/.test(p))
		.map((p) => {
			const quote = p.startsWith('>');
			const text = plain(p.replace(/^>\s?/gm, ''), urls)
				.replace(/\s+/g, ' ')
				.trim();
			return text && quote ? `“${text}”` : text;
		})
		.filter(Boolean)
		.join('\n\n');

	let text = '';
	let last = 0;
	const links: TextLink[] = [];
	for (const m of marked.matchAll(MARKED)) {
		text += marked.slice(last, m.index);
		const start = text.length;
		text += m[1];
		links.push({ start, end: text.length, url: urls[m[2].charCodeAt(0) - ID] });
		last = m.index + m[0].length;
	}
	text += marked.slice(last);
	return { text, links };
}

/** The whole body as plain text: plainTextWithLinks without the links. */
export function plainText(body: string): string {
	return plainTextWithLinks(body).text;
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
