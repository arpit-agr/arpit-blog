import type { APIRoute, GetStaticPaths } from 'astro';
import { crowdSVG, type CrowdMood } from '@utils/mascot';

// The crowd at the end of every page, as image files: SiteCrowd.astro picks
// one by colour scheme and motion preference.
const moods: CrowdMood[] = ['blinking', 'still', 'asleep'];

export const getStaticPaths = (() =>
	moods.map((mood) => ({
		params: { mood: `crowd-${mood}` },
		props: { mood },
	}))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
	new Response(crowdSVG(props.mood), {
		headers: { 'Content-Type': 'image/svg+xml' },
	});
