/**
 * The masthead's rain, in the monsoon. season.css has these drawings as data
 * URIs, so they show at once; rain.test.ts checks that the two still match.
 */

import { SKY } from './mascot.ts';
import { svgURI } from './svgURI.ts';

/** A drop's place in its tile: x, y of its top, and its length. */
type Drop = [x: number, y: number, length: number];

/** A tile of rain, which repeats. A drop falls as far as it's high in a lap. */
interface Rain {
	width: number;
	height: number;
	/** How wide a drop is. */
	thickness: number;
	opacity: number;
	drops: Drop[];
}

// Spread out, and at different heights, so that it doesn't look like a grid,
// and they don't all land at once.
export const NEAR: Rain = {
	width: 190,
	height: 160,
	thickness: 2.4,
	opacity: 0.9,
	drops: [
		[14, 20, 13],
		[61, 96, 12],
		[102, 44, 14],
		[139, 128, 13],
		[171, 70, 12],
	],
};

// Further away, so smaller, fainter and closer together.
export const FAR: Rain = {
	width: 130,
	height: 120,
	thickness: 1.5,
	opacity: 0.6,
	drops: [
		[8, 64, 8],
		[33, 14, 7],
		[55, 90, 8],
		[79, 38, 7],
		[104, 74, 8],
		[121, 8, 7],
	],
};

export function rainURI({ width, height, thickness, opacity, drops }: Rain) {
	const path = drops.map(([x, y, length]) => `M${x} ${y}v${length}`).join('');
	return svgURI(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="${path}" stroke="${SKY}" stroke-opacity="${opacity}" stroke-width="${thickness}" stroke-linecap="round"/></svg>`,
	);
}

/** The film strip of the splashes: a lap, in frames one above the other. */
export const FILM = { frames: 8, frameHeight: 8 };

/** A splash, a frame at a time, where a drop lands: at x, on the line at y. */
const SPLASH = [
	// It flicks up,
	(x: number, y: number) => `M${x - 1.5} ${y - 1}l-1-2M${x + 1.5} ${y - 1}l1-2`,
	// spreads out,
	(x: number, y: number) =>
		`M${x - 3} ${y - 2.5}l-1.5-2.5M${x + 3} ${y - 2.5}l1.5-2.5M${x} ${y - 4}v-1.5`,
	// and is nearly gone.
	(x: number, y: number) =>
		`M${x - 5.5} ${y - 3.5}l-.5 1M${x + 5.5} ${y - 3.5}l.5 1`,
];

/** Where the nearby drops land. As wide as their tile, to be right below. */
export function splashesURI(): string {
	const { frames, frameHeight } = FILM;
	const [up, out, gone] = SPLASH.map((draw, i) =>
		NEAR.drops
			.map(([x, y, length]) => {
				const toFall = (NEAR.height - y - length) / NEAR.height;
				// The first frame after it lands. Late ones go on in the next lap.
				const frame = (Math.ceil(toFall * frames) + i) % frames;
				return draw(x, (frame + 1) * frameHeight);
			})
			.join(''),
	);
	return svgURI(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${NEAR.width}" height="${frames * frameHeight}" fill="none" stroke="${SKY}" stroke-width="1.5" stroke-linecap="round"><path d="${up}${out}"/><path d="${gone}" stroke-opacity=".6"/></svg>`,
	);
}
