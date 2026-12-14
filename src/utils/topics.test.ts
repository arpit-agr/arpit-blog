import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countTopics } from './topics.ts';

test('countTopics: counts per tag, A to Z', () => {
	const entries = [{ data: { tags: ['css', 'html'] } }, { data: { tags: ['css'] } }];
	assert.deepEqual(countTopics(entries), [
		{ tag: 'css', count: 2 },
		{ tag: 'html', count: 1 },
	]);
});
