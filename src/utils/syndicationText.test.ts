import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blueskyText, fit, linkCredit, mastodonText, type Item } from './syndicationText.ts';

const note = (text: string, links: Item['links'] = []): Item => ({
	url: 'https://arpit.blog/notes/a/',
	source: 'src/data/notes/a.md',
	collection: 'notes',
	pubDate: '2026-12-15T00:00:00.000Z',
	text,
	links,
});

/** Each facet as [the text it covers, its URL]. */
function covered({ text, facets }: ReturnType<typeof blueskyText>) {
	const bytes = new TextEncoder().encode(text);
	const decode = (start: number, end: number) =>
		new TextDecoder().decode(bytes.slice(start, end));
	return facets.map((f) => [
		decode(f.index.byteStart, f.index.byteEnd),
		f.features[0].uri,
	]);
}

test('fit: leaves short text alone, cuts long text at a word', () => {
	assert.equal(fit('short', 10), 'short');
	assert.equal(fit('one two three four', 12), 'one two…');
});

test('blueskyText: links in the note become facets, then the entry link', () => {
	const post = blueskyText(note('Read the spec, then mine.', [
		{ start: 9, end: 13, url: 'https://html.spec.whatwg.org/' },
		{ start: 20, end: 24, url: 'https://arpit.blog/notes/b/' },
	]));
	assert.equal(post.text, 'Read the spec, then mine.\n\narpit.blog/notes/a');
	assert.deepEqual(covered(post), [
		['spec', 'https://html.spec.whatwg.org/'],
		['mine', 'https://arpit.blog/notes/b/'],
		['arpit.blog/notes/a', 'https://arpit.blog/notes/a/'],
	]);
});

test('blueskyText: byte offsets hold after emoji and accents', () => {
	const text = '🎉 Café “quotes” and a link.';
	const start = text.indexOf('link');
	const post = blueskyText(note(text, [{ start, end: start + 4, url: 'https://x.test/' }]));
	assert.deepEqual(covered(post)[0], ['link', 'https://x.test/']);
});

test('blueskyText: drops links cut off by the 300-grapheme limit', () => {
	const filler = 'word '.repeat(70);
	const text = `A [first] link. ${filler}and a last link.`;
	const last = text.lastIndexOf('last');
	const post = blueskyText(note(text, [
		{ start: 3, end: 8, url: 'https://x.test/first' },
		{ start: last, end: last + 4, url: 'https://x.test/last' },
	]));
	assert.ok(post.text.includes('…'));
	assert.deepEqual(
		covered(post).map(([, url]) => url),
		['https://x.test/first', 'https://arpit.blog/notes/a/'],
	);
});

test('mastodonText: plain text and the entry URL', () => {
	assert.equal(
		mastodonText(note('Read the spec.', [{ start: 9, end: 13, url: 'https://x.test/' }])),
		'Read the spec.\n\nhttps://arpit.blog/notes/a/',
	);
});

test('linkCredit: names who made the piece and its site', () => {
	const url = 'https://www.simonwillison.net/2024/Dec/22/link-blog/';
	assert.equal(linkCredit(url, ['Simon Willison']), 'by Simon Willison (simonwillison.net)');
	assert.equal(linkCredit(url, ['Ada', 'Bob', 'Cleo']), 'by Ada, Bob and Cleo (simonwillison.net)');
	assert.equal(linkCredit(url), '(simonwillison.net)');
});
