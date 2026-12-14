import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listParts } from './list.ts';

/** listParts flattened back to a string, items in brackets. */
const render = (items: string[]) =>
	listParts(items)
		.map((part) => ('literal' in part ? part.literal : `[${part.item}]`))
		.join('');

test('listParts: British English, no comma before "and"', () => {
	assert.equal(render([]), '');
	assert.equal(render(['a']), '[a]');
	assert.equal(render(['a', 'b']), '[a] and [b]');
	assert.equal(render(['a', 'b', 'c']), '[a], [b] and [c]');
});

test('listParts: keeps empty items and their words', () => {
	assert.equal(render(['', '']), '[] and []');
});
