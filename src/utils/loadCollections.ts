import type { AnyEntry } from '@appTypes/entries';
import { loadAllEntries } from '@utils/loadAllEntries';
import data from '../data/collections.json';

// Collections (src/data/collections.json): a hand-made index of related
// entries, ordered by the stages of a "map" entry.

export interface Stage {
	/** The stage's number in the map, kept when empty stages are left out. */
	number: number;
	name: string;
	gloss: string;
	entries: AnyEntry[];
}

export interface Collection {
	slug: string;
	title: string;
	intro: string;
	url: string;
	map: AnyEntry;
	/** Only stages with entries. */
	stages: Stage[];
	/** The map, then every placed entry in stage order: for "n of N" and Before/Next. */
	sequence: AnyEntry[];
}

export interface Placement {
	collection: Collection;
	/** "Start here" for the map, else the stage's name. */
	stage: string;
	position: number;
	previous?: AnyEntry;
	next?: AnyEntry;
}

const key = (entry: AnyEntry) => `${entry.collection}/${entry.id}`;

let cached: Promise<Collection[]> | undefined;

export function getCollections(): Promise<Collection[]> {
	cached ??= loadAllEntries().then((entries) => {
		const byPath = new Map(
			entries.map((entry) => [
				entry.filePath?.replace(/^src\/data\//, ''),
				entry,
			]),
		);
		const find = (path: string) => {
			const entry = byPath.get(path);
			if (!entry)
				throw new Error(`Collections: no published entry at src/data/${path}`);
			return entry;
		};

		return data.collections.map((c) => {
			const map = find(c.map);
			const stages = c.stages
				.map((stage, i) => ({
					number: i + 1,
					name: stage.name,
					gloss: stage.gloss,
					entries: stage.entries.map(find),
				}))
				.filter((stage) => stage.entries.length > 0);
			const collection: Collection = {
				slug: c.slug,
				title: c.title,
				intro: c.intro,
				url: `/collections/${c.slug}/`,
				map,
				stages,
				sequence: [map, ...stages.flatMap((stage) => stage.entries)],
			};

			// A warning, not a failure: placing a post is an editorial call.
			const placed = new Set(collection.sequence.map(key));
			for (const entry of entries) {
				if (entry.data.tags.includes(c.warnTag) && !placed.has(key(entry))) {
					console.warn(
						`[collections] ${entry.filePath} is tagged "${c.warnTag}" but isn't placed in "${c.title}" (src/data/collections.json).`,
					);
				}
			}
			return collection;
		});
	});
	return cached;
}

/** Where an entry sits in a collection, if it's in one. */
export async function getPlacement(
	entry: AnyEntry,
): Promise<Placement | undefined> {
	for (const collection of await getCollections()) {
		const i = collection.sequence.findIndex((e) => key(e) === key(entry));
		if (i === -1) continue;
		return {
			collection,
			stage:
				i === 0
					? 'Start here'
					: collection.stages.find((s) =>
							s.entries.some((e) => key(e) === key(entry)),
						)!.name,
			position: i + 1,
			previous: collection.sequence[i - 1],
			next: collection.sequence[i + 1],
		};
	}
	return undefined;
}
