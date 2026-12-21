import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withSyndication } from './syndicationLinks.ts';

const entry = `---
pubDate: '2026-12-15T09:00:00+05:30'
tags:
  - 'css'
---

The body, with --- in it.
`;

test('withSyndication: adds the block at the end of the front matter', () => {
	assert.equal(
		withSyndication(entry, { mastodon: 'https://m.example/1', bluesky: 'https://b.example/1' }),
		`---
pubDate: '2026-12-15T09:00:00+05:30'
tags:
  - 'css'
syndication:
  mastodon: 'https://m.example/1'
  bluesky: 'https://b.example/1'
---

The body, with --- in it.
`,
	);
});

test('withSyndication: replaces the block and keeps what follows it', () => {
	const kept = `---
syndication:
  mastodon: 'https://m.example/1'
tags:
  - 'css'
---
Body`;
	assert.equal(
		withSyndication(kept, { mastodon: 'https://m.example/1', bluesky: 'https://b.example/2' }),
		`---
syndication:
  mastodon: 'https://m.example/1'
  bluesky: 'https://b.example/2'
tags:
  - 'css'
---
Body`,
	);
});

test('withSyndication: no links leaves the file alone; quotes are escaped', () => {
	assert.equal(withSyndication(entry, {}), entry);
	assert.match(withSyndication(entry, { bluesky: "https://b.example/it's" }), /'https:\/\/b\.example\/it''s'/);
});

test('withSyndication: refuses a file without front matter', () => {
	assert.throws(() => withSyndication('Just a body', { bluesky: 'https://b.example/1' }));
});
