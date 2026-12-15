/**
 * Editorial rules, checked against every entry in src/data. Front matter
 * shape is checked by the schemas in src/content.config.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from 'yaml';

const root = new URL('../data/', import.meta.url).pathname;

interface Entry {
	path: string;
	raw: string;
	data: {
		title?: string;
		tags?: string[];
		byline?: string | string[];
		via?: { url: string; label: string | string[] };
		mentions?: string | string[];
	};
}

function walk(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
		d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)],
	);
}

const entries: Entry[] = ['notes', 'articles', 'links'].flatMap((kind) =>
	walk(join(root, kind))
		.filter((f) => /\.mdx?$/.test(f))
		.map((f) => {
			const raw =
				readFileSync(f, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
			return { path: relative(root, f), raw, data: parse(raw) ?? {} };
		}),
);

// Tags that only say what form an entry takes. They come on top of topic
// tags, never instead of them.
const formatTags = new Set([
	'til',
	'video',
	'course',
	'resource',
	'conference',
]);

// Entries from before these checks. Fix them and drop them from here; don't
// add new ones.
const grandfathered = {
	singletonTags: new Set(['operating-system', 'dependencies', 'maths']),
	formatOnly: new Set(['notes/sotb-2026.md', 'notes/web-day-out-2026.md']),
};

const slugify = (name: string) =>
	name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^\w\s-]/g, '')
		.trim()
		.replace(/\s+/g, '-');

const list = (v: string | string[] | undefined) =>
	v === undefined ? [] : [v].flat();

test('content: found the entries', () => {
	assert.ok(entries.length > 50, `only ${entries.length} entries found`);
});

test('content: file and folder names are plain slugs (no apostrophes, spaces or punctuation)', () => {
	const bad = entries
		.map((e) => e.path)
		.filter((p) =>
			p
				.replace(/\.mdx?$/, '')
				.split('/')
				.some((part) => !/^[A-Za-z0-9-]+$/.test(part)),
		);
	assert.deepEqual(
		bad,
		[],
		'Rename these: "apostrophe’s trimmed" → apostrophes-trimmed',
	);
});

test('content: tags are quoted in the front matter', () => {
	const bad = entries.filter((e) => {
		const block = e.raw.match(/^tags:(.*(?:\n[ \t]+-.*)*)/m)?.[1] ?? '';
		const items = block.includes('[')
			? block.replace(/^[\s[]+|[\s\]]+$/g, '').split(/\s*,\s*/)
			: block
					.split('\n')
					.filter((l) => l.trim().startsWith('-'))
					.map((l) => l.replace(/^\s*-\s*/, ''));
		return items.filter(Boolean).some((t) => !/^(['"]).*\1$/.test(t.trim()));
	});
	assert.deepEqual(
		bad.map((e) => e.path),
		[],
	);
});

test('content: every entry has a topic tag, not only format tags', () => {
	const bad = entries.filter(
		(e) =>
			!grandfathered.formatOnly.has(e.path) &&
			(e.data.tags ?? []).every((t) => formatTags.has(t)),
	);
	assert.deepEqual(
		bad.map((e) => e.path),
		[],
		`Format tags (${[...formatTags]}) come on top of a topic tag`,
	);
});

test('content: no tag is used by only one entry (a tag on one entry connects nothing)', () => {
	const counts = new Map<string, number>();
	for (const e of entries)
		for (const t of e.data.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
	const singletons = [...counts]
		.filter(([t, n]) => n < 2 && !grandfathered.singletonTags.has(t))
		.map(([t]) => t);
	assert.deepEqual(
		singletons,
		[],
		'Reuse an existing tag, or tag a second entry that fits',
	);
});

test('content: people are credited, not tagged', () => {
	const people = new Set(
		entries.flatMap((e) =>
			[
				...list(e.data.byline),
				...list(e.data.via?.label),
				...list(e.data.mentions),
			].map(slugify),
		),
	);
	const bad = entries.flatMap((e) =>
		(e.data.tags ?? [])
			.filter((t) => people.has(t))
			.map((t) => `${e.path}: ${t}`),
	);
	assert.deepEqual(bad, [], 'Use byline, via or mentions instead');
});

test("content: link titles don't carry the site's name", () => {
	const siteName = [
		/\s[|·•]\s/, // "Title | MDN", "Title · GitHub"
		/\s[-–—]\s*YouTube$/i,
		/\s[-–—]\s*MDN\b/,
		/\s[-–—]\s.*[’']s (Blog|Website|Site)$/i, // " - Jim Nielsen’s Blog"
		/^[^:]{2,30}: (Journal|Links|Notes)\s*[—–-]/, // "Adactio: Journal—"
	];
	const bad = entries
		.filter((e) => e.path.startsWith('links/'))
		.filter((e) => siteName.some((re) => re.test(e.data.title ?? '')))
		.map((e) => `${e.path}: ${e.data.title}`);
	assert.deepEqual(bad, []);
});
