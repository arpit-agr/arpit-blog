import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
	crowdFlower,
	headingMarkURI,
	mastheadPair,
	type Pose,
	zeroFlower,
} from './mascot.ts';

test('crowd: each blinks once, within five seconds', () => {
	for (const random of [() => 0, () => 0.999]) {
		const delays = [
			...crowdFlower(40, '#ffb800', random).matchAll(
				/animation-delay:([\d.]+)s/g,
			),
		].map((match) => Number(match[1]));
		assert.equal(delays.length, 1);
		assert.ok(delays[0] + 0.25 < 5);
	}
});

test('masthead: up late on the homepage, among the books and on search, or else asleep', () => {
	const [day, night] = [0, 1].map(
		(half) => (pose: Pose) =>
			mastheadPair(pose).split('class="by-night"')[half],
	);
	assert.equal(day('waving'), day('standing'));
	assert.notEqual(day('searching'), day('standing'));
	assert.notEqual(day('reading'), day('standing'));
	assert.doesNotMatch(night('standing'), /awake/);
	assert.match(night('standing'), /snore/);
	for (const pose of ['waving', 'reading', 'searching'] as const) {
		assert.match(night(pose), /awake/);
		assert.doesNotMatch(night(pose), /snore/);
	}
	assert.match(night('waving'), /firefly/);
	assert.match(night('reading'), /reader/);
	assert.match(night('searching'), /magnifier/);
});

test('masthead: the fireflies glow three times, within five seconds', () => {
	const delays = [
		...mastheadPair('waving').matchAll(
			/class="firefly[^>]*animation-delay:([\d.]+)s/g,
		),
	].map((match) => Number(match[1]));
	assert.ok(delays.length > 0);
	// 1.4s each time, in mascot.css.
	assert.ok(Math.max(...delays) + 3 * 1.4 < 5);
});

test('heading marks: ruled-heading.css has the mascot as drawn here', () => {
	const css = readFileSync(
		new URL('../css/blocks/ruled-heading.css', import.meta.url),
		'utf8',
	);
	assert.ok(css.includes(`url('${headingMarkURI('happy')}')`));
	assert.ok(css.includes(`url('${headingMarkURI('asleep')}')`));
});

test('masthead: one umbrella between them, whatever the pose', () => {
	for (const pose of ['standing', 'waving', 'reading', 'searching'] as const) {
		for (const half of mastheadPair(pose).split('class="by-night"')) {
			assert.equal(half.match(/in-monsoon/g)?.length, 1);
		}
	}
});

test('the 404’s zero: every petal can fall, and the last one says “not here”', () => {
	const [, outline, flower] = zeroFlower().split('class="zero-petals"');
	const [petals, fallen] = flower.split('class="zero-fallen"');
	const count = fallen.match(/<ellipse/g)!.length;
	assert.equal(count % 2, 0);
	// The petals come first, and then the circle in the middle.
	for (const group of [outline, petals]) {
		assert.equal(group.split('<circle')[0].match(/<ellipse/g)?.length, count);
	}
});
