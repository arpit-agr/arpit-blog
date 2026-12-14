import type { APIContext } from 'astro';
import { loadAllEntries } from '@utils/loadAllEntries';
import { plainText } from '@utils/entryName';

/**
 * The newest entries, ready to post to Mastodon and Bluesky. Read by
 * netlify/functions/deploy-succeeded.mts after each production deploy.
 *
 * - notes: the whole note as plain text (the function trims it to fit)
 * - articles: the title
 * - links: the title of the linked piece
 *
 * Every post links back to the entry on this site, so Bridgy can later
 * send responses back here as webmentions.
 *
 * The 10 is only a window: the function's 7-day cutoff and its record in
 * Netlify Blobs decide what actually gets posted.
 */
export async function GET(context: APIContext) {
	const origin = context.site!.origin;
	const entries = (await loadAllEntries()).slice(0, 10);

	const items = entries.map((entry) => ({
		url: new URL(entry.absoluteURL, origin).href,
		collection: entry.collection,
		pubDate: entry.data.pubDate.toISOString(),
		title: entry.collection === 'notes' ? undefined : entry.data.title,
		text:
			entry.collection === 'notes'
				? plainText(entry.body ?? '')
				: entry.data.title,
	}));

	return new Response(JSON.stringify({ items }, null, '\t'), {
		headers: { 'Content-Type': 'application/json' },
	});
}
