/**
 * Editorial rules, checked against every entry in src/data. Front matter
 * shape is checked by the schemas in src/content.config.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from 'yaml';
import tagList from '../data/tags.json' with { type: 'json' };

const root = new URL('../data/', import.meta.url).pathname;

interface Entry {
	path: string;
	raw: string;
	body: string;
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
			const text = readFileSync(f, 'utf8');
			const raw = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '';
			const body = text.replace(/^---\n[\s\S]*?\n---/, '').trim();
			return { path: relative(root, f), raw, body, data: parse(raw) ?? {} };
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

test('content: the known-tags list is A to Z, unique, slug-shaped and all in use', () => {
	// src/data/tags.json: the schema in src/content.config.ts only lets an
	// entry use a tag listed there. A tag on one published entry is fine;
	// the site hides it until a second entry joins it (src/utils/topics.ts).
	const known = tagList.tags;
	const used = new Set(entries.flatMap((e) => e.data.tags ?? []));
	const problems = [
		...known
			.filter((t) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t))
			.map((t) => `${t}: use lowercase words joined by hyphens`),
		...known
			.filter((t, i) => known.indexOf(t) !== i)
			.map((t) => `${t}: listed twice`),
		...known
			.filter((t) => !used.has(t))
			.map((t) => `${t}: no entry uses it, so drop it`),
	];
	const sorted = [...known].sort((a, b) => a.localeCompare(b, 'en'));
	if (known.join() !== sorted.join()) problems.push('keep the list A to Z');
	assert.deepEqual(problems, [], 'Fix src/data/tags.json');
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

test('content: notes open with "TIL", not "Today I learned"', () => {
	// A note is named by its first sentence, cut at 90 characters (see
	// src/utils/entryName.ts). Links and articles have titles.
	const bad = entries
		.filter((e) => e.path.startsWith('notes/'))
		.filter((e) => /^today,? i learned\b/i.test(e.body))
		.map((e) => e.path);
	assert.deepEqual(
		bad,
		[],
		'Start with "TIL", then what you learned, then where you learned it',
	);
});

test('content: no TKTK placeholders left in an entry or its demo', () => {
	// TKTK marks text still to write. The build would publish it as it is.
	const text = /\.(mdx?|html|css|js|json)$/;
	const bad = ['notes', 'articles', 'links'].flatMap((kind) =>
		walk(join(root, kind))
			.filter((f) => text.test(f))
			.flatMap((f) =>
				readFileSync(f, 'utf8')
					.split('\n')
					.flatMap((line, i) =>
						line.includes('TKTK') ? [`${relative(root, f)}:${i + 1}`] : [],
					),
			),
	);
	assert.deepEqual(bad, [], 'Replace the TKTK placeholders before publishing');
});

test('content: each demo folder is embedded once, and each <Demo> has a folder', () => {
	// A post's demos are demo/ and demo-<name>/ beside its index.mdx (see
	// src/utils/demoPath.ts). The build stops on a <Demo> without one; this
	// also catches a demo that's embedded twice, or not at all.
	const demoFolder = /^demo(?:-([a-z0-9]+(?:-[a-z0-9]+)*))?$/;
	const bad: string[] = [];
	for (const kind of ['notes', 'articles', 'links']) {
		for (const file of walk(join(root, kind))) {
			const path = relative(root, file);
			const folders = path.split('/').slice(0, -1);
			// demoPath reads any demo-* folder as a demo, so a post can't live in one.
			if (/\.mdx?$/.test(path) && folders.some((f) => /^demo(-|$)/.test(f))) {
				bad.push(
					`${path}: a post in a folder named demo or demo-*, which the build reads as a demo`,
				);
			}
			if (!path.endsWith('/index.mdx')) continue;
			const dir = file.slice(0, -'/index.mdx'.length);
			const post = path.slice(0, -'/index.mdx'.length);
			const folderKeys = readdirSync(dir, { withFileTypes: true })
				.filter((d) => d.isDirectory() && /^demo(-|$)/.test(d.name))
				.map((d) => {
					const match = d.name.match(demoFolder);
					if (!match)
						bad.push(
							`${post}/${d.name}/: name a demo folder demo-<lowercase-words>`,
						);
					return match ? (match[1] ?? '') : undefined;
				})
				.filter((key) => key !== undefined);
			// <Demo …> tags, outside code fences, with their name="…" if any.
			const mdx = readFileSync(file, 'utf8').replace(/^```[\s\S]*?^```/gm, '');
			const used = [
				...mdx.matchAll(/<Demo\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g),
			].map(
				([, attributes]) => attributes.match(/\bname="([^"]*)"/)?.[1] ?? '',
			);
			const label = (key: string) => (key ? `demo-${key}/` : 'demo/');
			for (const key of new Set(used.filter((k, i) => used.indexOf(k) !== i))) {
				bad.push(`${post}: embeds ${label(key)} more than once`);
			}
			for (const key of new Set(used)) {
				if (!folderKeys.includes(key))
					bad.push(
						`${post}: <Demo${key ? ` name="${key}"` : ''}> has no ${label(key)}`,
					);
			}
			for (const key of folderKeys) {
				if (!used.includes(key))
					bad.push(`${post}: ${label(key)} isn't embedded by any <Demo>`);
			}
		}
	}
	assert.deepEqual(bad, []);
});
