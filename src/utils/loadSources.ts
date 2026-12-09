import type { AnyEntry } from '@appTypes/entries';
import { loadAllEntries } from '@utils/loadAllEntries';
import {
	deriveSources,
	personSlug,
	type SourceEntry,
	type Sources,
} from '@utils/sources';

export type SiteSourceEntry = SourceEntry & { source: AnyEntry };

let cached: Promise<Sources<SiteSourceEntry>> | undefined;

/**
 * The site's Sources, derived once per build from every published entry.
 * See `@utils/sources` for the rules.
 */
export function getSources(): Promise<Sources<SiteSourceEntry>> {
	cached ??= loadAllEntries().then((entries) =>
		deriveSources(
			entries.map((entry): SiteSourceEntry => {
				const link = entry.collection === 'links' ? entry.data : undefined;
				return {
					source: entry,
					date: entry.data.pubDate,
					byline: link?.byline ?? [],
					via: link?.via?.label ?? [],
					mentions: entry.data.mentions ?? [],
				};
			}),
		),
	);
	return cached;
}

/** A name in an entry's credits, and where it links: its Sources page if it has one. */
export interface Credit {
	name: string;
	href?: string;
}

export interface EntryCredits {
	by: Credit[];
	via: Credit[];
	/** People the entry mentions (not linked or sent me), in frontmatter order. */
	mentions: Credit[];
}

/**
 * An entry's credits, linked to Sources pages where they exist: a person's
 * page, otherwise the `via` URL, otherwise plain text.
 */
export async function getCredits(entry: AnyEntry): Promise<EntryCredits> {
	const sources = await getSources();
	const personPage = (name: string) =>
		sources.personBySlug.get(personSlug(name))?.url ?? undefined;

	// Mentions in the order the frontmatter gives them, except anyone the
	// entry already credits in its byline or via: they're counted there.
	const credited = new Set(
		entry.collection === 'links'
			? [...(entry.data.byline ?? []), ...(entry.data.via?.label ?? [])].map(
					personSlug,
				)
			: [],
	);
	const mentions = (entry.data.mentions ?? [])
		.filter((name) => !credited.has(personSlug(name)))
		.map((name) => ({ name, href: personPage(name) }));
	if (entry.collection !== 'links') return { by: [], via: [], mentions };

	const { byline = [], via } = entry.data;
	return {
		by: byline.map((name) => ({ name, href: personPage(name) })),
		via: (via?.label ?? []).map((name) => ({
			name,
			href: personPage(name) ?? via!.url,
		})),
		mentions,
	};
}
