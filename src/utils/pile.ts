/**
 * Just enough physics to drop the crowd's flowers in a heap at the end of the
 * page: circles that fall, bounce, roll and come to rest between two walls.
 * No DOM in here, so it can be tested. The floor is y = 0 and up is negative,
 * in pixels and seconds.
 */

export interface Ball {
	x: number;
	y: number;
	/** What it collides with. */
	r: number;
	vx: number;
	vy: number;
	/** Radians, and radians a second. */
	angle: number;
	spin: number;
	/** The angle it would rather be at, so that faces end up the right way up. */
	lean: number;
	/** Seconds until it's let go. */
	delay: number;
	/** Where the pointer has it, if it does. */
	heldAt?: { x: number; y: number };
}

interface Contact {
	a: Ball;
	/** The other ball, or nothing if it's the floor or a wall. */
	b?: Ball;
	/** From a to b. */
	nx: number;
	ny: number;
	overlap: number;
	/** The speed to part at. */
	bounce: number;
	push: number;
	rub: number;
}

/** How much of a flower's radius collides. The petals of neighbours overlap a
    little, which hides the gaps. */
export const SNUG = 0.88;

const STEP = 1 / 120;
const GRAVITY = 2400;
const BOUNCE = 0.3;
const FRICTION = 0.4;
/** How hard they turn the right way up, which grows by the second. At first
    they can tumble, but none should end up on its head. */
const RIGHTING = 120;
const RIGHTING_GROWTH = 3;
/** What's left of a flower's speed, each step it's touching something. */
const DRAG = 0.985;
const ROLL = 0.93;
/** As fast as a flower can be thrown, so none goes missing for long. */
const TOP_SPEED = 1700;
/** Slower than this counts as lying still. The longer they've been at it, the
    less still that has to be: one slow flower shouldn't keep it all going. In
    the air none can pass for still, as they gain speed too fast. */
const STILL = 25;

const clamp = (value: number, low: number, high: number) =>
	Math.min(Math.max(value, low), high);

// Mass goes by area. What's held can't be pushed.
const lightness = (ball: Ball) => (ball.heldAt ? 0 : 1 / (ball.r * ball.r));

export class Pile {
	width: number;
	balls: Ball[] = [];
	private stillFor = 0;
	private awakeFor = 0;
	private leftOver = 0;

	constructor(width: number) {
		this.width = width;
	}

	/** Moves on by this many seconds. False once everything lies still. */
	advance(seconds: number): boolean {
		this.leftOver += seconds;
		while (this.leftOver >= STEP) {
			this.leftOver -= STEP;
			this.step();
		}
		return this.stillFor < 0.25;
	}

	/** Moves on until everything lies still, and says how long that took. */
	settle(limit = 5): number {
		let time = 0;
		while (time < limit && this.advance(STEP)) time += STEP;
		return time;
	}

	/** Something's about to move, so don't call it still. */
	wake() {
		this.stillFor = 0;
		this.awakeFor = 0;
	}

	private step() {
		let waiting = false;
		const loose = this.balls.filter((ball) => {
			ball.delay -= STEP;
			if (ball.delay > 0) waiting = true;
			return ball.delay <= 0;
		});

		const righting = RIGHTING * (1 + RIGHTING_GROWTH * this.awakeFor);
		for (const ball of loose) {
			if (ball.heldAt) {
				// Follows the pointer, but not through the floor or the walls.
				const { x, y } = ball.heldAt;
				const toX = clamp(x, ball.r, this.width - ball.r) - ball.x;
				const toY = Math.min(y, -ball.r) - ball.y;
				const pull = Math.min(18, TOP_SPEED / (Math.hypot(toX, toY) || 1));
				ball.vx = toX * pull;
				ball.vy = toY * pull;
				ball.spin *= 0.9;
			} else {
				ball.vy += GRAVITY * STEP;
			}
			ball.spin -= Math.sin(ball.angle - ball.lean) * righting * STEP;
		}

		const contacts = this.contacts(loose);
		// Or the heap would level out, and never quite lie still.
		const touching = new Set(contacts.flatMap(({ a, b }) => (b ? [a, b] : a)));
		for (const ball of touching) {
			if (ball.heldAt) continue;
			ball.vx *= DRAG;
			ball.vy *= DRAG;
			ball.spin *= ROLL;
		}
		for (let i = 0; i < 10; i++) contacts.forEach(respond);

		let fastest = 0;
		for (const ball of loose) {
			ball.x += ball.vx * STEP;
			ball.y += ball.vy * STEP;
			ball.angle += ball.spin * STEP;
			fastest = Math.max(
				fastest,
				Math.hypot(ball.vx, ball.vy),
				Math.abs(ball.spin) * ball.r,
			);
			if (ball.heldAt) fastest = Infinity;
		}
		contacts.forEach(separate);
		for (const ball of loose) {
			ball.x = clamp(ball.x, ball.r, Math.max(ball.r, this.width - ball.r));
			ball.y = Math.min(ball.y, -ball.r);
		}

		this.awakeFor = waiting ? 0 : this.awakeFor + STEP;
		const still = STILL * (1 + this.awakeFor);
		this.stillFor = waiting || fastest > still ? 0 : this.stillFor + STEP;
	}

	private contacts(loose: Ball[]): Contact[] {
		const contacts: Contact[] = [];
		const add = (
			a: Ball,
			b: Ball | undefined,
			nx: number,
			ny: number,
			overlap: number,
		) => {
			const closing = (a.vx - (b?.vx ?? 0)) * nx + (a.vy - (b?.vy ?? 0)) * ny;
			// Lying on something isn't bouncing on it.
			const bounce = closing > 90 ? closing * BOUNCE : 0;
			contacts.push({ a, b, nx, ny, overlap, bounce, push: 0, rub: 0 });
		};
		// From left to right, so each only has to look at the ones near it.
		const sorted = loose.toSorted((a, b) => a.x - a.r - (b.x - b.r));
		sorted.forEach((a, i) => {
			// These have it lying exactly on them, so touching counts.
			if (a.y + a.r > -0.1) add(a, undefined, 0, 1, a.y + a.r);
			if (a.x - a.r < 0.1) add(a, undefined, -1, 0, a.r - a.x);
			if (a.x + a.r > this.width - 0.1)
				add(a, undefined, 1, 0, a.x + a.r - this.width);
			for (let j = i + 1; j < sorted.length; j++) {
				const b = sorted[j];
				if (b.x - b.r > a.x + a.r) break;
				const dx = b.x - a.x;
				const dy = b.y - a.y;
				const distance = Math.hypot(dx, dy) || 0.01;
				const overlap = a.r + b.r - distance;
				if (overlap > 0) add(a, b, dx / distance, dy / distance, overlap);
			}
		});
		return contacts;
	}
}

/** Changes the speeds of what's touching, so it no longer moves together. */
function respond(contact: Contact) {
	const { a, b, nx, ny, bounce } = contact;
	const light = lightness(a) + (b ? lightness(b) : 0);
	if (!light) return;
	const dvx = a.vx - (b?.vx ?? 0);
	const dvy = a.vy - (b?.vy ?? 0);

	const push = Math.max(
		0,
		contact.push + (dvx * nx + dvy * ny + bounce) / light,
	);
	const morePush = push - contact.push;
	contact.push = push;

	// Along the surface, where the two rub: a disc's edge is three times as
	// easy to move as its middle, as it can turn as well.
	const slip = dvy * nx - dvx * ny + a.spin * a.r + (b ? b.spin * b.r : 0);
	const grip = FRICTION * push;
	const rub = clamp(contact.rub + slip / (3 * light), -grip, grip);
	const moreRub = rub - contact.rub;
	contact.rub = rub;

	const ix = morePush * nx - moreRub * ny;
	const iy = morePush * ny + moreRub * nx;
	for (const [ball, side] of [
		[a, -1],
		[b, 1],
	] as const) {
		if (!ball) continue;
		const move = lightness(ball);
		ball.vx += side * ix * move;
		ball.vy += side * iy * move;
		ball.spin -= (2 * moreRub * move) / ball.r;
	}
}

/** Moves what overlaps apart, most of the way. */
function separate({ a, b, nx, ny, overlap }: Contact) {
	const light = lightness(a) + (b ? lightness(b) : 0);
	if (!light) return;
	const move = (Math.max(0, overlap - 0.5) * 0.3) / light;
	a.x -= nx * move * lightness(a);
	a.y -= ny * move * lightness(a);
	if (!b) return;
	b.x += nx * move * lightness(b);
	b.y += ny * move * lightness(b);
}

/** What's around the heap, from its lower left corner. */
export interface Surroundings {
	width: number;
	/** The height it has to itself, below the footer. */
	room: number;
	/** The footer's height. */
	footer: number;
	/** What mustn't end up in front of flowers: links and other text. */
	keepClear: Box[];
}

export interface Box {
	left: number;
	right: number;
	top: number;
	bottom: number;
}

/** How high the heap should be: it climbs from the left to the right. */
interface Slope {
	left: number;
	right: number;
}

/** Seconds over which they're let go. */
const RAIN = 1.6;

const heightAt = ({ left, right }: Slope, across: number) =>
	left + (right - left) * across ** 3;

/** Up past the footer in the corner, unless something's in the way there. */
function slopeIn({ width, room, footer, keepClear }: Surroundings): Slope {
	const corner = { left: width * 0.75, right: width };
	const blocked = keepClear.some(
		({ right, bottom }) => right > corner.left && bottom > -room - footer / 2,
	);
	return {
		left: room * 0.4,
		right: blocked ? room * 0.8 : room + footer * 2,
	};
}

/** The area of the flowers it takes. The cube of 0 to 1 is a quarter on
    average, and circles leave about a sixth of a heap empty. */
const areaOf = (width: number, { left, right }: Slope) =>
	(left + (right - left) / 4) * width * 0.84;

const discArea = ({ r }: Ball) => Math.PI * r * r;

/** Flowers with this area in all, still up in the air. */
function rain(
	width: number,
	slope: Slope,
	from: number,
	random: () => number,
	area = areaOf(width, slope),
): Ball[] {
	const highest = Math.max(slope.left, slope.right);
	// In a low heap they'd be too small to see their faces.
	const size = Math.max(highest, 190);
	const balls: Ball[] = [];
	while (area > 0) {
		let across = random();
		while (random() * highest > heightAt(slope, across)) across = random();
		// More small ones than big ones, to fill the gaps. Where the heap is low,
		// two big ones on top of each other would already be too high.
		const r = Math.min(
			size * (0.06 + 0.09 * random() ** 1.6),
			heightAt(slope, across) * 0.26,
		);
		const lean = (random() - 0.5) * 0.9;
		const ball = {
			x: r + across * (width - 2 * r),
			y: -from - r * 1.5,
			r,
			vx: (random() - 0.5) * 160,
			vy: random() * 300,
			angle: lean + (random() - 0.5) * 2,
			spin: (random() - 0.5) * 6,
			lean,
			delay: 0,
		};
		area -= discArea(ball);
		balls.push(ball);
	}
	// Light at first, then all at once.
	balls.forEach((ball, i) => {
		ball.delay = RAIN * ((i + random()) / balls.length) ** 0.7;
	});
	return balls;
}

/** Whether a flower is behind something it should stay clear of. */
export function covers(ball: Ball, boxes: Box[]): boolean {
	const petals = ball.r / SNUG + 2;
	return boxes.some(
		({ left, right, top, bottom }) =>
			Math.hypot(
				ball.x - clamp(ball.x, left, right),
				ball.y - clamp(ball.y, top, bottom),
			) < petals,
	);
}

/**
 * A new heap, twice over: about to fall from this high up, and as it will lie.
 * The same flowers always fall the same way, so it can try them out first, and
 * pick some that will stay clear of the text.
 */
export function newHeap(
	around: Surroundings,
	from: number,
	random: () => number = Math.random,
): { falling: Ball[]; lying: Ball[] } {
	const slope = slopeIn(around);
	for (let tries = 1; ; tries++) {
		const falling = rain(around.width, slope, from, random);
		const trial = new Pile(around.width);
		trial.balls = falling.map((ball) => ({ ...ball }));
		trial.settle(10);
		const clear = !trial.balls.some((ball) => covers(ball, around.keepClear));
		if (clear || tries === 12) return { falling, lying: trial.balls };
		// Not as high, then.
		slope.left *= 0.97;
		slope.right = Math.max(slope.left, slope.right * 0.93);
	}
}

/**
 * Fits a heap to another width. The flowers keep their places, more or less,
 * but the top ones go if there are too many now. Returns any it had to add,
 * which are yet to fall.
 */
export function refit(
	pile: Pile,
	around: Surroundings,
	from: number,
	random: () => number = Math.random,
): Ball[] {
	const scale = around.width / pile.width;
	pile.width = around.width;
	for (const ball of pile.balls) ball.x *= scale;

	const slope = slopeIn(around);
	let spare = areaOf(around.width, slope);
	for (const ball of pile.balls) spare -= discArea(ball);
	const topFirst = pile.balls
		.filter((ball) => !ball.heldAt)
		.sort((a, b) => a.y - b.y);
	const gone = new Set<Ball>();
	for (const ball of topFirst) {
		if (spare + discArea(ball) > 0) break;
		spare += discArea(ball);
		gone.add(ball);
	}
	const added = spare > 0 ? rain(around.width, slope, from, random, spare) : [];
	pile.balls = pile.balls.filter((ball) => !gone.has(ball)).concat(added);
	return added;
}

/** A colour for each, and not one of its neighbours' if that's possible. */
export function colourIn(
	balls: Ball[],
	colours: readonly string[],
	random: () => number = Math.random,
): string[] {
	const chosen: string[] = [];
	balls.forEach((ball, i) => {
		const taken = balls.slice(0, i).map((other, j) => {
			const apart = Math.hypot(ball.x - other.x, ball.y - other.y);
			return apart < (ball.r + other.r) * 1.1 ? chosen[j] : '';
		});
		const free = colours.filter((colour) => !taken.includes(colour));
		const choice = free.length ? free : colours;
		chosen.push(choice[Math.floor(random() * choice.length)]);
	});
	return chosen;
}
