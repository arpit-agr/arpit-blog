import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWords, dropFiller, rewrite, words } from './searchFallback.ts';

// Words Pagefind finds in quotes, i.e. words (or their forms) in some entry.
const onSite = new Set(['learnings', 'design', 'css', 'accessibility']);
const inQuotes = async (word: string) => onSite.has(word);

test('words split like Pagefind, ignoring case and punctuation', () => {
	assert.deepEqual(words('CSS-Tricks.'), ['css', 'tricks']);
	assert.deepEqual(words('  Inclusive   design '), ['inclusive', 'design']);
});

test('a word the matches start with is found, typed in full or not', async () => {
	assert.deepEqual(await checkWords('acces', ['accessibility,'], inQuotes), [
		{ word: 'acces', status: 'found' },
	]);
	assert.deepEqual(await checkWords('CSS', ['CSS-Tricks.'], inQuotes), [
		{ word: 'css', status: 'found' },
	]);
});

test('another form of the word is found when it is found in quotes', async () => {
	assert.deepEqual(await checkWords('learnings', ['learned'], inQuotes), [
		{ word: 'learnings', status: 'found' },
	]);
});

test('a fallback to a short start is missing', async () => {
	assert.deepEqual(await checkWords('inclusive', ['in', 'In'], inQuotes), [
		{ word: 'inclusive', status: 'missing' },
	]);
	assert.deepEqual(await checkWords('cssxyz', ['CSS', 'css,'], inQuotes), [
		{ word: 'cssxyz', status: 'missing' },
	]);
});

test('a fallback close to a matched word is replaced by it', async () => {
	assert.deepEqual(
		await checkWords('javascrpt', ['JavaScript', 'javascript.'], inQuotes),
		[{ word: 'javascrpt', status: 'near', replacement: 'javascript' }],
	);
	// The longest shared start wins over the most matches.
	assert.deepEqual(
		await checkWords(
			'accessibilityx',
			['accessible', 'accessible', 'accessibility'],
			inQuotes,
		),
		[{ word: 'accessibilityx', status: 'near', replacement: 'accessibility' }],
	);
});

test('one-letter words are left alone', async () => {
	assert.deepEqual(await checkWords('a', [], inQuotes), [
		{ word: 'a', status: 'found' },
	]);
});

test('rewrite keeps the query when every word was found', () => {
	assert.equal(rewrite([{ word: 'css', status: 'found' }]), null);
});

test('rewrite drops missing words and swaps close ones', () => {
	assert.equal(
		rewrite([
			{ word: 'inclusive', status: 'missing' },
			{ word: 'design', status: 'found' },
			{ word: 'javascrpt', status: 'near', replacement: 'javascript' },
		]),
		'design javascript',
	);
	assert.equal(rewrite([{ word: 'inclusive', status: 'missing' }]), '');
});

test('rewrite finds nothing when only filler is left', () => {
	const missing = { word: 'inclusive', status: 'missing' } as const;
	const found = (word: string) => ({ word, status: 'found' }) as const;
	assert.equal(rewrite([found('the'), missing]), '');
	assert.equal(rewrite([found('what'), found('is'), missing]), '');
	// Short words with meaning are kept.
	assert.equal(rewrite([found('css'), missing]), 'css');
	assert.equal(
		rewrite([found('how'), found('to'), found('ai'), missing]),
		'how to ai',
	);
});

test('each word of a longer query is checked on its own', async () => {
	assert.deepEqual(
		await checkWords(
			'inclusive design',
			['in', 'design', 'designers'],
			inQuotes,
		),
		[
			{ word: 'inclusive', status: 'missing' },
			{ word: 'design', status: 'found' },
		],
	);
	// A word that matched only in a title has no match locations; quoted,
	// Pagefind still finds it.
	assert.deepEqual(await checkWords('css learnings', ['CSS'], inQuotes), [
		{ word: 'css', status: 'found' },
		{ word: 'learnings', status: 'found' },
	]);
});

test('dropFiller leaves the filler out of the query', () => {
	assert.equal(dropFiller('why is grid'), 'grid');
	assert.equal(dropFiller('Why is grid-row not working?'), 'grid-row working?');
	// A term with a real word in it stays whole.
	assert.equal(dropFiller('no-js in safari'), 'no-js safari');
	// Nothing but filler: the query stands.
	assert.equal(dropFiller('how to'), 'how to');
});
