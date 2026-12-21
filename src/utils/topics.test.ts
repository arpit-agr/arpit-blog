import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countTopics, listedTopics } from './topics.ts';

test('countTopics: counts per tag, A to Z', () => {
	const entries = [
		{ data: { tags: ['css', 'html'] } },
		{ data: { tags: ['css'] } },
	];
	assert.deepEqual(countTopics(entries), [
		{ tag: 'css', count: 2 },
		{ tag: 'html', count: 1 },
	]);
});

test('listedTopics: leaves out tags on one entry', () => {
	const entries = [
		{ data: { tags: ['css', 'html'] } },
		{ data: { tags: ['css'] } },
	];
	assert.deepEqual(listedTopics(entries), [{ tag: 'css', count: 2 }]);
});
