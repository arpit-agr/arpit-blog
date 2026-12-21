import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	entryName,
	firstSentence,
	plainText,
	plainTextWithLinks,
} from './entryName.ts';

test('firstSentence: the first sentence of the first paragraph of prose (MDX)', () => {
	const body = [
		"import Demo from './Demo.astro';",
		'```css\na { color: red }\n```',
		'> A quote first.',
		'![An image](/a.png)',
		'The **cascade** has [layers](https://example.com). And more.',
	].join('\n\n');
	assert.equal(firstSentence(body, { mdx: true }), 'The cascade has layers.');
});

test('firstSentence: keeps inline code, angle brackets included', () => {
	assert.equal(
		firstSentence('Use `<details>` here. Then more.'),
		'Use <details> here.',
	);
});

test('firstSentence: stops at a colon or question mark', () => {
	assert.equal(
		firstSentence('Here is the thing: it works.'),
		'Here is the thing:',
	);
	assert.equal(firstSentence('Why not? Because.'), 'Why not?');
});

test('firstSentence: cuts a long sentence at a word, with an ellipsis', () => {
	const long = 'word '.repeat(40).trim() + '.';
	const name = firstSentence(long);
	assert.ok(name.length <= 90, `${name.length} characters`);
	assert.ok(name.endsWith('word…'));
});

test('plainText: quotes in quotation marks; code, images and HTML dropped', () => {
	const body = [
		'First *para*.',
		'```js\nconsole.log(1)\n```',
		'> Quoted\n> text.',
		'![img](/a.png)',
		'<aside>Hidden</aside>',
		'Last.',
	].join('\n\n');
	assert.equal(plainText(body), 'First para.\n\n“Quoted text.”\n\nLast.');
});

test('plainTextWithLinks: finds each link in the flattened text', () => {
	const body = [
		'See [*the* spec](https://html.spec.whatwg.org "Title") and [mine](/notes/a/).',
		'> Quoted <a href="https://example.com/q">bit</a>.',
	].join('\n\n');
	const { text, links } = plainTextWithLinks(body);
	assert.equal(text, 'See the spec and mine.\n\n“Quoted bit.”');
	assert.deepEqual(
		links.map((l) => [text.slice(l.start, l.end), l.url]),
		[
			['the spec', 'https://html.spec.whatwg.org'],
			['mine', '/notes/a/'],
			['bit', 'https://example.com/q'],
		],
	);
});

test('plainTextWithLinks: skips links in code, and links with no text', () => {
	const body = 'Write `[x](y)` or [![img](/a.png)](https://example.com) here.';
	const { text, links } = plainTextWithLinks(body);
	assert.equal(text, 'Write [x](y) or here.');
	assert.deepEqual(links, []);
});

test('plainText: escaped characters keep the character, not the backslash', () => {
	assert.equal(
		plainText('Why isn’t calc(.5\\*a) working?'),
		'Why isn’t calc(.5*a) working?',
	);
});

test('plainTextWithLinks: URLs with parentheses, in angle brackets, or autolinked', () => {
	const body = [
		'See [CSS](https://en.wikipedia.org/wiki/CSS_(disambiguation)) here.',
		'As per [the spec](<https://www.w3.org/TR/selectors-4/#:~:text=within%20:is().>):',
		'Read <https://example.com> now.',
	].join('\n\n');
	const { text, links } = plainTextWithLinks(body);
	assert.equal(
		text,
		'See CSS here.\n\nAs per the spec:\n\nRead https://example.com now.',
	);
	assert.deepEqual(
		links.map((l) => [text.slice(l.start, l.end), l.url]),
		[
			['CSS', 'https://en.wikipedia.org/wiki/CSS_(disambiguation)'],
			[
				'the spec',
				'https://www.w3.org/TR/selectors-4/#:~:text=within%20:is().',
			],
			['https://example.com', 'https://example.com'],
		],
	);
});

test('plainTextWithLinks: reference links resolve; footnotes are left out', () => {
	const body =
		'Uses [a ref][1] here.[^n]\n\n[1]: https://example.com/r\n\n[^n]: A footnote.';
	const { text, links } = plainTextWithLinks(body);
	assert.equal(text, 'Uses a ref here.');
	assert.deepEqual(
		links.map((l) => [text.slice(l.start, l.end), l.url]),
		[['a ref', 'https://example.com/r']],
	);
});

test('plainText: MDX components, expressions and imports are left out', () => {
	const body = [
		"import Demo from './Demo.astro';",
		'<Demo folder="x" />',
		'Text {1 + 1}and <abbr>CSS</abbr> here.',
	].join('\n\n');
	assert.equal(plainText(body, { mdx: true }), 'Text and CSS here.');
	assert.equal(firstSentence(body, { mdx: true }), 'Text and CSS here.');
});

test('plainText: a quote stays one quote; lists keep their bullets and numbers', () => {
	const body = [
		'> One.\n>\n> 1. Two\n> 2. [Three](https://example.com/3)',
		'- Four\n- Five',
		'| A |\n| - |\n| table |',
	].join('\n\n');
	const { text, links } = plainTextWithLinks(body);
	assert.equal(text, '“One.\n\n1. Two\n2. Three”\n\n- Four\n- Five');
	assert.deepEqual(
		links.map((l) => [text.slice(l.start, l.end), l.url]),
		[['Three', 'https://example.com/3']],
	);
});

test('entryName: notes use their first sentence, others their title', () => {
	assert.equal(
		entryName({ collection: 'notes', body: 'Hello there. More.', data: {} }),
		'Hello there.',
	);
	assert.equal(
		entryName({
			collection: 'articles',
			body: 'Ignored.',
			data: { title: 'A title' },
		}),
		'A title',
	);
});
