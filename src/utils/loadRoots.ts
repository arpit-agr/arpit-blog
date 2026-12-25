import { getCollection } from 'astro:content';
import { formatMonthName, getYearMonth } from '@utils/date';
import { loadAllEntries } from '@utils/loadAllEntries';
import { getSources } from '@utils/loadSources';

/** What the site's writing grows from, for the footer. */
export interface Roots {
	read: number;
	unread: number;
	feeds: number;
	people: number;
	/** The month of the oldest entry, e.g. "January 2024". */
	since: string;
}

async function load(): Promise<Roots> {
	const [books, feeds, sources, entries] = await Promise.all([
		getCollection('books'),
		getCollection('blogroll'),
		getSources(),
		loadAllEntries(),
	]);
	const withStatus = (status: 'read' | 'unread') =>
		books.filter(({ data }) => data.status === status).length;
	const { year, month } = getYearMonth(entries.at(-1)!.data.pubDate);
	return {
		read: withStatus('read'),
		unread: withStatus('unread'),
		feeds: feeds.length,
		people: sources.people.length,
		since: `${formatMonthName(year, Number(month))} ${year}`,
	};
}

let cached: Promise<Roots> | undefined;

/** Counted once per build, as every page has the footer. */
export function getRoots(): Promise<Roots> {
	cached ??= load();
	return cached;
}
