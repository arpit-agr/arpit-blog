// Read-only audit of src/data for Direction B: content types, tags, via labels, and names in prose.
// Run from the repo root: node explorations/direction-b/audit.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import YAML from 'yaml';

const DATA = join(process.cwd(), 'src', 'data');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.mdx?$/.test(f) ? [p] : []; });
const entries = ['notes', 'articles', 'links'].flatMap((c) => walk(join(DATA, c)).map((file) => {
	const raw = readFileSync(file, 'utf8');
	const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
	const rel = relative(DATA, file);
	return { rel, collection: c, data: YAML.parse(m[1]), body: m[2] };
})).filter((e) => e.data.draft !== true);

const by = (arr, f) => arr.reduce((o, x) => { for (const k of [].concat(f(x))) (o[k] ||= []).push(x); return o; }, {});
const tags = by(entries, (e) => e.data.tags || []);
console.log('PUBLISHED', entries.length, Object.entries(by(entries, (e) => e.collection)).map(([k, v]) => `${k}:${v.length}`).join(' '));
console.log('\nTAGS (count, collections)');
for (const [t, l] of Object.entries(tags).sort((a, b) => b[1].length - a[1].length)) console.log(String(l.length).padStart(3), t, '|', [...new Set(l.map((e) => e.collection[0]))].join(''));
console.log('\nTIL: body starts with "Today I learned"', entries.filter((e) => /^\s*Today I learned/i.test(e.body)).map((e) => e.collection[0]).join(''));
console.log('til tag:', (tags.til || []).length);
console.log('\nVIA labels');
for (const [l, v] of Object.entries(by(entries.filter((e) => e.data.via), (e) => e.data.via.label))) console.log(v.length, l, '→', v.map((e) => new URL(e.data.via.url).hostname).join(', '));
console.log('\nLINK sources (hostnames)');
const hosts = by(entries.filter((e) => e.data.link), (e) => new URL(e.data.link).hostname.replace(/^www\./, ''));
console.log(Object.entries(hosts).sort((a, b) => b[1].length - a[1].length).map(([h, l]) => `${h}:${l.length}`).join('  '));
// Capitalised two-word names in prose, as a candidate list only.
const names = {};
for (const e of entries) {
	const text = e.body.replace(/```[\s\S]*?```/g, '').replace(/\]\([^)]*\)/g, ']');
	for (const m of text.matchAll(/\b([A-Z][a-zà-ž]+(?:[ -](?:[A-Z][a-zà-ž]+|de|van|von)){1,2})\b/g)) (names[m[1]] ||= new Set()).add(e.rel);
}
console.log('\nCANDIDATE NAMES in prose (≥2 entries)');
console.log(Object.entries(names).filter(([, s]) => s.size >= 2).sort((a, b) => b[1].size - a[1].size).map(([n, s]) => `${n}:${s.size}`).join('  '));
