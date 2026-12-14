import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakdown, deriveSources, host, personSlug, type SourceEntry } from './sources.ts';

function entry(date: string, credits: Partial<SourceEntry> = {}): SourceEntry {
	return { date: new Date(date), byline: [], mentions: [], via: [], ...credits };
}

test('personSlug: lowercase ASCII, accents and apostrophes dropped', () => {
	assert.equal(personSlug('Jim O’Donnell'), 'jim-odonnell');
	assert.equal(personSlug('Zoë Smith'), 'zoe-smith');
});

test('host: without www, empty for a broken URL', () => {
	assert.equal(host('https://www.example.com/a'), 'example.com');
	assert.equal(host('nope'), '');
});

test('an entry counts once, under its closest relationship', () => {
	const both = entry('2026-01-01', { byline: ['Ada'], mentions: ['Ada'], via: ['Ada'] });
	const ada = deriveSources([both]).personBySlug.get('ada')!;
	assert.equal(ada.total, 1);
	assert.equal(ada.entries[0].relationship, 'linked');
	assert.deepEqual(ada.entries[0].relationships, ['linked', 'via', 'mentioned']);
	assert.deepEqual(ada.counts, { linked: 1, via: 0, mentioned: 0 });
});

test('a page at two or more entries; entries newest first', () => {
	const older = entry('2026-01-01', { via: ['Ada'] });
	const newer = entry('2026-02-01', { mentions: ['Ada'] });
	const { people, personBySlug } = deriveSources([
		older,
		newer,
		entry('2026-03-01', { byline: ['Bob'] }),
	]);
	const ada = personBySlug.get('ada')!;
	assert.equal(ada.url, '/sources/ada/');
	assert.deepEqual(
		ada.entries.map((e) => e.entry),
		[newer, older],
	);
	assert.equal(personBySlug.get('bob')!.url, null);
	// Most entries first.
	assert.deepEqual(
		people.map((p) => p.name),
		['Ada', 'Bob'],
	);
});

test('ties are sorted by name', () => {
	const { people } = deriveSources([entry('2026-01-01', { byline: ['Cleo', 'Ada'] })]);
	assert.deepEqual(
		people.map((p) => p.name),
		['Ada', 'Cleo'],
	);
});

test('breakdown: closest first, empty relationships left out', () => {
	assert.equal(breakdown({ linked: 8, via: 0, mentioned: 3 }), 'linked 8 · mentioned 3');
});
