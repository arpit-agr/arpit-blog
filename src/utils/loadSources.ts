import type { AnyEntry } from '@appTypes/entries';
import { loadAllEntries } from '@utils/loadAllEntries';
import {
	deriveSources,
	host,
	isDomain,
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
	/** A link's site, shown in brackets after its title. */
	site?: Credit;
}

/**
 * An entry's credits, linked to Sources pages where they exist: a person's
 * page, otherwise the `via` URL, otherwise plain text. The bracket links to
 * the publication's page when it has one.
 */
export async function getCredits(entry: AnyEntry): Promise<EntryCredits> {
	const sources = await getSources();
	const personPage = (name: string) =>
		sources.personBySlug.get(personSlug(name))?.url ?? undefined;
	const publicationPage = (h: string) =>
		sources.publicationByHost.get(h)?.url ?? undefined;

	// Mentions in the order the frontmatter gives them, except anyone the
	// entry already credits as by or via: they're counted there.
	const credited = new Set(
		entry.collection === 'links'
			? [...(entry.data.by ?? []), ...(entry.data.via?.label ?? [])].map(
					personSlug,
				)
			: [],
	);
	const mentions = (entry.data.mentions ?? [])
		.filter((name) => !credited.has(personSlug(name)))
		.map((name) => ({ name, href: personPage(name) }));
	if (entry.collection !== 'links') return { by: [], via: [], mentions };

	const { by = [], via, link } = entry.data;
	const linkHost = host(link);
	return {
		by: by.map((name) => ({ name, href: personPage(name) })),
		via: (via?.label ?? []).map((name) => ({
			name,
			href:
				(isDomain(name) ? publicationPage(host(via!.url)) : personPage(name)) ??
				via!.url,
		})),
		mentions,
		site: {
			name: linkHost === 'youtube.com' ? 'YouTube' : linkHost,
			href: publicationPage(linkHost),
		},
	};
}
