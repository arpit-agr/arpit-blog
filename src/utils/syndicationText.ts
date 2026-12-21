/**
 * The text of the Mastodon and Bluesky posts that netlify/functions/
 * post-to-socials.mts makes for each new entry. Pure, so it's tested with
 * the rest of src/utils (a test file in netlify/functions would be deployed
 * as a function).
 */
import type { TextLink } from './entryName.ts';
import type { SyndicationLinks } from './syndicationLinks.ts';
import { listParts } from './list.ts';

/** An entry as src/pages/syndication.json.ts lists it. */
export interface Item {
	url: string;
	/** The entry's file, from the project root: where its links get written. */
	source: string;
	/** Where it was posted already, from its front matter. */
	syndication?: SyndicationLinks;
	collection: 'notes' | 'articles' | 'links';
	pubDate: string;
	title?: string;
	/** The Bluesky card's description. Links: who made the piece, and where. */
	description?: string;
	text: string;
	/** Links in `text`, with absolute URLs. Notes only. */
	links?: TextLink[];
}

// Mastodon counts every link as 23 characters; Bluesky counts graphemes.
const MASTODON_LIMIT = 500;
const MASTODON_LINK_LENGTH = 23;
const BLUESKY_LIMIT = 300;

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const length = (s: string) => [...segmenter.segment(s)].length;

/**
 * Cuts text to at most `max` graphemes at a word boundary, adding "…".
 * Whatever comes before the "…" is always the start of `text`.
 */
export function fit(text: string, max: number): string {
	if (length(text) <= max) return text;
	const graphemes = [...segmenter.segment(text)].map((s) => s.segment);
	const cut = graphemes.slice(0, max - 1).join('');
	const space = cut.search(/\s\S*$/);
	return (space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '') + '…';
}

/** The link as it reads in a post: no scheme, no trailing slash. */
export const displayURL = (url: string) =>
	url.replace(/^https?:\/\//, '').replace(/\/$/, '');

/**
 * Who made a linked piece and where it lives: "by Simon Willison
 * (simonwillison.net)", or just "(simonwillison.net)" with no byline. A link
 * post goes out from my account, so without this a first-person title like
 * "My approach to running a link blog" reads as mine.
 */
export function linkCredit(link: string, byline: readonly string[] = []): string {
	const host = URL.parse(link)?.hostname.replace(/^www\./, '');
	const by = listParts(byline)
		.map((part) => ('item' in part ? part.item : part.literal))
		.join('');
	return [by && `by ${by}`, host && `(${host})`].filter(Boolean).join(' ');
}

/** Mastodon's API takes plain text only, so links in a note stay as text. */
export function mastodonText(item: Item): string {
	const room = MASTODON_LIMIT - MASTODON_LINK_LENGTH - 2;
	return `${fit(item.text, room)}\n\n${item.url}`;
}

interface LinkFacet {
	index: { byteStart: number; byteEnd: number };
	features: [{ $type: 'app.bsky.richtext.facet#link'; uri: string }];
}

/**
 * The Bluesky post's text and link facets: the note's own links that
 * survive the cut to 300 graphemes, then the link back to the entry.
 * Facets index UTF-8 bytes, not characters.
 */
export function blueskyText(item: Item): { text: string; facets: LinkFacet[] } {
	const link = displayURL(item.url);
	const room = BLUESKY_LIMIT - length(link) - 2;
	const body = fit(item.text, room);
	const kept = body === item.text ? body.length : body.length - '…'.length;
	const text = `${body}\n\n${link}`;

	const links: TextLink[] = [
		...(item.links ?? []).filter((l) => l.end <= kept),
		{ start: text.length - link.length, end: text.length, url: item.url },
	];
	const bytes = new TextEncoder();
	const offset = (i: number) => bytes.encode(text.slice(0, i)).length;
	const facets = links.map(
		(l): LinkFacet => ({
			index: { byteStart: offset(l.start), byteEnd: offset(l.end) },
			features: [{ $type: 'app.bsky.richtext.facet#link', uri: l.url }],
		}),
	);
	return { text, facets };
}
