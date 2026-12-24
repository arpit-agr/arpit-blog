/**
 * The mascot: a marigold with a face, the same one as in the favicon.
 * Pure functions that return SVG markup, so the masthead can inline it and
 * /mascot/*.svg can serve it as images. By day it's awake; in a dark scheme
 * it's asleep.
 */

// The theme's --color-midnight and --color-marigold, spelled out because an
// SVG used as an image can't read the page's custom properties.
const INK = '#1b2130';
const MARIGOLD = '#ffb800';
const CREAM = '#fff8e6';
const LEAF = '#4f9a5f';
const BLUE = '#2c4b85';
const SKY = '#9cb8ee';

export type Eyes = 'open' | 'happy' | 'wink' | 'asleep';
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
	/** One set of eyes, or a pair for CSS to pick from by colour scheme. */
	eyes: Eyes | { day: Eyes; night: Eyes };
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
	const blink =
		blinkAt === undefined ? '' : ` style="animation-delay:${n(blinkAt)}s"`;
	const face =
		typeof eyes === 'string'
			? `<g class="eyes"${blink}>${look(eyes)}</g>`
			: `<g class="by-day"><g class="eyes"${blink}>${look(eyes.day)}</g></g><g class="by-night">${look(eyes.night)}</g>`;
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

// The big one's head, standing up.
const HEAD = { x: 150, y: 52, r: 41 };

/** What the wind moves: around (x, y), where it's rooted. */
const swaying = (x: number, y: number, drawing: string) =>
	`<g class="sway" style="transform-origin:${x}px ${y}px">${drawing}</g>`;

/** Where a flower can be pointed at. It keeps still, unlike the flower, and
    leaves no gap between the two. */
const target = (x: number, y: number, width: number, height: number) =>
	`<rect class="target" x="${x}" y="${y}" width="${width}" height="${height}" fill="none"/>`;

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

/** Its little friend, which stays standing. x is the middle of its head. */
const little = (x: number, look: Pick<Flower, 'eyes' | 'tilt' | 'blinkAt'>) =>
	`<g class="little" transform="translate(${x} 90)">${swaying(
		-5,
		54,
		[
			leaf(-5, 38, 8, 0.62),
			stem('M-5 54Q-7 28-1 8', 4),
			swaying(
				0,
				10,
				flower({ ...look, x: 0, y: 0, r: 23, colour: '#ff8a1f', petals: 8 }),
			),
		].join(''),
	)}${target(-26, -26, 54, 76)}</g>`;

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
		little(212, { eyes: 'happy', tilt: -10, blinkAt: 3.4 }) +
		swaying(150, 144, big) +
		target(104, 6, 100, 134);
	const asleep = [
		little(190, { eyes: 'asleep', tilt: -16 }),
		slumped(extra),
		`<g class="snore" font-weight="800"><text x="128" y="56" font-size="20">z</text><text x="146" y="38" font-size="15">z</text></g>`,
	].join('');
	return `<g class="by-day">${awake}</g><g class="by-night">${asleep}</g>`;
}

// A flower on its own, with its outline, just fits this box.
const SOLO = { x: 26, y: 26, r: 23 };
export const SOLO_VIEWBOX = '0 0 52 52';

/** The small one on my photo, to go inside an <svg viewBox={SOLO_VIEWBOX}>. */
export const photoFriend = () =>
	flower({
		...SOLO,
		eyes: { day: 'happy', night: 'asleep' },
		tilt: 14,
	});

/**
 * The one beside a day or year heading: the photo's friend, standing up
 * straight. ruled-heading.css has it as a data URI, so it shows at once;
 * mascot.test.ts checks that the two still match.
 */
export function headingMarkURI(eyes: Eyes): string {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SOLO_VIEWBOX}">${flower({ ...SOLO, eyes })}</svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))}`;
}

/** Repeatable random numbers, so every build draws the same crowd. */
function seeded(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export const CROWD_SIZE = { width: 2720, height: 230 };
export type CrowdMood = 'blinking' | 'still' | 'asleep';

/** The crowd at the end of every page, as a standalone SVG file. */
export function crowdSVG(mood: CrowdMood): string {
	const { width, height } = CROWD_SIZE;
	const random = seeded(77);
	const pick = <T>(list: readonly T[]): T =>
		list[Math.floor(random() * list.length)];
	// Repeats make a choice likelier.
	const colours = [
		MARIGOLD,
		MARIGOLD,
		'#ff8a1f',
		'#ffd95e',
		'#e8683c',
		'#fff0c4',
		'#ffa51f',
	];
	const awake: Eyes[] = ['open', 'open', 'open', 'happy', 'wink'];
	const extras: Extra[] = ['glasses', 'headphones', 'beret', 'bow'];
	const rows = [
		{ y: 74, r: 44, step: 104 },
		{ y: 134, r: 50, step: 112 },
		{ y: 200, r: 56, step: 122 },
	];
	let last = '';
	let flowers = '';
	for (const row of rows) {
		let x = -20 + random() * row.step;
		while (x < width + 60) {
			// Every value is drawn whatever the mood, so the same flowers
			// stand in the same places awake and asleep.
			let colour = pick(colours);
			while (colour === last) colour = pick(colours);
			last = colour;
			const r = row.r * (0.84 + random() * 0.34);
			const extra = random() < 0.24 ? pick(extras) : undefined;
			const y = row.y + (random() - 0.5) * 34;
			const petals = pick([5, 6, 6, 7, 8, 10]);
			const dayEyes = pick(awake);
			const nightOwl = random() < 0.06;
			const tilt = (random() - 0.5) * 34;
			const blinkAt = random() * 4.5;
			flowers += flower({
				x,
				y,
				r,
				colour,
				petals,
				eyes: mood === 'asleep' ? (nightOwl ? 'open' : 'asleep') : dayEyes,
				extra,
				tilt,
				blinkAt: mood === 'blinking' ? blinkAt : undefined,
			});
			x += row.step * (0.82 + random() * 0.36);
		}
	}
	// Each blinks once, all within five seconds: movement that goes on for
	// longer needs a way to pause it (WCAG 2.2.2).
	const style =
		mood === 'blinking'
			? '<style>.eyes{transform-box:fill-box;transform-origin:center;animation:blink .25s}@keyframes blink{50%{transform:scaleY(.1)}}</style>'
			: '';
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${style}${flowers}</svg>`;
}
