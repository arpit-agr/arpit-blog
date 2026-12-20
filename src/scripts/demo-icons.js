// Icons for the Live / Recording buttons demo-embed.js adds to <Demo>'s
// toolbar. Drawn in currentColor at 1em, so they take the label's colour
// and size; the label says what they mean.
const svg = (shapes) =>
	`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`;

export const icons = {
	live: svg('<path d="m8 6-6 6 6 6"/><path d="m16 6 6 6-6 6"/>'),
	recording: svg('<path d="M7 4.5v15L19 12z"/>'),
};
