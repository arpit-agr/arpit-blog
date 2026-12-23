import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crowdSVG, headingMarkURI, mastheadPair } from './mascot.ts';

const places = (svg: string) => svg.match(/<g transform="translate[^"]+"/g);

test('crowd: the same flowers stand in the same places in every mood', () => {
	const awake = places(crowdSVG('blinking'));
	assert.deepEqual(places(crowdSVG('still')), awake);
	assert.deepEqual(places(crowdSVG('asleep')), awake);
});

test('crowd: only the blinking one moves, and for under five seconds', () => {
	const delays = [
		...crowdSVG('blinking').matchAll(/animation-delay:([\d.]+)s/g),
	].map((match) => Number(match[1]));
	assert.ok(delays.length > 0);
	assert.ok(Math.max(...delays) + 0.25 < 5);
	assert.doesNotMatch(crowdSVG('still'), /animation/);
	assert.doesNotMatch(crowdSVG('asleep'), /animation/);
});

test('masthead: a prop only shows in its own pose', () => {
	const props = (svg: string) => svg.split('class="by-day"').length;
	assert.equal(props(mastheadPair('waving')), props(mastheadPair('standing')));
	assert.ok(props(mastheadPair('reading')) > props(mastheadPair('standing')));
	assert.ok(props(mastheadPair('searching')) > props(mastheadPair('standing')));
});

test('heading marks: ruled-heading.css has the mascot as drawn here', () => {
	const css = readFileSync(
		new URL('../css/blocks/ruled-heading.css', import.meta.url),
		'utf8',
	);
	assert.ok(css.includes(`url('${headingMarkURI('happy')}')`));
	assert.ok(css.includes(`url('${headingMarkURI('asleep')}')`));
});
