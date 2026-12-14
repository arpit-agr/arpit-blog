import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveBacklinks } from './backlinks.ts';

const target = { url: '/notes/2026/02/rollback-css/', body: '' };

test('finds every spelling of a link to an entry', () => {
	const relative = { url: '/notes/a/', body: 'See [this](/notes/2026/02/rollback-css/).' };
	const absolute = {
		url: '/notes/b/',
		body: 'See [this](https://www.arpit.blog/notes/2026/02/rollback-css#part).',
	};
	const html = { url: '/notes/c/', body: '<a href="/notes/2026/02/rollback-css/?x=1">this</a>' };
	const links = deriveBacklinks([relative, absolute, html, target]);
	assert.deepEqual(links.get(target.url), [relative, absolute, html]);
});

test('an entry never lists itself, and lists each linker once', () => {
	const self = { url: '/notes/self/', body: '[me](/notes/self/)' };
	const twice = {
		url: '/notes/twice/',
		body: '[one](/notes/2026/02/rollback-css/) and [two](/notes/2026/02/rollback-css/)',
	};
	const links = deriveBacklinks([self, twice, target]);
	assert.equal(links.get(self.url), undefined);
	assert.deepEqual(links.get(target.url), [twice]);
});

test('ignores other sites and pages that are not entries', () => {
	const entry = {
		url: '/notes/a/',
		body: '[x](https://example.com/notes/2026/02/rollback-css/) [y](/about/) [z](/notes/missing/)',
	};
	assert.equal(deriveBacklinks([entry, target]).size, 0);
});
