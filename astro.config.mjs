// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import pagefind from 'astro-pagefind';
import htmlMinifierNext from 'astro-html-minifier-next';
import { demoFolderPlugin } from './src/utils/demoFolderPlugin.ts';

// Wraps each code block in <micro-lighter controls="copy">, which highlights
// it and adds a copy button once src/scripts/micro-lighter.js loads it.
// The pre is what scrolls, so it takes focus: the arrow keys only scroll the
// focused element (Shiki used to add this).
// Pagefind skips code blocks: as search text they matched prose queries
// by accident and filled excerpts with code. Inline code still counts.
/** @type {import('satteri').HastPluginDefinition} */
const microLighter = {
	name: 'micro-lighter',
	element: {
		filter: ['pre'],
		visit(node, ctx) {
			const hasCode = node.children.some(
				(child) => child.type === 'element' && child.tagName === 'code',
			);
			if (!hasCode) return;

			ctx.setProperty(node, 'tabIndex', 0);
			ctx.wrapNode(node, {
				type: 'element',
				tagName: 'micro-lighter',
				properties: { controls: 'copy', 'data-pagefind-ignore': 'all' },
				children: [],
			});
		},
	},
};

// https://astro.build/config
export default defineConfig({
	site: 'https://arpit.blog',
	fonts: [
		{
			provider: fontProviders.local(),
			name: 'Figtree',
			cssVariable: '--font-sans-serif',
			fallbacks: ['sans-serif'],
			options: {
				variants: [
					{
						src: ['./src/fonts/Figtree-VariableFont_wght-subset.woff2'],
						weight: '300 900',
						style: 'normal',
						display: 'swap',
					},
				],
			},
		},
	],
	markdown: {
		// Code is highlighted in the browser by <micro-lighter>, not at build time.
		syntaxHighlight: false,
		processor: satteri({
			// Fills in <Demo>'s folder (src/utils/demoFolderPlugin.ts).
			mdastPlugins: [demoFolderPlugin],
			hastPlugins: [microLighter],
		}),
	},
	integrations: [
		mdx(),
		pagefind(),
		htmlMinifierNext({
			caseSensitive: true,
			// Off: it treats any `controls` as the boolean media attribute, and
			// would strip <micro-lighter controls="copy"> down to `controls`.
			collapseBooleanAttributes: false,
			collapseWhitespace: true,
			continueOnMinifyError: false,
			keepClosingSlash: false,
			preventAttributesEscaping: true,
			removeComments: true,
			removeScriptTypeAttributes: true,
			removeStyleLinkTypeAttributes: true,
			useShortDoctype: true,
		}),
	],
	vite: {
		// Pre-bundling would move micro-lighter away from the grammar files it
		// imports by relative path (./grammars/css.js), so serve it as is.
		optimizeDeps: {
			exclude: ['microlighter'],
		},
		build: {
			// Vite leaves dynamic imports in node_modules alone, so micro-lighter's
			// grammars would not be emitted. Let it handle that one package.
			dynamicImportVarsOptions: {
				exclude: [/node_modules\/(?!microlighter\/)/],
			},
			rolldownOptions: {
				external: ['/pagefind/pagefind.js'],
			},
		},
	},
	trailingSlash: 'always',
});
