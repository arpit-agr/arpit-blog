import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchPages, type SearchPage } from './searchPages.ts';

const page = (name: string, count: number): SearchPage => ({
	name,
	url: `/${name}/`,
	count,
});

const topics = [
	page('css', 34),
	page('custom-properties', 2),
	page('web-performance', 5),
	page('web-platform', 6),
	page('selectors', 4),
];
const people = [
	page('Jeremy Keith', 12),
	page('Jeremy Wagner', 3),
	page('Manuel Matuzović', 4),
];

const names = (pages: SearchPage[]) => pages.map((p) => p.name);

test('a query matches the start of a word in the name', () => {
	assert.deepEqual(names(matchPages(topics, 'css')), ['css']);
	assert.deepEqual(names(matchPages(topics, 'perf')), ['web-performance']);
	assert.deepEqual(names(matchPages(topics, 'ss')), []);
});

test('every word of the query has to match', () => {
	assert.deepEqual(names(matchPages(people, 'jeremy keith')), ['Jeremy Keith']);
	assert.deepEqual(names(matchPages(people, 'jer')), [
		'Jeremy Keith',
		'Jeremy Wagner',
	]);
	assert.deepEqual(names(matchPages(topics, 'css grid')), []);
});

test('hyphens, case and accents are ignored', () => {
	assert.deepEqual(names(matchPages(topics, 'Web Perf')), ['web-performance']);
	assert.deepEqual(names(matchPages(topics, 'custom-prop')), [
		'custom-properties',
	]);
	assert.deepEqual(names(matchPages(people, 'matuzovic')), [
		'Manuel Matuzović',
	]);
});

test('an exact name comes first, then the most entries', () => {
	const pages = [page('web', 1), ...topics];
	assert.deepEqual(names(matchPages(pages, 'web')), [
		'web',
		'web-platform',
		'web-performance',
	]);
});

test('an empty query or one of only punctuation matches nothing', () => {
	assert.deepEqual(matchPages(topics, ''), []);
	assert.deepEqual(matchPages(topics, ' - '), []);
});

test('results stop at the limit', () => {
	assert.equal(matchPages(topics, 'c', 1).length, 1);
});
