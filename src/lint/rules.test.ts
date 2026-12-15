/**
 * What each house-rule check catches, and what it deliberately lets through.
 * Each case breaks a rule on purpose (or doesn't, for the controls and the
 * known gaps), so a change to rules.ts that loosens or tightens a check
 * shows up here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	definedTokens,
	frontmatterOrderViolations,
	handWrittenLayouts,
	removedTokens,
} from './rules.ts';

// --- Composition primitives -------------------------------------------------

const caughtLayouts: [string, string][] = [
	['flex + gap (a .cluster by hand)', '.zz { display: flex; gap: 1rem; }'],
	[
		'flex + wrap + space-between (a .repel by hand)',
		'.zz { display: flex; flex-wrap: wrap; justify-content: space-between; }',
	],
	[
		'flex column + gap (a .stack by hand)',
		'.zz { display: flex; flex-direction: column; gap: 1rem; }',
	],
	[
		'flex + gap, with a nested rule in the same block',
		'.zz { display: flex; gap: 1rem; a { color: red; } }',
	],
	[
		'flex + gap inside a nested rule',
		'.zz { color: red; a { display: flex; gap: 1rem; } }',
	],
];

for (const [name, css] of caughtLayouts) {
	test(`handWrittenLayouts catches: ${name}`, () => {
		assert.equal(handWrittenLayouts(css).length, 1);
	});
}

// Known gaps: hand-written layout the check lets through on purpose, because
// blocks in this repo use each of these legitimately. If one starts failing,
// the check got stricter: make sure src/css/blocks still passes.
const knownGaps: [string, string][] = [
	[
		'flex + space-between, no gap or wrap (the source bar)',
		'.zz { display: flex; justify-content: space-between; align-items: center; }',
	],
	['grid + gap (subgrid lists)', '.zz { display: grid; gap: 1rem; }'],
	[
		'sibling margins (a .flow by hand)',
		'.zz > * + * { margin-block-start: 1rem; }',
	],
	[
		'inline-flex + gap (avatar beside a name)',
		'.zz { display: inline-flex; gap: 1rem; }',
	],
];

for (const [name, css] of knownGaps) {
	test(`handWrittenLayouts lets through (known gap): ${name}`, () => {
		assert.deepEqual(handWrittenLayouts(css), []);
	});
}

test('handWrittenLayouts ignores layout in comments', () => {
	assert.deepEqual(
		handWrittenLayouts('/* .zz { display: flex; gap: 1rem; } */'),
		[],
	);
});

// --- Theme tokens -----------------------------------------------------------

const theme = `:root {
	--leading-loose: 2;
	--leading-normal: 1.5;
	--code-font-weight: var(--font-weight-regular);
}`;
const baseline = ['--code-font-weight', '--leading-loose', '--leading-normal'];
const removed = (css: string, base: string[] = baseline) =>
	removedTokens(base, definedTokens(css));

test('tokens: control, nothing changed', () => {
	assert.deepEqual(removed(theme), []);
});

test('tokens catches: deleting an unused scale step', () => {
	assert.deepEqual(removed(theme.replace(/.*--leading-loose:.*\n/, '')), [
		'--leading-loose',
	]);
});

test('tokens catches: deleting an unused component knob', () => {
	assert.deepEqual(removed(theme.replace(/.*--code-font-weight:.*\n/, '')), [
		'--code-font-weight',
	]);
});

test('tokens catches: renaming a token', () => {
	assert.deepEqual(
		removed(theme.replace('--leading-loose:', '--leading-airy:')),
		['--leading-loose'],
	);
});

test('tokens catches: commenting a token out', () => {
	assert.deepEqual(
		removed(theme.replace('--leading-loose: 2;', '/* --leading-loose: 2; */')),
		['--leading-loose'],
	);
});

test('tokens lets through: deleting a token and its baseline entry together (a deliberate removal)', () => {
	assert.deepEqual(
		removed(
			theme.replace(/.*--leading-loose:.*\n/, ''),
			baseline.filter((t) => t !== '--leading-loose'),
		),
		[],
	);
});

// --- Astro frontmatter order --------------------------------------------------

test('frontmatter order: the full order passes', () => {
	const fm = [
		"import type { Entry } from '@appTypes/entries';",
		"import H2 from '@components/H2.astro';",
		'interface Props {',
		'\tentry: Entry;',
		'}',
		'const { entry } = Astro.props;',
		'const title = entry.data.title;',
	].join('\n');
	assert.deepEqual(frontmatterOrderViolations(fm), []);
});

test('frontmatter order: getStaticPaths and Astro.params sit before Astro.props', () => {
	const fm = [
		"import { loadAllEntries } from '@utils/loadAllEntries';",
		'export async function getStaticPaths() {',
		'\treturn [];',
		'}',
		'const { tag } = Astro.params;',
		'const { entries } = Astro.props;',
	].join('\n');
	assert.deepEqual(frontmatterOrderViolations(fm), []);
});

test('frontmatter order catches: a type import after a regular import', () => {
	const fm =
		"import H2 from '@components/H2.astro';\nimport type { Entry } from '@appTypes/entries';";
	assert.equal(frontmatterOrderViolations(fm).length, 1);
});

test('frontmatter order catches: code before an import', () => {
	const fm =
		"import type { Entry } from '@appTypes/entries';\nconst zz = 1;\nimport H2 from '@components/H2.astro';";
	assert.equal(frontmatterOrderViolations(fm).length, 1);
});
