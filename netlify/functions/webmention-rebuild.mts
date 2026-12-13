/**
 * Rebuilds the site every six hours, but only if new webmentions arrived.
 *
 * Responses are rendered at build time (src/utils/webmentions.ts), so a new
 * reply only shows after a build. Building on every webmention would spend
 * the free plan's 300 build minutes a month on a single popular post, so
 * this checks webmention.io on a schedule instead and calls the build hook
 * when the newest webmention ID has gone past the last one seen. The last
 * ID is kept in Netlify Blobs and only moves on once the build hook has
 * accepted the request, so a failed call is retried on the next run.
 *
 * Environment variables (Netlify → Site configuration → Environment variables):
 * - WEBMENTION_IO_TOKEN: the API key from webmention.io/settings
 * - WEBMENTION_BUILD_HOOK: a build hook URL from Netlify → Build & deploy → Build hooks
 * Without either, it does nothing.
 */
import { getStore } from '@netlify/blobs';

const DOMAIN = 'arpit.blog';
const KEY = 'last-seen-id';

export const config = {
	schedule: '0 */6 * * *',
};

/** The highest webmention ID after `since`, or undefined when none is newer. */
async function newestId(token: string, since?: number): Promise<number | undefined> {
	const api = new URL('https://webmention.io/api/mentions.jf2');
	api.search = new URLSearchParams({
		domain: DOMAIN,
		token,
		'per-page': '100',
		...(since !== undefined && { since_id: String(since) }),
	}).toString();
	const res = await fetch(api, { signal: AbortSignal.timeout(15_000) });
	if (!res.ok) throw new Error(`webmention.io ${res.status}`);
	const { children = [] } = (await res.json()) as {
		children?: { 'wm-id': number }[];
	};
	const ids = children.map((c) => c['wm-id']).filter((id) => id > (since ?? 0));
	return ids.length ? Math.max(...ids) : undefined;
}

export default async () => {
	const token = process.env.WEBMENTION_IO_TOKEN;
	const hook = process.env.WEBMENTION_BUILD_HOOK;
	if (!token || !hook) {
		console.log('Skipped: WEBMENTION_IO_TOKEN or WEBMENTION_BUILD_HOOK unset');
		return;
	}

	const store = getStore({ name: 'webmentions', consistency: 'strong' });
	const stored = await store.get(KEY);
	const lastSeen = stored ? Number(stored) : undefined;

	const newest = await newestId(token, lastSeen);
	if (newest === undefined) {
		console.log(`Nothing new since webmention ${lastSeen ?? '(none)'}`);
		return;
	}

	const res = await fetch(hook, { method: 'POST', body: '{}' });
	if (!res.ok) throw new Error(`Build hook ${res.status}: ${await res.text()}`);

	await store.set(KEY, String(newest));
	console.log(`New webmentions up to ${newest} (after ${lastSeen ?? 'none'}): rebuilding`);
};
