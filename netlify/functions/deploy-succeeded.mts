/**
 * Posts new entries to Mastodon and Bluesky after each production deploy.
 *
 * Netlify runs a function with this file name whenever a deploy succeeds.
 * It reads /syndication.json from the deploy, skips anything already posted
 * (remembered in Netlify Blobs) or older than a week, and posts the rest.
 * Each platform is tracked separately, so if one fails it is retried on the
 * next deploy without posting twice to the other.
 *
 * Environment variables (Netlify → Site configuration → Environment variables):
 * - MASTODON_TOKEN: access token of an app on indieweb.social with write:statuses
 * - BLUESKY_APP_PASSWORD: an app password from Bluesky → Settings → App passwords
 * Leave one unset to skip that platform.
 * - SYNDICATION_BUILD_HOOK: after posting anything, this rebuilds the site
 *   once, so the new entry's "Join the conversation" links (found at build
 *   time by src/utils/syndicationLinks.ts) appear. That build posts nothing
 *   new, so it ends there.
 */
import { getStore } from '@netlify/blobs';

const SITE = 'https://arpit.blog';
const MASTODON_INSTANCE = 'https://indieweb.social';
const BLUESKY_HANDLE = 'arpit.codes';
const BLUESKY_SERVICE = 'https://bsky.social';
const MAX_AGE_DAYS = 7;

// Mastodon counts every link as 23 characters; Bluesky counts graphemes.
const MASTODON_LIMIT = 500;
const MASTODON_LINK_LENGTH = 23;
const BLUESKY_LIMIT = 300;

export interface Item {
	url: string;
	collection: 'notes' | 'articles' | 'links';
	pubDate: string;
	title?: string;
	text: string;
}

interface Syndicated {
	mastodon?: string;
	bluesky?: string;
}

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
const length = (s: string) => [...segmenter.segment(s)].length;

/** Cuts text to at most `max` graphemes at a word boundary, adding "…". */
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

export function mastodonText(item: Item): string {
	const room = MASTODON_LIMIT - MASTODON_LINK_LENGTH - 2;
	return `${fit(item.text, room)}\n\n${item.url}`;
}

export function blueskyText(item: Item): { text: string; link: string } {
	const link = displayURL(item.url);
	const room = BLUESKY_LIMIT - length(link) - 2;
	return { text: `${fit(item.text, room)}\n\n${link}`, link };
}

async function postToMastodon(item: Item, token: string): Promise<string> {
	const res = await fetch(`${MASTODON_INSTANCE}/api/v1/statuses`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${token}`,
			'Content-Type': 'application/json',
			// Mastodon ignores a repeat of the same key, so a retry can't double-post.
			'Idempotency-Key': item.url,
		},
		body: JSON.stringify({
			status: mastodonText(item),
			visibility: 'public',
			language: 'en',
		}),
	});
	if (!res.ok) throw new Error(`Mastodon ${res.status}: ${await res.text()}`);
	return (await res.json()).url;
}

async function blueskySession(password: string) {
	const res = await fetch(
		`${BLUESKY_SERVICE}/xrpc/com.atproto.server.createSession`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ identifier: BLUESKY_HANDLE, password }),
		},
	);
	if (!res.ok) throw new Error(`Bluesky login ${res.status}: ${await res.text()}`);
	const { did, accessJwt } = await res.json();
	return { did: did as string, accessJwt: accessJwt as string };
}

async function postToBluesky(
	item: Item,
	session: { did: string; accessJwt: string },
): Promise<string> {
	const { text, link } = blueskyText(item);
	// Facets index UTF-8 bytes, not characters.
	const bytes = new TextEncoder();
	const byteStart = bytes.encode(text.slice(0, text.lastIndexOf(link))).length;
	const byteEnd = byteStart + bytes.encode(link).length;

	const record = {
		$type: 'app.bsky.feed.post',
		text,
		createdAt: new Date().toISOString(),
		langs: ['en'],
		facets: [
			{
				index: { byteStart, byteEnd },
				features: [{ $type: 'app.bsky.richtext.facet#link', uri: item.url }],
			},
		],
		embed: {
			$type: 'app.bsky.embed.external',
			external: {
				uri: item.url,
				title: item.title ?? fit(item.text, 100),
				description: '',
			},
		},
	};

	const res = await fetch(`${BLUESKY_SERVICE}/xrpc/com.atproto.repo.createRecord`, {
		method: 'POST',
		headers: {
			Authorization: `Bearer ${session.accessJwt}`,
			'Content-Type': 'application/json',
		},
		body: JSON.stringify({
			repo: session.did,
			collection: 'app.bsky.feed.post',
			record,
		}),
	});
	if (!res.ok) throw new Error(`Bluesky ${res.status}: ${await res.text()}`);
	const { uri } = await res.json();
	return `https://bsky.app/profile/${BLUESKY_HANDLE}/post/${uri.split('/').pop()}`;
}

export default async (req: Request) => {
	const { payload } = await req.json();

	// Deploy previews and branch deploys trigger this too; only production posts.
	if (payload?.context !== 'production') {
		return new Response(`Skipped: ${payload?.context} deploy`);
	}

	const base = payload.deploy_ssl_url ?? SITE;
	const res = await fetch(`${base}/syndication.json`);
	if (!res.ok) throw new Error(`syndication.json ${res.status}`);
	const { items } = (await res.json()) as { items: Item[] };

	const cutoff = Date.now() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
	const fresh = items.filter((item) => Date.parse(item.pubDate) >= cutoff);

	const store = getStore({ name: 'syndication', consistency: 'strong' });
	const mastodonToken = process.env.MASTODON_TOKEN;
	const blueskyPassword = process.env.BLUESKY_APP_PASSWORD;
	let session: Awaited<ReturnType<typeof blueskySession>> | undefined;
	const log: string[] = [];
	let posted = false;

	// Oldest first, so posts appear in the order they were published.
	for (const item of fresh.reverse()) {
		const record: Syndicated = (await store.get(item.url, { type: 'json' })) ?? {};

		try {
			if (mastodonToken && !record.mastodon) {
				record.mastodon = await postToMastodon(item, mastodonToken);
				posted = true;
				log.push(`Mastodon: ${item.url} → ${record.mastodon}`);
			}
		} catch (error) {
			log.push(`Mastodon failed for ${item.url}: ${error}`);
		}

		try {
			if (blueskyPassword && !record.bluesky) {
				session ??= await blueskySession(blueskyPassword);
				record.bluesky = await postToBluesky(item, session);
				posted = true;
				log.push(`Bluesky: ${item.url} → ${record.bluesky}`);
			}
		} catch (error) {
			log.push(`Bluesky failed for ${item.url}: ${error}`);
		}

		await store.setJSON(item.url, record);
	}

	const hook = process.env.SYNDICATION_BUILD_HOOK;
	if (posted && hook) {
		try {
			const res = await fetch(hook, { method: 'POST', body: '{}' });
			log.push(res.ok ? 'Rebuilding for the new posts' : `Build hook ${res.status}`);
		} catch (error) {
			log.push(`Build hook failed: ${error}`);
		}
	}

	const summary = log.length ? log.join('\n') : 'Nothing new to post';
	console.log(summary);
	return new Response(summary);
};
