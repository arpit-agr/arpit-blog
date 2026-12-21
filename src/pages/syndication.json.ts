import type { APIContext } from 'astro';
import { loadAllEntries } from '@utils/loadAllEntries';
import { parseOptions, plainTextWithLinks } from '@utils/entryName';
import { linkCredit, type Item } from '@utils/syndicationText';

/**
 * The newest entries, ready to post to Mastodon and Bluesky. Read by
 * netlify/functions/post-to-socials.mts after each production deploy.
 *
 * - notes: the whole note as plain text (the function trims it to fit),
 *   with where its links are, for Bluesky's link facets
 * - articles: the title
 * - links: the title of the linked piece, who made it and where (linkCredit)
 *
 * Every post links back to the entry on this site, so Bridgy can later
 * send responses back here as webmentions.
 *
 * Each item also says which file the entry is (`source`), and where it was
 * posted already (`syndication`, from its front matter), so the function
 * knows what to post and where to write down the posts it makes.
 *
 * The 10 is only a window: the function's 7-day cutoff, its record in
 * Netlify Blobs and the entries' front matter decide what actually gets
 * posted.
 */
export async function GET(context: APIContext) {
	const origin = context.site!.origin;
	const entries = (await loadAllEntries()).slice(0, 10);

	const items = entries.map((entry): Item => {
		const url = new URL(entry.absoluteURL, origin).href;
		const base = {
			url,
			source: entry.filePath!,
			syndication: entry.data.syndication,
			collection: entry.collection,
			pubDate: entry.data.pubDate.toISOString(),
		};
		if (entry.collection === 'links') {
			const { title, link, byline } = entry.data;
			const credit = linkCredit(link, byline);
			return { ...base, title, description: credit, text: `${title}, ${credit}` };
		}
		if (entry.collection !== 'notes') {
			return { ...base, title: entry.data.title, text: entry.data.title };
		}
		const { text, links } = plainTextWithLinks(
			entry.body ?? '',
			parseOptions(entry),
		);
		return {
			...base,
			text,
			// Relative links resolve against the note; ones that don't parse are dropped.
			links: links.flatMap((link) => {
				const href = URL.parse(link.url, url)?.href;
				return href ? [{ ...link, url: href }] : [];
			}),
		};
	});

	return new Response(JSON.stringify({ items }, null, '\t'), {
		headers: { 'Content-Type': 'application/json' },
	});
}
