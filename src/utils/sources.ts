/**
 * Sources: the people and publications behind the entries.
 *
 * Everything comes from what the posts state; nothing is guessed.
 * Pure and framework-free, so it runs in Node as well as Astro.
 * `getSources()` in `@utils/loadSources` feeds it the site's real entries.
 *
 * Rules (see IMPLEMENTATION-HANDOFF.md §3):
 * - People come from frontmatter only:
 *   `by` (linked), the names in a `via` (sent me) and `mentions` (mentioned).
 * - Publications are domains:
 *   a link's domain when the link has no `by` (linked),
 *   a `via` whose label is a domain, like 'web.dev' (sent me),
 *   and domains linked in a post's text (cited).
 * - Platforms and my own domains are never publications.
 * - Each entry counts once per source, under its closest relationship:
 *   linked, then sent me, then mentioned or cited.
 * - A source gets its own page at two or more entries.
 */

export type Relationship = 'linked' | 'via' | 'mentioned' | 'cited';

/** Closest first. */
export const RELATIONSHIPS: readonly Relationship[] = [
	'linked',
	'via',
	'mentioned',
	'cited',
];

export const RELATIONSHIP_LABEL: Record<Relationship, string> = {
	linked: 'linked',
	via: 'sent me',
	mentioned: 'mentioned',
	cited: 'cited',
};

/** What the derivation needs from an entry. */
export interface SourceEntry {
	date: Date;
	/** Raw Markdown or MDX, frontmatter excluded. */
	body: string;
	by: readonly string[];
	mentions: readonly string[];
	via?: { url: string; label: readonly string[] };
	/** The linked page, for links. */
	link?: string;
}

export interface SourceEntryRef<E extends SourceEntry> {
	entry: E;
	/** The closest relationship; the one the entry is counted under. */
	relationship: Relationship;
	/** Every relationship this entry has with the source. */
	relationships: Relationship[];
	/** For a cited publication: the text of the first link to it. */
	linkText?: string;
}

interface SourceBase<E extends SourceEntry> {
	slug: string;
	name: string;
	/** `/sources/<slug>/`, or null when the source has fewer than two entries. */
	url: string | null;
	/** Newest first. */
	entries: SourceEntryRef<E>[];
	counts: Record<Relationship, number>;
	total: number;
}

export interface Person<
	E extends SourceEntry = SourceEntry,
> extends SourceBase<E> {
	type: 'person';
}

export interface Publication<
	E extends SourceEntry = SourceEntry,
> extends SourceBase<E> {
	type: 'publication';
	host: string;
}

export interface Sources<E extends SourceEntry = SourceEntry> {
	/** Most entries first, then by name. */
	people: Person<E>[];
	publications: Publication<E>[];
	personBySlug: Map<string, Person<E>>;
	publicationByHost: Map<string, Publication<E>>;
}

/** Hosts that carry many unrelated authors. Changes when the web does, not when you post. */
const PLATFORMS = new Set([
	'youtube.com',
	'github.com',
	'x.com',
	'twitter.com',
	'mastodon.social',
	'bsky.app',
	'codepen.io',
	'medium.com',
	'en.wikipedia.org',
	'front-end.social',
	'linkedin.com',
	'stackoverflow.com',
	'example.com',
]);
const OWN = /(^|\.)arpit\.(blog|codes)$/;

export function host(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return '';
	}
}

const isPublication = (h: string) => !!h && !PLATFORMS.has(h) && !OWN.test(h);

/** A via label that is a domain ('web.dev') names a publication; anything else is a person's name. */
export const isDomain = (label: string) =>
	/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(label);

export const personSlug = (name: string) =>
	name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ’']/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

const hostSlug = (h: string) => h.replace(/[^a-z0-9]+/g, '-');

/** Links in Markdown or HTML: their host and visible text. */
function bodyLinks(body: string): { host: string; text: string }[] {
	return [
		...body.matchAll(
			/\[([^\]]*)\]\(<?(https?:\/\/[^)\s>]+)|href="(https?:[^"]+)"/g,
		),
	].map((m) => ({
		host: host(m[2] || m[3]),
		text: (m[1] ?? '').replace(/[`*_]/g, '').trim(),
	}));
}

interface Draft<E extends SourceEntry> {
	slug: string;
	name: string;
	relations: Map<E, Set<Relationship>>;
	linkText: Map<E, string>;
}

export function deriveSources<E extends SourceEntry>(
	entries: readonly E[],
): Sources<E> {
	const people = new Map<string, Draft<E>>();
	const publications = new Map<string, Draft<E>>();

	const draft = (
		map: Map<string, Draft<E>>,
		key: string,
		slug: string,
		name: string,
	) => {
		let d = map.get(key);
		if (!d)
			map.set(
				key,
				(d = { slug, name, relations: new Map(), linkText: new Map() }),
			);
		return d;
	};
	const person = (name: string) => {
		const slug = personSlug(name);
		return draft(people, slug, slug, name);
	};
	const publication = (h: string) => draft(publications, h, hostSlug(h), h);
	const add = (d: Draft<E>, e: E, r: Relationship) => {
		let set = d.relations.get(e);
		if (!set) d.relations.set(e, (set = new Set()));
		set.add(r);
	};

	for (const e of entries) {
		const linked = e.link ? host(e.link) : '';

		for (const n of e.by) add(person(n), e, 'linked');
		if (!e.by.length && isPublication(linked))
			add(publication(linked), e, 'linked');

		if (e.via) {
			const h = host(e.via.url);
			for (const label of e.via.label) {
				if (!isDomain(label)) add(person(label), e, 'via');
				else if (isPublication(h)) add(publication(h), e, 'via');
			}
		}

		for (const n of e.mentions) add(person(n), e, 'mentioned');

		for (const l of bodyLinks(e.body)) {
			if (!isPublication(l.host) || l.host === linked) continue;
			const p = publication(l.host);
			add(p, e, 'cited');
			if (l.text && !p.linkText.has(e)) p.linkText.set(e, l.text);
		}
	}

	// Each entry counts once, under its closest relationship.
	const finish = (d: Draft<E>) => {
		const entries: SourceEntryRef<E>[] = [...d.relations]
			.map(([entry, set]) => {
				const relationships = RELATIONSHIPS.filter((r) => set.has(r));
				return {
					entry,
					relationship: relationships[0],
					relationships,
					linkText: d.linkText.get(entry),
				};
			})
			.sort((a, b) => b.entry.date.getTime() - a.entry.date.getTime());
		const counts = Object.fromEntries(
			RELATIONSHIPS.map((r) => [
				r,
				entries.filter((x) => x.relationship === r).length,
			]),
		) as Record<Relationship, number>;
		const total = entries.length;
		return {
			slug: d.slug,
			name: d.name,
			url: total >= 2 ? `/sources/${d.slug}/` : null,
			entries,
			counts,
			total,
		};
	};
	const order = (a: SourceBase<E>, b: SourceBase<E>) =>
		b.total - a.total || a.name.localeCompare(b.name);

	const P: Person<E>[] = [...people.values()]
		.map((d) => ({ ...finish(d), type: 'person' as const }))
		.sort(order);
	const Q: Publication<E>[] = [...publications]
		.map(([h, d]) => ({ ...finish(d), type: 'publication' as const, host: h }))
		.sort(order);

	// People and publications share /sources/<slug>/.
	const taken = new Map<string, string>();
	for (const s of [...P, ...Q]) {
		if (!s.url) continue;
		const other = taken.get(s.slug);
		if (other)
			throw new Error(`Sources: ${s.name} and ${other} would share ${s.url}`);
		taken.set(s.slug, s.name);
	}

	return {
		people: P,
		publications: Q,
		personBySlug: new Map(P.map((p) => [p.slug, p])),
		publicationByHost: new Map(Q.map((p) => [p.host, p])),
	};
}

/** "linked 8 · sent me 3": a source's entries by relationship, closest first. */
export function breakdown(counts: Record<Relationship, number>): string {
	return RELATIONSHIPS.filter((r) => counts[r] > 0)
		.map((r) => `${RELATIONSHIP_LABEL[r]} ${counts[r]}`)
		.join(' · ');
}
