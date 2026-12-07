import type { AnyEntry } from '@appTypes/entries';
import { loadAllEntries } from '@utils/loadAllEntries';
import { deriveBacklinks } from '@utils/backlinks';

let cached: Promise<Map<string, AnyEntry[]>> | undefined;

/** The entries that link to this one, newest first. See `@utils/backlinks`. */
export async function getBacklinks(entry: AnyEntry): Promise<AnyEntry[]> {
	cached ??= loadAllEntries().then((entries) => {
		const linked = deriveBacklinks(
			entries.map((source) => ({
				source,
				url: source.absoluteURL,
				body: source.body ?? '',
			})),
		);
		return new Map(
			[...linked].map(([url, list]) => [url, list.map((l) => l.source)]),
		);
	});
	return (await cached).get(entry.absoluteURL) ?? [];
}
