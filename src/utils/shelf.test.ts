import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorsOf, booksBy } from './shelf.ts';

test('authorsOf: splits co-authors and drops notes in brackets', () => {
	assert.deepEqual(authorsOf('Steven Levitsky, Daniel Ziblatt'), [
		'steven levitsky',
		'daniel ziblatt',
	]);
	assert.deepEqual(authorsOf('Premchand (Tr. Asaduddin)'), ['premchand']);
	assert.deepEqual(authorsOf('A & B and C'), ['a', 'b', 'c']);
});

test('booksBy: full name, case-insensitive, A to Z', () => {
	const books = [
		{ title: 'Zebra', author: 'Ada Lovelace', status: 'read' as const },
		{ title: 'Apple', author: 'ada  lovelace, Bob', status: 'unread' as const },
		{ title: 'Other', author: 'Ada', status: 'read' as const },
	];
	assert.deepEqual(
		booksBy('Ada Lovelace', books).map((b) => b.title),
		['Apple', 'Zebra'],
	);
});
