import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	colourIn,
	covers,
	newHeap,
	Pile,
	refit,
	type Surroundings,
} from './pile.ts';

/** Repeatable random numbers. */
function seeded(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const box = (left: number, right: number, bottom: number) => ({
	left,
	right,
	top: bottom - 20,
	bottom,
});

// A short note's page in a few windows: the footer's links on the left, and
// the sidebar's last ones not far above the footer.
const pages: Record<string, Surroundings> = {
	phone: {
		width: 390,
		room: 128,
		footer: 65,
		keepClear: [box(28, 325, -154), box(28, 282, -227)],
	},
	tablet: {
		width: 900,
		room: 170,
		footer: 65,
		keepClear: [box(29, 337, -194), box(29, 517, -264)],
	},
	small: {
		width: 1024,
		room: 182,
		footer: 65,
		keepClear: [box(29, 340, -206), box(722, 986, -277)],
	},
	laptop: {
		width: 1280,
		room: 208,
		footer: 66,
		keepClear: [box(94, 407, -231), box(914, 1179, -304)],
	},
	wide: {
		width: 2560,
		room: 224,
		footer: 66,
		keepClear: [box(734, 1047, -247), box(1554, 1819, -320)],
	},
};

const heaps = Object.values(pages).flatMap((page) =>
	Array.from({ length: 12 }, (_, seed) => {
		const { falling, lying } = newHeap(page, 1000, seeded(seed));
		return { page, falling, lying };
	}),
);

test('pile: what falls ends up where it was going to', () => {
	for (const { page, falling, lying } of heaps) {
		const pile = new Pile(page.width);
		pile.balls = falling;
		// Movement that goes on for longer needs a way to pause it (WCAG 2.2.2).
		const seconds = pile.settle(10);
		assert.ok(seconds < 5, `took ${seconds}s`);
		assert.deepEqual(pile.balls, lying);
	}
});

test('pile: it stays between the walls and on the floor', () => {
	for (const { page, lying } of heaps)
		for (const { x, y, r } of lying) {
			assert.ok(x - r > -0.01 && x + r < page.width + 0.01);
			assert.ok(y + r < 0.01);
		}
});

test("pile: it stays clear of the footer's and the sidebar's links", () => {
	for (const { page, lying } of heaps)
		for (const ball of lying) assert.ok(!covers(ball, page.keepClear));
});

test('pile: it climbs past the footer if there is nothing in the corner', () => {
	const [links] = pages.laptop.keepClear;
	const { lying } = newHeap(
		{ ...pages.laptop, keepClear: [links] },
		1000,
		seeded(1),
	);
	const top = Math.max(...lying.map(({ y, r }) => r - y));
	assert.ok(top > pages.laptop.room + pages.laptop.footer);
});

test('pile: hardly any face ends up on its side', () => {
	const faces = heaps.flatMap(({ lying }) => lying);
	const toppled = faces.filter(({ angle }) => Math.cos(angle) < 0.5);
	assert.ok(toppled.length / faces.length < 0.04);
});

test('pile: neighbours are hardly ever the same colour', () => {
	const colours = ['a', 'b', 'c', 'd', 'e', 'f'];
	let touching = 0;
	let same = 0;
	heaps.forEach(({ lying }, seed) => {
		const chosen = colourIn(lying, colours, seeded(seed));
		lying.forEach((a, i) =>
			lying.slice(0, i).forEach((b, j) => {
				if (Math.hypot(a.x - b.x, a.y - b.y) > (a.r + b.r) * 1.05) return;
				touching++;
				if (chosen[i] === chosen[j]) same++;
			}),
		);
	});
	assert.ok(same / touching < 0.01, `${same} of ${touching}`);
});

test('pile: in another width the flowers stay, but for a few', () => {
	const { lying } = newHeap(pages.laptop, 1000, seeded(3));
	const pile = new Pile(pages.laptop.width);
	pile.balls = [...lying];

	assert.equal(refit(pile, pages.small, 1000, seeded(4)).length, 0);
	assert.ok(pile.balls.every((ball) => lying.includes(ball)));
	assert.ok(pile.balls.length > lying.length / 2);
	pile.wake();
	assert.ok(pile.settle(10) < 5);
	const kept = [...pile.balls];

	assert.ok(refit(pile, pages.laptop, 1000, seeded(5)).length > 0);
	assert.ok(kept.every((ball) => pile.balls.includes(ball)));
});

test("pile: what's held follows the pointer, and falls once it's let go", () => {
	const { lying } = newHeap(pages.laptop, 500, seeded(2));
	const pile = new Pile(pages.laptop.width);
	pile.balls = lying;
	const [ball] = lying;
	ball.heldAt = { x: 400, y: -600 };
	pile.wake();
	for (let i = 0; i < 120; i++) pile.advance(1 / 60);
	assert.ok(Math.hypot(ball.x - 400, ball.y + 600) < 1);
	ball.heldAt = undefined;
	pile.wake();
	assert.ok(pile.settle(5) < 5);
	assert.ok(ball.y > -400);
});
