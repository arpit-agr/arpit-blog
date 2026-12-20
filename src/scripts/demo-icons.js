// Icons for <Demo>'s toolbar, shared by Demo.astro (the CodePen link) and
// demo-embed.js (the buttons it adds). Drawn in currentColor at 1em, so
// they take the label's colour and size; the label says what they mean.
const svg = (shapes) =>
	`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`;

export const icons = {
	live: svg('<path d="m8 6-6 6 6 6"/><path d="m16 6 6 6-6 6"/>'),
	recording: svg('<path d="M7 4.5v15L19 12z"/>'),
	edit: svg('<path d="M7 17 17 7"/><path d="M8 7h9v9"/>'),
	popOut: svg(
		'<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
	),
	popIn: svg(
		'<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/>',
	),
};
