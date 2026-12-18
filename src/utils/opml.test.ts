import { test } from 'node:test';
import assert from 'node:assert/strict';
import { byTitle, opml } from './opml.ts';

const doc = opml({
	title: 'Blogroll',
	ownerName: 'Arpit Agrawal',
	ownerId: 'https://arpit.blog/',
	feeds: [
		{
			title: 'Stuff & Nonsense',
			site: 'https://stuffandnonsense.co.uk/blog',
			feed: 'https://example.com/feed?a=1&b="2"',
		},
	],
});

test('opml: an OPML 2.0 document with a head', () => {
	assert.match(
		doc,
		/^<\?xml version="1.0" encoding="UTF-8"\?>\n<opml version="2.0">/,
	);
	assert.match(doc, /<title>Blogroll<\/title>/);
	assert.match(doc, /<ownerName>Arpit Agrawal<\/ownerName>/);
	assert.match(doc, /<ownerId>https:\/\/arpit.blog\/<\/ownerId>/);
	assert.match(doc, /<\/opml>\n$/);
});

test('opml: one rss outline per feed, with names and URLs escaped', () => {
	const outlines = doc.match(/<outline [^>]*\/>/g) ?? [];
	assert.equal(outlines.length, 1);
	assert.equal(
		outlines[0],
		'<outline type="rss" text="Stuff &amp; Nonsense" title="Stuff &amp; Nonsense" xmlUrl="https://example.com/feed?a=1&amp;b=&quot;2&quot;" htmlUrl="https://stuffandnonsense.co.uk/blog"/>',
	);
});

test('byTitle: A to Z, ignoring case and accents', () => {
	const titles = byTitle([
		{ title: 'tempertemper' },
		{ title: 'Šime Vidas' },
		{ title: 'anhvn' },
		{ title: 'Simon Willison' },
		{ title: 'Adam Argyle' },
	]).map((feed) => feed.title);
	assert.deepEqual(titles, [
		'Adam Argyle',
		'anhvn',
		'Šime Vidas',
		'Simon Willison',
		'tempertemper',
	]);
});
