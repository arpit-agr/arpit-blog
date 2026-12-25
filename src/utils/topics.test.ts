import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countTopics, listedTopics, topicName, topSubjects } from './topics.ts';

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

test('topSubjects: the most used first, and only subjects', () => {
	const topics = [
		{ tag: 'accessibility', count: 14 },
		{ tag: 'ai', count: 15 },
		{ tag: 'css', count: 34 },
		{ tag: 'til', count: 19 },
	];
	assert.deepEqual(
		topSubjects(topics, ['css', 'accessibility', 'ai'], 2).map(
			({ tag }) => tag,
		),
		['css', 'ai'],
	);
});

test('topicName: a tag reads as part of a sentence', () => {
	assert.equal(topicName('css'), 'CSS');
	assert.equal(topicName('accessibility'), 'accessibility');
	assert.equal(topicName('software-engineering'), 'software engineering');
});
