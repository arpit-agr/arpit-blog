import { getSources } from '@utils/loadSources';
import { getTopics } from '@utils/loadTopics';
import type { SearchPage } from '@utils/searchPages';

/**
 * The topic and person pages, for the search page to offer above its
 * results (src/scripts/search.js). Pagefind indexes entries only, so
 * a search for "css" or "Jeremy Keith" never finds /tags/css/ or
 * /sources/jeremy-keith/ on its own. Only people with a page are here:
 * someone credited once has none (see @utils/sources).
 */
export async function GET() {
	const topics: SearchPage[] = (await getTopics()).map(({ tag, count }) => ({
		name: tag,
		url: `/tags/${tag}/`,
		count,
	}));

	const people: SearchPage[] = (await getSources()).people.flatMap((person) =>
		person.url
			? [{ name: person.name, url: person.url, count: person.total }]
			: [],
	);

	return new Response(JSON.stringify({ topics, people }), {
		headers: { 'Content-Type': 'application/json' },
	});
}
