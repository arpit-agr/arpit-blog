/**
 * Posts new entries to Mastodon and Bluesky after each production deploy,
 * then writes where each went into the entry's front matter.
 *
 * Netlify calls its deploySucceeded handler whenever a deploy succeeds.
 * It reads /syndication.json from the deploy, skips anything already posted
 * (remembered in Netlify Blobs, or in the entry's front matter) or older than
 * a week, and posts the rest. Each platform is tracked separately, so if one
 * fails it is retried on the next deploy without posting twice to the other.
 *
 * The post URLs then go into the entry's `syndication` front matter (see
 * src/utils/syndicationLinks.ts), as a commit to main through the GitHub
 * API. That push deploys the site again, which shows the new "Reply on…"
 * links; the deploy finds nothing new to post, so it ends there. If the
 * commit fails, the URLs are still in Netlify Blobs, and the next deploy
 * within the week tries the commit again. Pull before editing an entry that
 * was just posted, as main has moved on.
 *
 * Environment variables (Netlify → Site configuration → Environment variables):
 * - MASTODON_TOKEN: access token of an app on indieweb.social with write:statuses
 * - BLUESKY_APP_PASSWORD: an app password from Bluesky → Settings → App passwords
 * Leave one unset to skip that platform.
 * - GITHUB_TOKEN: a fine-grained token for arpit-agr/arpit-blog alone, with
 *   Contents: read and write. Unset, nothing is written to the entries, and
 *   their "Reply on…" links don't appear.
 */
import { getStore } from '@netlify/blobs';
import type { DeploySucceededEvent } from '@netlify/functions';
import {
	blueskyText,
	fit,
	mastodonText,
	type Item,
} from '../../src/utils/syndicationText.ts';
import {
	withSyndication,
	type SyndicationLinks,
} from '../../src/utils/syndicationLinks.ts';

const MASTODON_INSTANCE = 'https://indieweb.social';
const BLUESKY_HANDLE = 'arpit.codes';
const BLUESKY_SERVICE = 'https://bsky.social';
const MAX_AGE_DAYS = 7;
const GITHUB_REPO = 'arpit-agr/arpit-blog';
const GITHUB_BRANCH = 'main';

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
	const { text, facets } = blueskyText(item);

	const record = {
		$type: 'app.bsky.feed.post',
		text,
		createdAt: new Date().toISOString(),
		langs: ['en'],
		facets,
		embed: {
			$type: 'app.bsky.embed.external',
			external: {
				uri: item.url,
				title: item.title ?? fit(item.text, 100),
				description: item.description ?? '',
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

/**
 * Writes `links` into the entry's front matter on GitHub, as one commit.
 * False if the file already had them.
 */
async function commitLinks(item: Item, links: SyndicationLinks, token: string): Promise<boolean> {
	const path = item.source.split('/').map(encodeURIComponent).join('/');
	const api = `https://api.github.com/repos/${GITHUB_REPO}/contents/${path}`;
	const headers = {
		Authorization: `Bearer ${token}`,
		Accept: 'application/vnd.github+json',
		'X-GitHub-Api-Version': '2022-11-28',
	};

	const res = await fetch(`${api}?ref=${GITHUB_BRANCH}`, { headers });
	if (!res.ok) throw new Error(`GitHub ${res.status}: ${await res.text()}`);
	const { content, sha } = await res.json();
	const before = Buffer.from(content, 'base64').toString('utf8');
	const after = withSyndication(before, links);
	if (after === before) return false;

	// The sha makes GitHub refuse the write if the file changed since it was
	// read: the next deploy then tries again on the new version.
	const put = await fetch(api, {
		method: 'PUT',
		headers,
		body: JSON.stringify({
			message: `Note where ${item.source} was posted`,
			content: Buffer.from(after).toString('base64'),
			sha,
			branch: GITHUB_BRANCH,
		}),
	});
	if (!put.ok) throw new Error(`GitHub ${put.status}: ${await put.text()}`);
	return true;
}

async function postNewEntries(event: DeploySucceededEvent): Promise<string> {
	// Deploy previews and branch deploys trigger this too; only production posts.
	if (event.deploy.context !== 'production') {
		return `Skipped: ${event.deploy.context} deploy`;
	}

	const res = await fetch(`${event.deploy.sslUrl}/syndication.json`);
	if (!res.ok) throw new Error(`syndication.json ${res.status}`);
	const { items } = (await res.json()) as { items: Item[] };

	const cutoff = Date.now() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
	const fresh = items.filter((item) => Date.parse(item.pubDate) >= cutoff);

	const store = getStore({ name: 'syndication', consistency: 'strong' });
	const mastodonToken = process.env.MASTODON_TOKEN;
	const blueskyPassword = process.env.BLUESKY_APP_PASSWORD;
	const githubToken = process.env.GITHUB_TOKEN;
	let session: Awaited<ReturnType<typeof blueskySession>> | undefined;
	const log: string[] = [];

	// Oldest first, so posts appear in the order they were published.
	for (const item of fresh.reverse()) {
		const record: SyndicationLinks = (await store.get(item.url, { type: 'json' })) ?? {};

		try {
			if (mastodonToken && !record.mastodon && !item.syndication?.mastodon) {
				record.mastodon = await postToMastodon(item, mastodonToken);
				log.push(`Mastodon: ${item.url} → ${record.mastodon}`);
			}
		} catch (error) {
			log.push(`Mastodon failed for ${item.url}: ${error}`);
		}

		try {
			if (blueskyPassword && !record.bluesky && !item.syndication?.bluesky) {
				session ??= await blueskySession(blueskyPassword);
				record.bluesky = await postToBluesky(item, session);
				log.push(`Bluesky: ${item.url} → ${record.bluesky}`);
			}
		} catch (error) {
			log.push(`Bluesky failed for ${item.url}: ${error}`);
		}

		await store.setJSON(item.url, record);

		// Whatever was posted, now or on an earlier deploy, that the front
		// matter doesn't have yet. The front matter wins where both have one.
		const links = { ...record, ...item.syndication };
		const missing = (['mastodon', 'bluesky'] as const).some(
			(network) => links[network] && !item.syndication?.[network],
		);
		if (!missing) continue;
		if (!githubToken) {
			log.push(`Not written to ${item.source}: GITHUB_TOKEN is unset`);
			continue;
		}
		try {
			if (await commitLinks(item, links, githubToken)) {
				log.push(`Committed the links to ${item.source}`);
			}
		} catch (error) {
			log.push(`Commit failed for ${item.source}: ${error}`);
		}
	}

	return log.length ? log.join('\n') : 'Nothing new to post';
}

export default {
	async deploySucceeded(event: DeploySucceededEvent) {
		console.log(await postNewEntries(event));
	},
};
