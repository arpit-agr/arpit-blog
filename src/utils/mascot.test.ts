import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crowdSVG, headingMarkURI, mastheadPair, type Pose } from './mascot.ts';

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

test('masthead: it falls asleep without its props, but with its glasses on', () => {
	const [day, night] = [0, 1].map(
		(half) => (pose: Pose) =>
			mastheadPair(pose).split('class="by-night"')[half],
	);
	assert.equal(day('waving'), day('standing'));
	assert.notEqual(day('searching'), day('standing'));
	assert.notEqual(day('reading'), day('standing'));
	assert.equal(night('waving'), night('standing'));
	assert.equal(night('searching'), night('standing'));
	assert.match(night('reading'), /reader/);
	assert.doesNotMatch(night('standing'), /reader/);
});

test('heading marks: ruled-heading.css has the mascot as drawn here', () => {
	const css = readFileSync(
		new URL('../css/blocks/ruled-heading.css', import.meta.url),
		'utf8',
	);
	assert.ok(css.includes(`url('${headingMarkURI('happy')}')`));
	assert.ok(css.includes(`url('${headingMarkURI('asleep')}')`));
});
