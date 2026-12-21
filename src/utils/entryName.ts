/**
 * What to call an entry wherever it has to be named: lists, "Linked from",
 * Sources, collections, `<title>` and search.
 *
 * Articles and links use their title. Notes have none, so they use their
 * first sentence. Pure, so it runs in Node as well as Astro.
 *
 * The plain text comes from satteri, the parser that renders the entries,
 * so it reads the Markdown (and MDX) the same way the page does.
 */
import { markdownToMdast, mdxToMdast } from 'satteri';

const MAX = 90;

export interface ParseOptions {
	/** Parse the body as MDX: true for a .mdx entry. */
	mdx?: boolean;
}

/** The parts of an mdast node read here. */
interface Node {
	type: string;
	value?: string;
	url?: string;
	identifier?: string;
	name?: string | null;
	attributes?: { type: string; name?: string; value?: unknown }[];
	children?: Node[];
	ordered?: boolean | null;
	start?: number | null;
}

// The same body is named in many places in one build, so parse it once.
const trees = new Map<string, Node>();

function parse(body: string, { mdx = false }: ParseOptions): Node {
	const key = (mdx ? 'mdx:' : 'md:') + body;
	let root = trees.get(key);
	if (!root) {
		const toMdast = mdx ? mdxToMdast : markdownToMdast;
		root = toMdast(body, { position: false }) as unknown as Node;
		trees.set(key, root);
	}
	return root;
}

/** The URL each reference-link definition gives, by identifier. */
function definitions(root: Node): Map<string, string> {
	const urls = new Map<string, string>();
	for (const node of root.children ?? []) {
		if (
			node.type === 'definition' &&
			node.identifier &&
			node.url !== undefined
		) {
			urls.set(node.identifier, node.url);
		}
	}
	return urls;
}

/** A link's URL. Every piece of one link's text shares the same object. */
interface Href {
	url: string;
}

/** A run of inline text, and the link it's part of, if any. */
interface Piece {
	text: string;
	link?: Href;
}

const OPEN_A = /^<a\s[^>]*?href="([^"]*)"/i;
const CLOSE_A = /^<\/a\s*>$/i;

/**
 * The text of a paragraph's inline nodes, in pieces. Code keeps its text;
 * images, footnote references and MDX expressions have none. Raw HTML adds
 * nothing but a space, except an `<a href>`, whose text becomes a link.
 */
function pieces(nodes: Node[], urls: Map<string, string>): Piece[] {
	const out: Piece[] = [];
	let htmlLink: Href | undefined;

	const walk = (nodes: Node[], link: Href | undefined) => {
		for (const node of nodes) {
			switch (node.type) {
				case 'text':
				case 'inlineCode':
					out.push({ text: node.value ?? '', link: link ?? htmlLink });
					break;
				case 'break':
					out.push({ text: ' ' });
					break;
				case 'link':
					walk(node.children ?? [], { url: node.url ?? '' });
					break;
				case 'linkReference': {
					const url = urls.get(node.identifier ?? '');
					walk(node.children ?? [], url === undefined ? link : { url });
					break;
				}
				case 'mdxJsxTextElement': {
					const href = node.attributes?.find(
						(a) => a.type === 'mdxJsxAttribute' && a.name === 'href',
					)?.value;
					const isLink = node.name === 'a' && typeof href === 'string';
					walk(node.children ?? [], isLink ? { url: href } : link);
					break;
				}
				case 'html': {
					const value = node.value ?? '';
					const open = value.match(OPEN_A);
					if (open) htmlLink = { url: open[1] };
					else if (CLOSE_A.test(value)) htmlLink = undefined;
					else out.push({ text: ' ' });
					break;
				}
				case 'image':
				case 'imageReference':
				case 'footnoteReference':
				case 'mdxTextExpression':
					break;
				default:
					walk(node.children ?? [], link);
			}
		}
	};

	walk(nodes, undefined);
	return out;
}

/** A link in plain text: `text.slice(start, end)` is its text. */
export interface TextLink {
	start: number;
	end: number;
	url: string;
}

/**
 * Joins pieces into one line: runs of whitespace become one space, with none
 * at either end. A link is kept only if it has some text.
 */
function flatten(parts: Piece[]): { text: string; links: TextLink[] } {
	let text = '';
	let space = false;
	const found = new Map<Href, TextLink>();
	for (const { text: value, link: href } of parts) {
		for (const char of value) {
			if (/\s/.test(char)) {
				space = true;
				continue;
			}
			if (space && text) text += ' ';
			space = false;
			if (href && !found.has(href)) {
				found.set(href, {
					start: text.length,
					end: text.length,
					url: href.url,
				});
			}
			text += char;
			if (href) found.get(href)!.end = text.length;
		}
	}
	return { text, links: [...found.values()] };
}

type Plain = { text: string; links: TextLink[] };

/** Joins blocks with `sep`, moving each block's links along with it. */
function join(blocks: Plain[], sep: string): Plain {
	let text = '';
	const links: TextLink[] = [];
	for (const block of blocks) {
		if (!block.text) continue;
		if (text) text += sep;
		const offset = text.length;
		text += block.text;
		for (const link of block.links) {
			links.push({
				...link,
				start: link.start + offset,
				end: link.end + offset,
			});
		}
	}
	return { text, links };
}

/** Puts `before` and `after` around a block's text. */
function wrap({ text, links }: Plain, before: string, after = ''): Plain {
	if (!text) return { text, links };
	return {
		text: before + text + after,
		links: links.map((l) => ({
			...l,
			start: l.start + before.length,
			end: l.end + before.length,
		})),
	};
}

/**
 * The blocks of prose, in order: paragraphs and headings; a quote as one
 * block in quotation marks; a list one item per line, with its bullet or
 * number. Code, HTML, MDX components and imports, tables, and footnote and
 * link definitions are left out.
 */
function blocks(nodes: Node[], urls: Map<string, string>): Plain[] {
	return nodes.map((node): Plain => {
		switch (node.type) {
			case 'paragraph':
			case 'heading':
				return flatten(pieces(node.children ?? [], urls));
			case 'blockquote':
				return wrap(join(blocks(node.children ?? [], urls), '\n\n'), '“', '”');
			case 'list': {
				const start = node.start ?? 1;
				const items = (node.children ?? []).map((item, i) =>
					wrap(
						join(blocks(item.children ?? [], urls), ' '),
						node.ordered ? `${start + i}. ` : '- ',
					),
				);
				return join(items, '\n');
			}
			default:
				return { text: '', links: [] };
		}
	});
}

/**
 * The first sentence of the first top-level paragraph of prose, cut at a
 * word boundary with "…" when it runs past 90 characters. Quotes, and
 * paragraphs with no text (an image alone), are skipped.
 */
export function firstSentence(
	body: string,
	options: ParseOptions = {},
): string {
	const root = parse(body, options);
	const urls = definitions(root);
	let text = '';
	for (const node of root.children ?? []) {
		if (node.type !== 'paragraph') continue;
		text = flatten(pieces(node.children ?? [], urls)).text;
		if (text) break;
	}
	const sentence = text.match(/^.+?[.?!:](?=\s|$)/)?.[0] ?? text;
	return sentence.length > MAX
		? sentence
				.slice(0, sentence.lastIndexOf(' ', MAX - 3))
				.replace(/[,;:]$/, '') + '…'
		: sentence;
}

/**
 * The whole body as plain text, a blank line between blocks (see `blocks`),
 * with where each link's text sits in it. URLs are as written, so a relative one still needs resolving against the entry's URL.
 */
export function plainTextWithLinks(
	body: string,
	options: ParseOptions = {},
): { text: string; links: TextLink[] } {
	const root = parse(body, options);
	return join(blocks(root.children ?? [], definitions(root)), '\n\n');
}

/** The whole body as plain text: plainTextWithLinks without the links. */
export function plainText(body: string, options: ParseOptions = {}): string {
	return plainTextWithLinks(body, options).text;
}

/** How to parse an entry's body: MDX for a .mdx file. */
export function parseOptions(entry: { filePath?: string }): ParseOptions {
	return { mdx: entry.filePath?.endsWith('.mdx') ?? false };
}

export function entryName(entry: {
	collection: string;
	body?: string;
	filePath?: string;
	data: { title?: string };
}): string {
	return entry.collection === 'notes'
		? firstSentence(entry.body ?? '', parseOptions(entry))
		: (entry.data.title ?? '');
}
