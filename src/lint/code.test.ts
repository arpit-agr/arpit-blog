/**
 * House rules for the code, run on the repo: Astro frontmatter order, layout
 * through the composition primitives, and theme tokens that stay even when
 * unused. The rules themselves are in rules.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
	definedTokens,
	frontmatterOrderViolations,
	handWrittenLayouts,
	removedTokens,
} from './rules.ts';

const src = new URL('../', import.meta.url).pathname;

function walk(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
		d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)],
	);
}

const files = (dir: string, ext: string) =>
	walk(join(src, dir)).filter((f) => f.endsWith(ext));

test('astro: frontmatter goes type imports → imports → Props → Astro.props → other code', () => {
	const bad = files('.', '.astro').flatMap((file) => {
		const fm = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1];
		return fm
			? frontmatterOrderViolations(fm).map(
					(s) => `${relative(src, file)}: "${s}" is out of order`,
				)
			: [];
	});
	assert.deepEqual(bad, []);
});

test('css: blocks lay out with .cluster/.repel, not their own flex + gap', () => {
	// A block sets --cluster-gap, --repel-gap etc. on a composition class
	// (src/css/composition/) instead of writing the layout itself.
	const bad = files('css/blocks', '.css').flatMap((file) =>
		handWrittenLayouts(readFileSync(file, 'utf8')).map(
			(rule) => `${relative(src, file)}: ${rule}`,
		),
	);
	assert.deepEqual(
		bad,
		[],
		'Use .cluster or .repel and set their custom properties',
	);
});

test('css: theme tokens are kept even when nothing reads them yet', () => {
	// Removing a token is a decision, not a cleanup: take it out of
	// theme-tokens.json in the same change.
	const defined = new Set(
		files('css/theme', '.css').flatMap((file) => [
			...definedTokens(readFileSync(file, 'utf8')),
		]),
	);
	const baseline: string[] = JSON.parse(
		readFileSync(new URL('./theme-tokens.json', import.meta.url), 'utf8'),
	);
	assert.deepEqual(
		removedTokens(baseline, defined),
		[],
		'These tokens were removed from src/css/theme',
	);
});
