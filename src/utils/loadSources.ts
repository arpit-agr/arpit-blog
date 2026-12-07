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

let mentionsCache: Promise<Map<string, string[]>> | undefined;

// Entries are rebuilt on each load, so match them by key, not identity.
const entryKey = (entry: AnyEntry) => `${entry.collection}/${entry.id}`;

/**
 * The people an entry mentions who have a Sources page, for its footer.
 * People it links to or was sent by are credited as "by" and "via" instead.
 */
export async function getMentionedPeople(entry: AnyEntry): Promise<string[]> {
	mentionsCache ??= getSources().then((sources) => {
		const map = new Map<string, string[]>();
		for (const person of sources.people) {
			if (!person.url) continue;
			for (const ref of person.entries) {
				if (ref.relationship !== 'mentioned') continue;
				const key = entryKey(ref.entry.source);
				map.set(key, [...(map.get(key) ?? []), person.name]);
			}
		}
		return map;
	});
	return (await mentionsCache).get(entryKey(entry)) ?? [];
}
