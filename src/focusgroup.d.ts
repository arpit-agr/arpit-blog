// focusgroup is new HTML (Chrome and Edge 150, polyfilled elsewhere) and
// Astro's attribute types don't list it yet. Drop this file once they do.
declare namespace astroHTML.JSX {
	interface HTMLAttributes {
		focusgroup?: string | undefined | null;
	}
}
