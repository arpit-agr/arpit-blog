/**
 * The mascot: a marigold with a face, the same one as in the favicon.
 * Pure functions that return SVG markup, for the pages to inline and for the
 * crowd's script to add. By day it's awake; in a dark scheme it's asleep.
 */

import { svgURI } from './svgURI.ts';

// The theme's --color-midnight and --color-marigold, spelled out because an
// SVG used as an image (the heading marks) can't read the page's custom
// properties.
const INK = '#1b2130';
const MARIGOLD = '#ffb800';
const CREAM = '#fff8e6';
const LEAF = '#4f9a5f';
const BLUE = '#2c4b85';
export const SKY = '#9cb8ee';

export type Eyes = 'open' | 'happy' | 'wink' | 'asleep' | 'surprised';
export type Extra = 'glasses' | 'headphones' | 'beret' | 'bow';
/** What the masthead's mascot is up to. */
export type Pose = 'standing' | 'waving' | 'reading' | 'searching';

interface Flower {
	x: number;
	y: number;
	/** Radius, petals included. */
	r: number;
	colour?: string;
	petals?: number;
	/** One set of eyes, or a pair for CSS to pick from by colour scheme, and
	    maybe another for when it's disturbed. Without, it has no face. */
	eyes?: Eyes | { day: Eyes; night: Eyes; disturbed?: Eyes };
	extra?: Extra;
	/** Degrees the whole head is turned. */
	tilt?: number;
	/** The same for the face alone, if it's not turned with the petals. */
	faceTilt?: number;
	/** Seconds before it blinks. */
	blinkAt?: number;
}

const n = (value: number) => +value.toFixed(1);

function petalRing(r: number, count: number): string {
	const rx = n(Math.min(r * 0.36, (r * 1.75) / count));
	// Of six, one would point straight down, and look like a big nose.
	const start = count === 6 ? 30 : 0;
	return Array.from(
		{ length: count },
		(_, i) =>
			`<ellipse rx="${rx}" ry="${n(r * 0.4)}" cy="${n(-r * 0.6)}" transform="rotate(${n(start + (i * 360) / count)})"/>`,
	).join('');
}

// The glasses' lenses, in units of the face's radius: how far each is from the
// middle, and its size. The eyes in them go by these too.
const LENS = { x: 0.62, r: 0.54 };

// Eyes and extras are drawn in units of the face's radius, s. Behind glasses,
// eyes are smaller and in the middle of the lenses, looking down a little.
function drawEyes(eyes: Eyes, s: number, glasses: boolean): string {
	const e = s * (glasses ? 1.15 : 1.55);
	const down = glasses ? s * 0.06 : 0;
	const tall = glasses ? 0.54 : 0.8;
	const at = (x: number) => (glasses ? s * Math.sign(x) * LENS.x : e * x);
	const line = (d: string) =>
		`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${n(e * 0.17)}" stroke-linecap="round" stroke-linejoin="round"/>`;
	const bar = (x: number) =>
		`<rect x="${n(at(x) - e * 0.14)}" y="${n(down - e * (tall / 2 + 0.04))}" width="${n(e * 0.28)}" height="${n(e * tall)}" rx="${n(e * 0.14)}" fill="${INK}"/>`;
	const arc = (x: number, y: number, bend: number) =>
		`M${n(at(x) - e * 0.22)} ${n(down + e * y)}q${n(e * 0.22)} ${n(e * bend)} ${n(e * 0.44)} 0`;
	switch (eyes) {
		case 'open':
			return bar(-0.38) + bar(0.38);
		case 'surprised':
			return `${bar(-0.38)}${bar(0.38)}<ellipse cy="${n(s * 0.78)}" rx="${n(s * 0.17)}" ry="${n(s * 0.22)}" fill="${INK}"/>`;
		case 'happy':
			return line(arc(-0.36, 0.1, -0.5) + arc(0.36, 0.1, -0.5));
		case 'asleep':
			return line(arc(-0.36, -0.05, 0.38) + arc(0.36, -0.05, 0.38));
		case 'wink':
			return (
				bar(-0.42) +
				line(
					`M${n(at(0.4) + e * 0.15)} ${n(down - e * 0.22)}l${n(e * -0.3)} ${n(e * 0.2)}l${n(e * 0.3)} ${n(e * 0.2)}`,
				)
			);
	}
}

function drawExtra(extra: Extra, s: number): string {
	switch (extra) {
		case 'glasses': {
			const lenses = [-LENS.x, LENS.x]
				.map((x) => `<circle cx="${n(s * x)}" r="${n(s * LENS.r)}"/>`)
				.join('');
			const arm = (side: 1 | -1) =>
				`M${n(s * side)} ${n(s * -0.08)}l${n(s * 0.45 * side)} ${n(s * -0.16)}`;
			return `<path d="${arm(-1)}${arm(1)}" stroke="${INK}" stroke-width="${n(s * 0.13)}" stroke-linecap="round"/><g fill="${CREAM}" stroke="${INK}" stroke-width="${n(s * 0.13)}">${lenses}</g><path d="M${n(s * -0.1)} ${n(s * -0.08)}q${n(s * 0.1)} ${n(s * -0.12)} ${n(s * 0.2)} 0" fill="none" stroke="${INK}" stroke-width="${n(s * 0.13)}"/>`;
		}
		case 'headphones':
			return `<path d="M${n(s * -1.55)} ${n(s * 0.1)}A${n(s * 1.6)} ${n(s * 1.75)} 0 0 1 ${n(s * 1.55)} ${n(s * 0.1)}" fill="none" stroke="${SKY}" stroke-width="${n(s * 0.24)}"/><g fill="${BLUE}"><rect x="${n(s * -1.85)}" y="${n(s * -0.25)}" width="${n(s * 0.62)}" height="${n(s * 1.05)}" rx="${n(s * 0.3)}"/><rect x="${n(s * 1.23)}" y="${n(s * -0.25)}" width="${n(s * 0.62)}" height="${n(s * 1.05)}" rx="${n(s * 0.3)}"/></g>`;
		case 'beret':
			return `<g transform="rotate(-14) translate(0 ${n(s * -1.7)})"><ellipse rx="${n(s * 1.35)}" ry="${n(s * 0.58)}" fill="${BLUE}"/><path d="M0 ${n(s * -0.4)}q${n(s * 0.05)} ${n(s * -0.4)} ${n(s * 0.22)} ${n(s * -0.42)}" fill="none" stroke="${BLUE}" stroke-width="${n(s * 0.18)}" stroke-linecap="round"/></g>`;
		case 'bow':
			return `<g transform="translate(${n(s * 1.05)} ${n(s * -1.35)}) rotate(24)"><path d="M0 0L${n(s * -0.75)} ${n(s * -0.5)}V${n(s * 0.5)}ZM0 0L${n(s * 0.75)} ${n(s * -0.5)}V${n(s * 0.5)}Z" fill="${SKY}" stroke="${SKY}" stroke-width="${n(s * 0.2)}" stroke-linejoin="round"/><circle r="${n(s * 0.22)}" fill="${BLUE}"/></g>`;
	}
}

function drawFace(
	eyes: NonNullable<Flower['eyes']>,
	look: (which: Eyes) => string,
	blinkAt?: number,
): string {
	const blink =
		blinkAt === undefined ? '' : ` style="animation-delay:${n(blinkAt)}s"`;
	return typeof eyes === 'string'
		? `<g class="eyes"${blink}>${look(eyes)}</g>`
		: `<g class="by-day"><g class="eyes"${blink}>${look(eyes.day)}</g></g><g class="by-night">${look(eyes.night)}</g>${eyes.disturbed ? `<g class="when-disturbed">${look(eyes.disturbed)}</g>` : ''}`;
}

function flower({
	x,
	y,
	r,
	colour = MARIGOLD,
	petals = 6,
	eyes,
	extra,
	tilt = 0,
	faceTilt = tilt,
	blinkAt,
}: Flower): string {
	const s = r * 0.46;
	const ring = petalRing(r, petals);
	const look = (which: Eyes) => drawEyes(which, s, extra === 'glasses');
	const face = eyes ? drawFace(eyes, look, blinkAt) : '';
	const turn =
		faceTilt === tilt ? '' : ` transform="rotate(${n(faceTilt - tilt)})"`;
	const head = `<g fill="${INK}" stroke="${INK}" stroke-width="${n(Math.max(4, r * 0.13))}">${ring}</g><g fill="${colour}">${ring}<circle r="${n(r * 0.5)}"/></g><g class="face${extra === 'glasses' ? ' reader' : ''}"${turn}>${extra ? drawExtra(extra, s) : ''}${face}</g>`;
	return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(tilt)})">${head}</g>`;
}

const stem = (d: string, width: number) =>
	`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 4.6}"/><path d="${d}" fill="none" stroke="${LEAF}" stroke-width="${width}"/>`;

/** A leaf, with anything it holds drawn behind it, in the leaf's own space.
    It grows from behind the stem, so draw it before that. */
const leaf = (x: number, y: number, turn: number, scale: number, held = '') =>
	`<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})"><g class="leaf">${held}<path d="M0 0C9-3 22-3 30-14C22-22 6-18 0 0Z" fill="${LEAF}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/></g></g>`;

// Its origin is where the handle is gripped: just inside the leaf's tip.
const MAGNIFIER = `<g transform="translate(25 -13) rotate(20) scale(.8)" fill="none" stroke="${INK}"><g class="magnifier"><path d="M0-12V10" stroke-width="7" stroke-linecap="round"/><circle cy="-26" r="14" fill="${SKY}" fill-opacity=".55" stroke-width="4"/></g></g>`;

/** The masthead drawing's size, and where the pair in it ends, by day and by
    night. At night, also where the big flower ends when it's alone. The CSS
    places and crops the drawing by these. */
export const MASTHEAD = {
	width: 270,
	height: 140,
	day: { pair: 238 },
	night: { pair: 216, alone: 162 },
};

// Its origin is the middle of the head that wears it.
const NIGHTCAP = `<g transform="scale(.86)" stroke="${INK}" stroke-linejoin="round"><path d="M20-25C20-48 2-58-14-55C-32-52-42-44-46-32C-38-39-28-40-20-25Z" fill="${BLUE}" stroke-width="4"/><path d="M3-51Q3-40-3-28M-19-52Q-17-43-20-32M-36-43L-37-37" fill="none" stroke="${SKY}" stroke-width="6"/><circle cx="-46" cy="-30" r="7" fill="${CREAM}" stroke-width="3"/><path d="M-21-23Q0-33 21-23" fill="none" stroke-width="13" stroke-linecap="round"/><path d="M-21-23Q0-33 21-23" fill="none" stroke="${CREAM}" stroke-width="9" stroke-linecap="round"/></g>`;

// The umbrella for the monsoon, which season.css shows. Its origin is where
// it's held, and its top is that far up from there.
const umbrella = (x: number, y: number, turn: number, up: number) =>
	`<g class="in-monsoon"><g transform="translate(${x} ${y}) rotate(${turn})" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M0 ${-up - 23}V8q0 6-5.5 6t-5.5-5" fill="none" stroke-width="6.6"/><path d="M0 ${-up - 23}V8q0 6-5.5 6t-5.5-5" fill="none" stroke="${CREAM}" stroke-width="2.4"/><g transform="translate(0 ${-up})"><path d="M-35 0C-33-27 33-27 35 0Q29-6 23.3 0Q17.5-6 11.7 0Q0-7-11.7 0Q-17.5-6-23.3 0Q-29-6-35 0Z" fill="${BLUE}"/><path d="M-11.7 0C-11-14-6-20 0-20C6-20 11 -14 11.7 0Q0-7-11.7 0Z" fill="${SKY}"/></g></g></g>`;

// The big one's head, standing up.
const HEAD = { x: 150, y: 52, r: 41 };

/** What the wind moves: around (x, y), where it's rooted. */
const swaying = (x: number, y: number, drawing: string) =>
	`<g class="sway" style="transform-origin:${x}px ${y}px">${drawing}</g>`;

/** The big one, asleep on its feet: the stem has bent over, and the head has
    landed beside it, on whatever it was standing on. */
function slumped(extra?: Extra): string {
	const head = { x: -63, y: -37 };
	const faceTilt = -24;
	// From the stem's foot.
	return `<g transform="translate(153 ${MASTHEAD.height})">${[
		leaf(-1, -20, -172, 0.62),
		stem('M0 8C4-52-25-78-57-44', 5),
		flower({
			...head,
			r: HEAD.r,
			eyes: 'asleep',
			extra,
			tilt: 18,
			faceTilt,
		}),
		`<g transform="translate(${head.x} ${head.y + 3}) rotate(${faceTilt - 4})">${NIGHTCAP}</g>`,
	].join('')}</g>`;
}

/** Its little friend, which stays standing. x is the middle of its head. The
    umbrella is its own to hold when the big one can't. */
const little = (
	x: number,
	look: Pick<Flower, 'eyes' | 'tilt' | 'blinkAt'>,
	hasUmbrella: boolean,
) =>
	`<g class="little" transform="translate(${x} 90)">${swaying(
		-5,
		54,
		[
			hasUmbrella ? umbrella(15, 33, -8, 74) : '',
			leaf(-5, 38, 8, 0.62),
			stem('M-5 54Q-7 28-1 8', 4),
			swaying(
				0,
				10,
				flower({ ...look, x: 0, y: 0, r: 23, colour: '#ff8a1f', petals: 8 }),
			),
		].join(''),
	)}</g>`;

/** The masthead's pair, to go inside an <svg> of MASTHEAD's size. */
export function mastheadPair(pose: Pose): string {
	const book = `<g transform="translate(150 104) rotate(-6)" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"><path d="M0 0L-24-7V14L0 21L24 14V-7Z" fill="${BLUE}"/><path d="M0-3L-21-9V10L0 16L21 10V-9Z" fill="${CREAM}"/><path d="M0-3V16"/></g>`;
	const searching = pose === 'searching';
	const reading = pose === 'reading';
	// Held out in front of the petals to search, tucked behind them otherwise.
	// Reading, it's higher up, to show above the book it holds.
	const hand = `<g class="hand">${searching ? leaf(147, 112, 0, 1.25, MAGNIFIER) : leaf(147, reading ? 110 : 118, -12, 1.05)}</g>`;
	const extra = reading ? 'glasses' : undefined;
	const big = [
		leaf(147, 118, 176, 0.95),
		searching || reading ? '' : umbrella(174, 99, 28, 66),
		searching ? '' : hand,
		stem('M150 144Q143 112 150 70', 5),
		swaying(
			150,
			78,
			flower({
				...HEAD,
				eyes: 'open',
				extra,
				tilt: searching ? 12 : 4,
				blinkAt: 2.9,
			}),
		),
		// The stem again, up to the petals: the hand is in front of them, but
		// still behind it.
		searching ? hand + stem('M150 144Q144.7 119.7 147.4 89.6', 5) : '',
		reading ? book : '',
	].join('');
	const awake =
		little(
			212,
			{ eyes: 'happy', tilt: -10, blinkAt: 3.4 },
			searching || reading,
		) + swaying(150, 144, big);
	const asleep = [
		little(190, { eyes: 'asleep', tilt: -16 }, true),
		slumped(extra),
		`<g class="snore" font-weight="800"><text x="128" y="56" font-size="20">z</text><text x="146" y="38" font-size="15">z</text></g>`,
	].join('');
	return `<g class="by-day">${awake}</g><g class="by-night">${asleep}</g>`;
}

// A flower on its own, with its outline, just fits this box.
const SOLO = { x: 26, y: 26, r: 23 };
export const SOLO_VIEWBOX = '0 0 52 52';

/** The one in glasses, among the words of the homepage's introduction, to go
    inside an <svg viewBox={SOLO_VIEWBOX}>. */
export const readingFriend = () =>
	flower({
		...SOLO,
		eyes: { day: 'open', night: 'asleep' },
		extra: 'glasses',
		tilt: 6,
	});

/** The one a collection's stage has its number in, to go inside an
    <svg viewBox={SOLO_VIEWBOX}>. Only the one at the start has a face. */
export const stageFlower = (face: boolean) =>
	flower({
		...SOLO,
		eyes: face ? { day: 'open', night: 'asleep' } : undefined,
		tilt: face ? 4 : 0,
	});

/**
 * The one beside a day or year heading, standing up straight.
 * ruled-heading.css has it as a data URI, so it shows at once;
 * mascot.test.ts checks that the two still match.
 */
export function headingMarkURI(eyes: Eyes): string {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SOLO_VIEWBOX}">${flower({ ...SOLO, eyes })}</svg>`;
	return svgURI(svg);
}

// The 404 page's zero. Its box is as wide as it is, with its outline.
const ZERO = { petals: 6, middle: 52, r: 46 };
export const ZERO_VIEWBOX = `0 0 ${2 * ZERO.middle} ${2 * ZERO.middle}`;

// Where its petals end up: how far along the ground, and turned how far.
const FALLEN = [
	{ x: 98, turn: 104 },
	{ x: 122, turn: 72 },
	{ x: 70, turn: 97 },
	{ x: 32, turn: 80 },
	{ x: -16, turn: 110 },
	{ x: 6, turn: 66 },
];

/**
 * The mascot, to pluck (src/scripts/not-found.ts), to go inside an
 * <svg viewBox={ZERO_VIEWBOX}>. Each petal is in all three groups, in the same
 * place: the outline, the flower itself, and the fallen ones, which
 * not-found.css hides until they're plucked.
 */
export function zeroFlower(): string {
	const { petals, middle, r } = ZERO;
	const outline = n(r * 0.13);
	const ring = petalRing(r, petals) + `<circle r="${n(r * 0.5)}"/>`;
	const look = (which: Eyes) => drawEyes(which, r * 0.46, false);
	const fallen = FALLEN.map(({ x, turn }, i) => {
		const angle = 30 + (i * 360) / petals;
		const radians = (angle * Math.PI) / 180;
		// From where it was on the flower to where it lies.
		const ground = 2 * middle - r * 0.33;
		const from = {
			x: middle + Math.sin(radians) * r * 0.6 - x,
			y: middle - Math.cos(radians) * r * 0.6 - ground,
		};
		return `<g transform="translate(${x} ${n(ground)})"><ellipse rx="${n(r * 0.29)}" ry="${n(r * 0.4)}" style="--from:${n(from.x)}px ${n(from.y)}px;--from-turn:${angle}deg;--turn:${turn}deg"/></g>`;
	}).join('');
	return `<g transform="translate(${middle} ${middle})"><g class="zero-petals" fill="${INK}" stroke="${INK}" stroke-width="${outline}">${ring}</g><g class="zero-petals" fill="${MARIGOLD}">${ring}</g>${drawFace({ day: 'open', night: 'asleep', disturbed: 'surprised' }, look, 1.5)}</g><g class="zero-fallen" fill="${MARIGOLD}" stroke="${INK}" stroke-width="${n(outline / 2)}">${fallen}</g>`;
}

// Repeats make a choice likelier.
export const CROWD_COLOURS = [
	MARIGOLD,
	MARIGOLD,
	'#ff8a1f',
	'#ffd95e',
	'#e8683c',
	'#fff0c4',
	'#ffa51f',
] as const;
const CROWD = {
	petals: [5, 6, 6, 7, 8, 10],
	eyes: ['open', 'open', 'open', 'happy', 'wink'],
	extras: ['glasses', 'headphones', 'beret', 'bow'],
} as const;

/** One of the crowd at the end of every page, put together at random. Its
    middle is at the middle of the <svg>, which is twice its radius wide. */
export function crowdFlower(
	r: number,
	colour: string,
	random: () => number = Math.random,
): string {
	const pick = <T>(list: readonly T[]): T =>
		list[Math.floor(random() * list.length)];
	const drawing = flower({
		x: 0,
		y: 0,
		r,
		colour,
		petals: pick(CROWD.petals),
		eyes: {
			day: pick(CROWD.eyes),
			night: random() < 0.06 ? 'open' : 'asleep', // a night owl
			disturbed: 'surprised',
		},
		extra: random() < 0.28 ? pick(CROWD.extras) : undefined,
		// With the time it takes to blink, within five seconds: movement that
		// goes on for longer needs a way to pause it (WCAG 2.2.2).
		blinkAt: 1 + random() * 3.5,
	});
	return `<svg style="width:${n(2 * r)}px;height:${n(2 * r)}px" viewBox="${n(-r)} ${n(-r)} ${n(2 * r)} ${n(2 * r)}">${drawing}</svg>`;
}
