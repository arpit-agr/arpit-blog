import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupMentions, nameFromUrl, normalize, webUrl } from './webmentions.ts';

type Entry = Parameters<typeof groupMentions>[0][number];

let id = 0;
/** A webmention as webmention.io's API returns it, with sensible defaults. */
function mention(overrides: Partial<Entry> = {}): Entry {
	id++;
	return {
		'wm-id': id,
		'wm-source': `https://brid.gy/like/${id}`,
		'wm-target': 'https://arpit.blog/notes/2026/03/cascade/',
		'wm-property': 'like-of',
		'wm-received': '2026-03-01T10:00:00Z',
		url: `https://bsky.app/profile/arpit.codes/post/abc#liked_by_${id}`,
		author: { name: `Person ${id}`, url: `https://example.com/${id}` },
		...overrides,
	};
}

const TARGET = 'https://arpit.blog/notes/2026/03/cascade/';

test('normalize: one form per page', () => {
	assert.equal(normalize('http://arpit.blog/notes/x?ref=1#top'), 'https://arpit.blog/notes/x/');
	assert.equal(normalize('https://arpit.blog/notes/x/'), 'https://arpit.blog/notes/x/');
});

test('nameFromUrl: a Bluesky profile gives the handle', () => {
	assert.equal(
		nameFromUrl('https://bsky.app/profile/jarretoshea.bsky.social'),
		'jarretoshea.bsky.social',
	);
	assert.equal(nameFromUrl('https://bsky.app/profile/sysout.dev'), 'sysout.dev');
});

test('nameFromUrl: a Mastodon-style profile gives @user@host', () => {
	assert.equal(nameFromUrl('https://mastodon.social/@jane'), '@jane@mastodon.social');
});

test('nameFromUrl: any other site gives its host', () => {
	assert.equal(nameFromUrl('https://example.com/'), 'example.com');
	assert.equal(nameFromUrl('https://example.com/about'), 'example.com');
	assert.equal(nameFromUrl('https://bsky.app/'), 'bsky.app');
});

test('nameFromUrl: undefined for a missing or broken URL', () => {
	assert.equal(nameFromUrl(undefined), undefined);
	assert.equal(nameFromUrl('not a url'), undefined);
	assert.equal(nameFromUrl('https://example.com/%E0%A4%A'), undefined);
});

test('groupMentions: sorts likes, reposts and bookmarks by target', () => {
	const groups = groupMentions([
		mention({ 'wm-property': 'like-of' }),
		mention({ 'wm-property': 'repost-of' }),
		mention({ 'wm-property': 'bookmark-of' }),
		mention({ 'wm-target': 'https://arpit.blog/notes/other' }),
	]);
	const cascade = groups.get(TARGET)!;
	assert.equal(cascade.likes.length, 1);
	assert.equal(cascade.reposts.length, 1);
	assert.equal(cascade.bookmarks.length, 1);
	assert.equal(groups.get('https://arpit.blog/notes/other/')!.likes.length, 1);
});

test('groupMentions: a blank name falls back to the profile handle', () => {
	const groups = groupMentions([
		mention({ author: { name: '', url: 'https://bsky.app/profile/jarretoshea.bsky.social' } }),
		mention({ author: { name: '   ', url: 'https://mastodon.social/@jane' } }),
		mention({ author: { name: '', url: 'not a url' } }),
		mention({ author: undefined }),
	]);
	assert.deepEqual(
		groups.get(TARGET)!.likes.map((p) => p.name),
		['jarretoshea.bsky.social', '@jane@mastodon.social', 'Someone', 'Someone'],
	);
});

test('groupMentions: keeps only https avatars', () => {
	const groups = groupMentions([
		mention({ author: { name: 'A', photo: 'https://avatars.webmention.io/a.jpg' } }),
		mention({ author: { name: 'B', photo: 'http://example.com/b.jpg' } }),
		mention({ author: { name: 'C', photo: '' } }),
	]);
	assert.deepEqual(
		groups.get(TARGET)!.likes.map((p) => p.photo),
		['https://avatars.webmention.io/a.jpg', undefined, undefined],
	);
});

test('groupMentions: drops private mentions and Bridgy re-sends', () => {
	const resent = { url: 'https://bsky.app/profile/x/post/1#liked_by_x' };
	const groups = groupMentions([
		mention(resent),
		mention(resent),
		mention({ 'wm-private': true }),
	]);
	assert.equal(groups.get(TARGET)!.likes.length, 1);
});

test('groupMentions: skips a target that does not parse', () => {
	const groups = groupMentions([mention({ 'wm-target': 'not a url' }), mention()]);
	assert.equal(groups.size, 1);
});

test('groupMentions: replies and mentions, oldest first', () => {
	const groups = groupMentions([
		mention({
			'wm-property': 'in-reply-to',
			published: '2026-03-03T00:00:00Z',
			content: { text: 'Second' },
		}),
		mention({
			'wm-property': 'mention-of',
			published: null,
			'wm-received': '2026-03-02T00:00:00Z',
			name: 'An article title',
			content: { text: 'The whole article' },
		}),
	]);
	const replies = groups.get(TARGET)!.replies;
	assert.deepEqual(
		replies.map((r) => [r.kind, r.text]),
		[
			['mention', 'An article title'],
			['reply', 'Second'],
		],
	);
	// No `published`: falls back to when webmention.io received it.
	assert.equal(replies[0].published.toISOString(), '2026-03-02T00:00:00.000Z');
});

test('groupMentions: long reply text is cut at a word with an ellipsis', () => {
	const groups = groupMentions([
		mention({ 'wm-property': 'in-reply-to', content: { text: 'word '.repeat(200) } }),
	]);
	const text = groups.get(TARGET)!.replies[0].text;
	assert.ok(text.length <= 601, `${text.length} characters`);
	assert.ok(text.endsWith('word…'));
});

test('webUrl: keeps http(s) URLs only', () => {
	assert.equal(webUrl('https://example.com/a'), 'https://example.com/a');
	assert.equal(webUrl('http://example.com/a'), 'http://example.com/a');
	assert.equal(webUrl('javascript:alert(1)'), undefined);
	assert.equal(webUrl(' JavaScript:alert(1)'), undefined);
	assert.equal(webUrl('data:text/html,<script>alert(1)</script>'), undefined);
	assert.equal(webUrl('not a url'), undefined);
	assert.equal(webUrl(undefined), undefined);
});

test('groupMentions: drops a non-http author URL', () => {
	const groups = groupMentions([
		mention({ author: { name: 'A', url: 'javascript:alert(1)' } }),
		mention({ author: { name: 'B', url: 'https://example.com/b' } }),
	]);
	assert.deepEqual(
		groups.get(TARGET)!.likes.map((p) => p.url),
		[undefined, 'https://example.com/b'],
	);
});

test('groupMentions: a non-http reply URL falls back to the source', () => {
	const groups = groupMentions([
		mention({
			'wm-property': 'in-reply-to',
			'wm-source': 'https://example.com/post',
			url: 'javascript:alert(1)',
		}),
	]);
	assert.equal(groups.get(TARGET)!.replies[0].url, 'https://example.com/post');
});

test('groupMentions: skips a mention with no http URL at all', () => {
	const groups = groupMentions([
		mention({ 'wm-source': 'javascript:alert(1)', url: 'javascript:alert(2)' }),
	]);
	assert.equal(groups.get(TARGET), undefined);
});
