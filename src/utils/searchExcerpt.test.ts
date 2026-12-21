import { test } from 'node:test';
import assert from 'node:assert/strict';
import { proseLength, proseStart, searchExcerpt } from './searchExcerpt.ts';

const at = (...locations: number[]) =>
	locations.map((location) => ({ location, weight: 1 }));

test('proseLength drops the trailing topics', () => {
	const words = 'I use grid a lot. css, grid, layout.'.split(' ');
	assert.equal(proseLength(words, ['css', 'grid', 'layout']), 5);
	assert.equal(proseLength(words, ['layout', 'css', 'grid']), 5);
});

test('proseLength keeps the words when they are not the topics', () => {
	const words = 'I use grid a lot.'.split(' ');
	assert.equal(proseLength(words, ['css', 'layout']), 5);
	assert.equal(proseLength(words, []), 5);
	assert.equal(proseLength(words), 5);
});

test('a match in the topics is not marked or shown', () => {
	const excerpt = searchExcerpt({
		content: 'I use grid a lot. css, grid, layout.',
		locations: at(2, 6),
		tags: ['css', 'grid', 'layout'],
	});
	assert.equal(excerpt, 'I use <mark>grid</mark> a lot.');
});

test('a post matched only by a topic shows its opening words', () => {
	const excerpt = searchExcerpt(
		{
			content: 'one two three four five six. cascade.',
			locations: at(6),
			tags: ['cascade'],
		},
		3,
	);
	assert.equal(excerpt, 'one two three…');
});

test('the window goes where the matches are, with ellipses', () => {
	const words = Array.from({ length: 20 }, (_, i) => `w${i}`);
	const excerpt = searchExcerpt(
		{ content: words.join(' '), locations: at(2, 10, 11, 12) },
		6,
	);
	// A third of the window (2 words) before the first of the cluster.
	assert.equal(
		excerpt,
		'…w8 w9 <mark>w10</mark> <mark>w11</mark> <mark>w12</mark> w13…',
	);
});

test('the window stops at the end of the prose', () => {
	const excerpt = searchExcerpt(
		{
			content: 'a b c d e f. css.',
			locations: at(5),
			tags: ['css'],
		},
		4,
	);
	assert.equal(excerpt, '…c d e <mark>f.</mark>');
});

test('text is escaped, matches included', () => {
	const excerpt = searchExcerpt({
		content: 'Use <dialog> & "close"',
		locations: at(1),
	});
	assert.equal(
		excerpt,
		'Use <mark>&lt;dialog&gt;</mark> &amp; &quot;close&quot;',
	);
});

test('proseStart skips a title the text starts with', () => {
	const words = 'Transparent borders. In forced colors mode…'.split(' ');
	assert.equal(proseStart(words, 'Transparent borders'), 2);
	assert.equal(proseStart(words, 'Opaque borders'), 0);
	assert.equal(proseStart(words), 0);
});

test('a match in the title is not marked or shown', () => {
	const excerpt = searchExcerpt({
		content: 'Transparent borders Use transparent borders, not none.',
		locations: at(0, 1, 3, 4),
		title: 'Transparent borders',
	});
	assert.equal(
		excerpt,
		'Use <mark>transparent</mark> <mark>borders,</mark> not none.',
	);
});

test('a link with only its title shows the title', () => {
	const excerpt = searchExcerpt({
		content: 'Embrace the Platform css.',
		locations: at(0),
		tags: ['css'],
		title: 'Embrace the Platform',
	});
	assert.equal(excerpt, '<mark>Embrace</mark> the Platform');
});
