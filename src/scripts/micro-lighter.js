// Code blocks come wrapped in <micro-lighter> (see astro.config.mjs). The
// element, and the grammar for each language on the page, load only when
// there is a code block to highlight.
// https://github.com/davatron5000/microlighter
if (document.querySelector('micro-lighter')) {
	import('microlighter/micro-lighter-element.js');
}
