/**
 * Where each entry was posted on Mastodon and Bluesky, found at build time
 * from the accounts' public posts, for "Join the conversation" links.
 *
 * post-to-socials.mts posts new entries after a deploy and keeps the post
 * URLs in Netlify Blobs, but a build can't read those without credentials.
 * Asking the networks instead needs none and works locally too. It also finds
 * posts written by hand, not just the ones post-to-socials.mts made, since any
 * post that links to an entry counts. If several do, the earliest wins, as
 * that is where replies have gathered.
 *
 * Only the newest few hundred posts are read. If either network is down,
 * entries simply show no link for it: a build never fails over this.
 */
import { normalize } from '@utils/webmentions';

const SITE_HOST = 'arpit.blog';
const MASTODON = { instance: 'https://indieweb.social', acct: 'arpit' };
const BLUESKY = { handle: 'arpit.codes', api: 'https://public.api.bsky.app' };
const MAX_PAGES = 5;

export interface SyndicationLinks {
	mastodon?: string;
	bluesky?: string;
}

type Found = Map<string, { url: string; at: number }>;

const timeout = () => AbortSignal.timeout(15_000);

async function json(url: URL | string): Promise<any> {
	const res = await fetch(url, { signal: timeout() });
	if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
	return res.json();
}

/** Records the post at `url` under each entry it links to; the earliest wins. */
function record(found: Found, links: (string | undefined)[], url: string, at: number) {
	for (const link of links) {
		if (!link) continue;
		let target: string;
		try {
			if (new URL(link).hostname !== SITE_HOST) continue;
			target = normalize(link);
		} catch {
			continue;
		}
		const current = found.get(target);
		if (!current || at < current.at) found.set(target, { url, at });
	}
}

async function mastodonPosts(): Promise<Found> {
	const found: Found = new Map();
	const { id } = await json(
		`${MASTODON.instance}/api/v1/accounts/lookup?acct=${MASTODON.acct}`,
	);
	let maxId: string | undefined;
	for (let page = 0; page < MAX_PAGES; page++) {
		const api = new URL(`${MASTODON.instance}/api/v1/accounts/${id}/statuses`);
		api.search = new URLSearchParams({
			limit: '40',
			exclude_reblogs: 'true',
			...(maxId && { max_id: maxId }),
		}).toString();
		const statuses: any[] = await json(api);
		for (const status of statuses) {
			const hrefs = [...String(status.content).matchAll(/href="([^"]+)"/g)].map(
				(m) => m[1].replaceAll('&amp;', '&'),
			);
			record(found, [...hrefs, status.card?.url], status.url, Date.parse(status.created_at));
		}
		if (statuses.length < 40) break;
		maxId = statuses.at(-1).id;
	}
	return found;
}

async function blueskyPosts(): Promise<Found> {
	const found: Found = new Map();
	let cursor: string | undefined;
	for (let page = 0; page < MAX_PAGES; page++) {
		const api = new URL(`${BLUESKY.api}/xrpc/app.bsky.feed.getAuthorFeed`);
		api.search = new URLSearchParams({
			actor: BLUESKY.handle,
			limit: '100',
			filter: 'posts_no_replies',
			...(cursor && { cursor }),
		}).toString();
		const { feed = [], cursor: next } = await json(api);
		for (const { post, reason } of feed) {
			if (reason) continue; // a repost of someone else's post
			const { record: rec } = post;
			const links = [
				...(rec.facets ?? []).flatMap((f: any) =>
					(f.features ?? []).map((feature: any) => feature.uri),
				),
				rec.embed?.external?.uri,
			];
			const rkey = String(post.uri).split('/').pop();
			const url = `https://bsky.app/profile/${BLUESKY.handle}/post/${rkey}`;
			record(found, links, url, Date.parse(rec.createdAt));
		}
		if (!next) break;
		cursor = next;
	}
	return found;
}

async function settle(name: string, task: Promise<Found>): Promise<Found> {
	try {
		return await task;
	} catch (error) {
		console.warn(`[syndication] ${name}: ${error}: no links shown`);
		return new Map();
	}
}

let cached: Promise<[Found, Found]> | undefined;

/** The Mastodon and Bluesky posts of the page at `url`. */
export async function getSyndicationLinks(url: string): Promise<SyndicationLinks> {
	cached ??= Promise.all([
		settle('Mastodon', mastodonPosts()),
		settle('Bluesky', blueskyPosts()),
	]);
	const [mastodon, bluesky] = await cached;
	const target = normalize(url);
	return {
		mastodon: mastodon.get(target)?.url,
		bluesky: bluesky.get(target)?.url,
	};
}
