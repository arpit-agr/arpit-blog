// The heap of marigolds at the end of the page (SiteCrowd.astro). Once a
// visit, when a reader first scrolls to one, they rain down behind the text.
// After that, if it's on screen from the start, or for people who'd rather
// have less motion, they're lying there before anyone gets to see them. They
// can be picked up and thrown.

import styles from '@css/blocks/crowd.css?inline';
import { CROWD_COLOURS, crowdFlower } from '@utils/mascot';
import {
	colourIn,
	covers,
	newHeap,
	Pile,
	refit,
	SNUG,
	type Ball,
	type Surroundings,
} from '@utils/pile';

// What moves by itself has to stop within five seconds (WCAG 2.2.2).
const LONGEST = 4900;
// A longer wait for a frame than this isn't a slow device, but a pause, such
// as in a background tab.
const PAUSE = 250;

const RAINED = 'crowd-rained';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** Whether it has rained this visit. Storage can be turned off, and then it
    never has. */
function hasRained(): boolean {
	try {
		return sessionStorage.getItem(RAINED) !== null;
	} catch {
		return false;
	}
}

function rememberRain() {
	try {
		sessionStorage.setItem(RAINED, 'yes');
	} catch {}
}

// Safari has only had the first for a short while.
const whenIdle: (callback: () => void) => void =
	window.requestIdleCallback ?? ((callback) => setTimeout(callback, 200));

function start(crowd: HTMLElement) {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(styles);
	const root = crowd.attachShadow({ mode: 'open' });
	root.adoptedStyleSheets = [sheet];
	const air = document.createElement('div');
	air.className = 'air';
	root.append(air);

	const pile = new Pile(crowd.clientWidth);
	const drawings = new Map<Ball, SVGSVGElement>();
	const balls = new WeakMap<Element, Ball>();
	let shown = false;
	let refitted = false;
	let deadline = 0;
	let frame = 0;
	let last = 0;

	function surroundings(): Surroundings {
		const floor = crowd.getBoundingClientRect();
		const text = document.querySelectorAll(
			'.site-footer a, #main, #aside :is(a, p, h2, label)',
		);
		return {
			width: crowd.clientWidth,
			room: floor.height,
			footer: crowd.previousElementSibling?.clientHeight ?? 0,
			keepClear: Array.from(text, (element) => {
				const { left, right, top, bottom } = element.getBoundingClientRect();
				return {
					left: left - floor.left,
					right: right - floor.left,
					top: top - floor.bottom,
					bottom: bottom - floor.bottom,
				};
			}).filter(({ left, right }) => right > left),
		};
	}

	/** Just above the window, wherever the page is scrolled to. */
	const skyHeight = () =>
		Math.min(
			Math.max(crowd.getBoundingClientRect().bottom, 0),
			innerHeight + crowd.clientHeight,
		);

	function add(ball: Ball, colour: string) {
		air.insertAdjacentHTML('beforeend', crowdFlower(ball.r / SNUG, colour));
		const drawing = air.lastElementChild as SVGSVGElement;
		drawings.set(ball, drawing);
		balls.set(drawing, ball);
	}

	/** Takes away the drawings of flowers that are no longer in the heap. */
	function clean() {
		const left = new Set(pile.balls);
		for (const [ball, drawing] of drawings) {
			if (left.has(ball)) continue;
			drawing.remove();
			drawings.delete(ball);
		}
	}

	function draw() {
		for (const [ball, drawing] of drawings) {
			const r = ball.r / SNUG;
			drawing.style.transform = `translate(${ball.x - r}px, ${ball.y + r}px) rotate(${ball.angle}rad)`;
		}
	}

	/** Another width can leave flowers behind the text. Those have to go. */
	function clearText(): boolean {
		const { keepClear } = surroundings();
		const clear = pile.balls.filter((ball) => !covers(ball, keepClear));
		if (clear.length === pile.balls.length) return false;
		pile.balls = clear;
		clean();
		return true;
	}

	function rest() {
		frame = 0;
		delete crowd.dataset.moving;
		for (const drawing of drawings.values()) {
			delete drawing.dataset.disturbed;
		}
		if (refitted && clearText()) move();
		else refitted = false;
	}

	function tick(now: number) {
		const wait = now - last;
		last = now;
		deadline += Math.max(0, wait - PAUSE);
		let moving = pile.advance(Math.min(wait, PAUSE) / 1000);
		if (pile.balls.some((ball) => ball.heldAt)) {
			deadline = now + LONGEST;
			moving = true;
		} else if (moving && now > deadline) {
			// Out of time, so all at once, or some could be left in the air.
			pile.settle();
			moving = false;
		}
		draw();
		if (moving) frame = requestAnimationFrame(tick);
		else rest();
	}

	function move() {
		pile.wake();
		const now = performance.now();
		deadline = now + LONGEST;
		if (frame) return;
		crowd.dataset.moving = '';
		last = now;
		frame = requestAnimationFrame(tick);
	}

	function show(raining: boolean) {
		shown = true;
		const { falling, lying } = newHeap(surroundings(), skyHeight());
		const colours = colourIn(lying, CROWD_COLOURS);
		pile.balls = raining ? falling : lying;
		pile.balls.forEach((ball, i) => add(ball, colours[i]));
		draw();
		if (raining) move();
	}

	const onScreen = crowd.getBoundingClientRect().top < innerHeight;
	const rainDue = !onScreen && !reducedMotion.matches && !hasRained();
	if (onScreen) show(false);
	else if (!rainDue) whenIdle(() => show(false));

	let staying = 0;
	const observer = new IntersectionObserver(
		(entries) => {
			clearTimeout(staying);
			if (!entries.at(-1)?.isIntersecting) return;
			const arrive = () => {
				observer.disconnect();
				crowd.dataset.seen = ''; // so they blink now, not unseen
				if (!rainDue) return;
				rememberRain();
				show(true);
			};
			// The entries above can still grow as they're scrolled to, and push
			// it out again, so see if it stays.
			staying = window.setTimeout(arrive, 150);
		},
		{ threshold: 0.35 },
	);
	observer.observe(crowd);

	// The walls move with the window. Only its width counts: on phones the
	// height changes all the time, as the browser's toolbars come and go.
	new ResizeObserver(() => {
		if (crowd.clientWidth === pile.width) return;
		if (!shown) {
			pile.width = crowd.clientWidth;
			return;
		}
		const added = refit(pile, surroundings(), skyHeight());
		clean();
		for (const ball of added) add(ball, colourIn([ball], CROWD_COLOURS)[0]);
		if (!reducedMotion.matches) {
			refitted = true;
			move();
			return;
		}
		do {
			pile.wake();
			pile.settle();
		} while (clearText());
		draw();
	}).observe(crowd);

	const pointed = (event: PointerEvent) => {
		const drawing = (event.target as Element).closest('svg');
		const ball = drawing && balls.get(drawing);
		return ball && { ball, drawing };
	};

	const whereabouts = ({ clientX, clientY }: PointerEvent) => {
		const { left, bottom } = air.getBoundingClientRect();
		return { x: clientX - left, y: clientY - bottom };
	};

	/** A jump, startled. */
	function hop(
		{ ball, drawing }: { ball: Ball; drawing: Element },
		up: number,
	) {
		ball.vy -= up;
		ball.vx += (Math.random() - 0.5) * up * 0.5;
		ball.spin += (Math.random() - 0.5) * 8;
		drawing.setAttribute('data-disturbed', '');
		move();
	}

	// Those the mouse passes over jump. It has to be the mouse that moves: a
	// flower that rolls under it is left alone, or they'd never lie still.
	let over: Ball | undefined;
	let mouse = '';
	air.addEventListener('pointermove', (event) => {
		if (event.pointerType !== 'mouse' || event.buttons) return;
		const flower = pointed(event);
		const at = `${event.clientX} ${event.clientY}`;
		if (flower && flower.ball !== over && at !== mouse) hop(flower, 260);
		over = flower?.ball;
		mouse = at;
	});
	air.addEventListener('pointerleave', () => (over = undefined));

	air.addEventListener('pointerdown', (event) => {
		const flower = pointed(event);
		if (!flower || event.button !== 0) return;
		event.preventDefault(); // or it would select text
		const { ball, drawing } = flower;
		const from = whereabouts(event);
		const grip = { x: ball.x - from.x, y: ball.y - from.y };
		let dragged = false;
		drawing.setPointerCapture(event.pointerId);

		const letGo = new AbortController();
		const { signal } = letGo;
		drawing.addEventListener(
			'pointermove',
			(event) => {
				const at = whereabouts(event);
				if (!dragged && Math.hypot(at.x - from.x, at.y - from.y) < 4) return;
				dragged = true;
				drawing.dataset.held = '';
				drawing.dataset.disturbed = '';
				ball.heldAt = { x: at.x + grip.x, y: at.y + grip.y };
				move();
			},
			{ signal },
		);
		// When it's a finger scrolling the page after all.
		let scrolling = false;
		drawing.addEventListener('pointercancel', () => (scrolling = true), {
			signal,
		});
		drawing.addEventListener(
			'lostpointercapture',
			() => {
				letGo.abort();
				ball.heldAt = undefined;
				delete drawing.dataset.held;
				if (dragged) move();
				else if (!scrolling) hop(flower, 700);
			},
			{ signal },
		);
	});
}

const crowd = document.querySelector<HTMLElement>('.crowd');
if (crowd) start(crowd);
