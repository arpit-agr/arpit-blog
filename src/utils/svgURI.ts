/** An SVG as a data URI, to go in a stylesheet's url('…'). */
export const svgURI = (svg: string) =>
	`data:image/svg+xml,${encodeURIComponent(svg).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))}`;
