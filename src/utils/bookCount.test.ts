import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookCount } from './bookCount.ts';

test('a number of books reads as part of a sentence', () => {
	assert.equal(bookCount(1), 'a book');
	assert.equal(bookCount(3), 'three books');
	assert.equal(bookCount(9), 'nine books');
	assert.equal(bookCount(10), '10 books');
});
