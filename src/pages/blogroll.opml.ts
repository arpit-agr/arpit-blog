import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { byTitle, opml } from '@utils/opml';

// The blogroll as a file feed readers import. BaseHead links it with
// rel="blogroll", so tools that look for one can find it.
export const GET: APIRoute = async ({ site }) => {
	const feeds = byTitle(
		(await getCollection('blogroll')).map((entry) => entry.data),
	);
	return new Response(
		opml({
			title: "Arpit's Blogroll",
			ownerName: 'Arpit Agrawal',
			ownerId: new URL('/', site).href,
			feeds,
		}),
		{ headers: { 'Content-Type': 'text/x-opml; charset=utf-8' } },
	);
};
