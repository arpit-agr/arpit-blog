import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entryName, firstSentence, plainText } from './entryName.ts';

test('firstSentence: the first sentence of the first paragraph of prose', () => {
	const body = [
		"import Demo from './Demo.astro';",
		'```css\na { color: red }\n```',
		'> A quote first.',
		'![An image](/a.png)',
		'The **cascade** has [layers](https://example.com). And more.',
	].join('\n\n');
	assert.equal(firstSentence(body), 'The cascade has layers.');
});

test('firstSentence: keeps inline code, angle brackets included', () => {
	assert.equal(firstSentence('Use `<details>` here. Then more.'), 'Use <details> here.');
});

test('firstSentence: stops at a colon or question mark', () => {
	assert.equal(firstSentence('Here is the thing: it works.'), 'Here is the thing:');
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

test('entryName: notes use their first sentence, others their title', () => {
	assert.equal(
		entryName({ collection: 'notes', body: 'Hello there. More.', data: {} }),
		'Hello there.',
	);
	assert.equal(
		entryName({ collection: 'articles', body: 'Ignored.', data: { title: 'A title' } }),
		'A title',
	);
});
