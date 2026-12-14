/**
 * Webmentions received by webmention.io, fetched once per build.
 *
 * How responses get here:
 * - Other sites send webmentions to the endpoint in BaseHead.astro.
 * - Bridgy (brid.gy) watches the Mastodon and Bluesky accounts. When someone
 *   replies to, likes or reposts a post that links to an entry (every post
 *   deploy-succeeded.mts makes does), Bridgy sends a webmention for it.
 *   It only checks recent posts, though, and never went back over the ones
 *   from before it was set up (December 2026). For an older post, paste its
 *   URL into "Resend for post" on the account's brid.gy page.
 * - netlify/functions/webmention-rebuild.mts checks webmention.io every six
 *   hours and rebuilds the site if anything new arrived, so a response
 *   shows within about six hours (or sooner, with any other deploy).
 *
 * WEBMENTION_IO_TOKEN is the API key from webmention.io/settings. Without
 * it, or if the API is down, entries simply show no responses: a build never
 * fails over webmentions.
 */

const DOMAIN = 'arpit.blog';
const PER_PAGE = 200;

type Property =
	| 'in-reply-to'
	| 'like-of'
	| 'repost-of'
	| 'bookmark-of'
	| 'mention-of'
	| 'rsvp';

interface JF2Entry {
	'wm-id': number;
	'wm-source': string;
	'wm-target': string;
	'wm-property': Property;
	'wm-private'?: boolean;
	url?: string;
	published?: string | null;
	'wm-received': string;
	name?: string;
	/** photo is webmention.io's archived copy, on avatars.webmention.io. */
	author?: { name?: string; url?: string; photo?: string };
	content?: { text?: string };
}

export interface Person {
	name: string;
	url?: string;
	/** An avatar URL: webmention.io's archived copy, so it outlives the original. */
	photo?: string;
}

export interface Response {
	kind: 'reply' | 'mention';
	author: Person;
	url: string;
	published: Date;
	/** A reply's text, or a mentioning page's title. */
	text: string;
}

export interface Responses {
	likes: Person[];
	reposts: Person[];
	bookmarks: Person[];
	/** Replies and mentions, oldest first, so a conversation reads in order. */
	replies: Response[];
}

const MAX_TEXT = 600;

/** One form per page: https, no query or hash, a trailing slash. */
export function normalize(url: string): string {
	const u = new URL(url);
	u.protocol = 'https:';
	u.hash = '';
	u.search = '';
	if (!u.pathname.endsWith('/')) u.pathname += '/';
	return u.href;
}

function trim(text: string): string {
	const flat = text.replace(/\s+/g, ' ').trim();
	if (flat.length <= MAX_TEXT) return flat;
	const cut = flat.slice(0, flat.lastIndexOf(' ', MAX_TEXT - 1));
	return cut.replace(/[\s,;:.]+$/, '') + '…';
}

/**
 * A name for someone who left theirs blank, from their profile URL: the
 * handle on Bluesky (bsky.app/profile/jane.bsky.social → jane.bsky.social)
 * or a Mastodon-style server (mastodon.social/@jane → @jane@mastodon.social),
 * otherwise the host, which for a personal site is the person. Undefined when
 * the URL doesn't parse.
 */
export function nameFromUrl(url: string | undefined): string | undefined {
	if (!url) return undefined;
	let u: URL;
	let segments: string[];
	try {
		u = new URL(url);
		segments = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
	} catch {
		return undefined;
	}
	if (u.hostname === 'bsky.app' && segments[0] === 'profile' && segments[1]) {
		return segments[1];
	}
	if (segments.length === 1 && /^@[^@]+$/.test(segments[0])) {
		return `${segments[0]}@${u.hostname}`;
	}
	return u.hostname;
}

/**
 * `url` when it is an http(s) URL, else undefined. The sender of a webmention
 * controls the URLs in it, and webmention.io passes a `javascript:` URL
 * through from ActivityStreams and JSON Feed sources: one must never reach
 * an href.
 */
export function webUrl(url: string | undefined): string | undefined {
	if (!url) return undefined;
	try {
		const { protocol } = new URL(url);
		return protocol === 'https:' || protocol === 'http:' ? url : undefined;
	} catch {
		return undefined;
	}
}

function person(entry: JF2Entry): Person {
	const { name, photo } = entry.author ?? {};
	const url = webUrl(entry.author?.url);
	return {
		// webmention.io accepts author URLs that don't parse (e.g. with spaces);
		// one of those must not throw and empty every entry's responses.
		name: name?.trim() || nameFromUrl(url) || 'Someone',
		url: url || undefined,
		photo: photo?.startsWith('https://') ? photo : undefined,
	};
}

/** Groups webmentions by the page they point at. Pure, for testing. */
export function groupMentions(entries: JF2Entry[]): Map<string, Responses> {
	const byTarget = new Map<string, Responses>();
	const seen = new Set<string>();

	for (const entry of entries) {
		if (entry['wm-private']) continue;
		let target: string;
		try {
			target = normalize(entry['wm-target']);
		} catch {
			continue;
		}
		const url = webUrl(entry.url) ?? webUrl(entry['wm-source']);
		if (!url) continue;
		// Bridgy re-sends a webmention when a post is edited; keep one.
		const key = `${target} ${entry['wm-property']} ${url}`;
		if (seen.has(key)) continue;
		seen.add(key);

		let group = byTarget.get(target);
		if (!group) {
			group = { likes: [], reposts: [], bookmarks: [], replies: [] };
			byTarget.set(target, group);
		}

		const author = person(entry);
		switch (entry['wm-property']) {
			case 'like-of':
				group.likes.push(author);
				break;
			case 'repost-of':
				group.reposts.push(author);
				break;
			case 'bookmark-of':
				group.bookmarks.push(author);
				break;
			case 'in-reply-to':
			case 'mention-of': {
				const reply = entry['wm-property'] === 'in-reply-to';
				// A mention is often a whole article: name it, don't quote it.
				const text = reply
					? (entry.content?.text ?? '')
					: (entry.name ?? entry.content?.text ?? '');
				group.replies.push({
					kind: reply ? 'reply' : 'mention',
					author,
					url,
					published: new Date(entry.published || entry['wm-received']),
					text: trim(text),
				});
				break;
			}
		}
	}

	for (const group of byTarget.values()) {
		group.replies.sort((a, b) => a.published.getTime() - b.published.getTime());
	}
	return byTarget;
}

async function fetchAll(token: string): Promise<JF2Entry[]> {
	const all: JF2Entry[] = [];
	for (let page = 0; ; page++) {
		const api = new URL('https://webmention.io/api/mentions.jf2');
		api.search = new URLSearchParams({
			domain: DOMAIN,
			token,
			'per-page': String(PER_PAGE),
			page: String(page),
		}).toString();
		const res = await fetch(api, { signal: AbortSignal.timeout(15_000) });
		if (!res.ok) throw new Error(`webmention.io ${res.status}`);
		const { children = [] } = (await res.json()) as { children?: JF2Entry[] };
		all.push(...children);
		if (children.length < PER_PAGE) return all;
	}
}

let cached: Promise<Map<string, Responses>> | undefined;

async function load(): Promise<Map<string, Responses>> {
	const token =
		import.meta.env.WEBMENTION_IO_TOKEN ?? process.env.WEBMENTION_IO_TOKEN;
	if (!token) {
		console.warn('[webmentions] WEBMENTION_IO_TOKEN unset: no responses shown');
		return new Map();
	}
	try {
		return groupMentions(await fetchAll(token));
	} catch (error) {
		console.warn(`[webmentions] ${error}: no responses shown`);
		return new Map();
	}
}

/** The responses to the page at `url`, or undefined when there are none. */
export async function getResponses(url: string): Promise<Responses | undefined> {
	cached ??= load();
	return (await cached).get(normalize(url));
}
