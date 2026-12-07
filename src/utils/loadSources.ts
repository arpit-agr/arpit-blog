import type { AnyEntry } from '@appTypes/entries';
import { loadAllEntries } from '@utils/loadAllEntries';
import { deriveSources, type SourceEntry, type Sources } from '@utils/sources';

export type SiteSourceEntry = SourceEntry & { source: AnyEntry };

let cached: Promise<Sources<SiteSourceEntry>> | undefined;

/**
 * The site's Sources, derived once per build from every published entry.
 * See `@utils/sources` for the rules.
 */
export function getSources(): Promise<Sources<SiteSourceEntry>> {
	cached ??= loadAllEntries().then((entries) =>
		deriveSources(
			entries.map((entry): SiteSourceEntry => ({
				source: entry,
				date: entry.data.pubDate,
				body: entry.body ?? '',
				by: entry.collection === 'links' ? (entry.data.by ?? []) : [],
				mentions: entry.data.mentions ?? [],
				via: entry.collection === 'links' ? entry.data.via : undefined,
				link: entry.collection === 'links' ? entry.data.link : undefined,
			})),
		),
	);
	return cached;
}
