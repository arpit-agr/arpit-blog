/**
 * Sources: the people behind the entries.
 *
 * Everything comes from what the posts state; nothing is guessed.
 * Pure and framework-free, so it runs in Node as well as Astro.
 * `getSources()` in `@utils/loadSources` feeds it the site's real entries.
 *
 * Rules (see IMPLEMENTATION-HANDOFF.md §3):
 * - People come from frontmatter only:
 *   `byline` (linked), the names in a `via` (sent me) and `mentions` (mentioned).
 * - Publications and organisations aren't sources: people write for them.
 *   A link with no named author has no `byline` and credits no one.
 * - Each entry counts once per person, under its closest relationship:
 *   linked, then sent me, then mentioned.
 * - A person gets their own page at two or more entries.
 */

export type Relationship = 'linked' | 'via' | 'mentioned';

/** Closest first. */
export const RELATIONSHIPS: readonly Relationship[] = [
	'linked',
	'via',
	'mentioned',
];

export const RELATIONSHIP_LABEL: Record<Relationship, string> = {
	linked: 'linked',
	via: 'sent me',
	mentioned: 'mentioned',
};

/** What the derivation needs from an entry. */
export interface SourceEntry {
	date: Date;
	byline: readonly string[];
	mentions: readonly string[];
	via: readonly string[];
}

export interface SourceEntryRef<E extends SourceEntry> {
	entry: E;
	/** The closest relationship; the one the entry is counted under. */
	relationship: Relationship;
	/** Every relationship this entry has with the person. */
	relationships: Relationship[];
}

export interface Person<E extends SourceEntry = SourceEntry> {
	slug: string;
	name: string;
	/** `/sources/<slug>/`, or null when the person has fewer than two entries. */
	url: string | null;
	/** Newest first. */
	entries: SourceEntryRef<E>[];
	counts: Record<Relationship, number>;
	total: number;
}

export interface Sources<E extends SourceEntry = SourceEntry> {
	/** Most entries first, then by name. */
	people: Person<E>[];
	personBySlug: Map<string, Person<E>>;
}

export function host(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return '';
	}
}

export const personSlug = (name: string) =>
	name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ’']/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

export function deriveSources<E extends SourceEntry>(
	entries: readonly E[],
): Sources<E> {
	const drafts = new Map<
		string,
		{ name: string; relations: Map<E, Set<Relationship>> }
	>();

	const add = (name: string, e: E, r: Relationship) => {
		const slug = personSlug(name);
		let d = drafts.get(slug);
		if (!d) drafts.set(slug, (d = { name, relations: new Map() }));
		let set = d.relations.get(e);
		if (!set) d.relations.set(e, (set = new Set()));
		set.add(r);
	};

	for (const e of entries) {
		for (const n of e.byline) add(n, e, 'linked');
		for (const n of e.via) add(n, e, 'via');
		for (const n of e.mentions) add(n, e, 'mentioned');
	}

	// Each entry counts once, under its closest relationship.
	const people: Person<E>[] = [...drafts]
		.map(([slug, d]) => {
			const entries: SourceEntryRef<E>[] = [...d.relations]
				.map(([entry, set]) => {
					const relationships = RELATIONSHIPS.filter((r) => set.has(r));
					return { entry, relationship: relationships[0], relationships };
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
				slug,
				name: d.name,
				url: total >= 2 ? `/sources/${slug}/` : null,
				entries,
				counts,
				total,
			};
		})
		.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

	return { people, personBySlug: new Map(people.map((p) => [p.slug, p])) };
}

/** "linked 8 · sent me 3": a person's entries by relationship, closest first. */
export function breakdown(counts: Record<Relationship, number>): string {
	return RELATIONSHIPS.filter((r) => counts[r] > 0)
		.map((r) => `${RELATIONSHIP_LABEL[r]} ${counts[r]}`)
		.join(' · ');
}
