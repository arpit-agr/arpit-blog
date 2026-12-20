/**
 * A demo's name: lowercase words joined by hyphens. A post's main demo is
 * in demo/ and has none; any more are in demo-<name>/ beside it.
 */
const demoName = '[a-z0-9]+(?:-[a-z0-9]+)*';

/**
 * A demo's key: the folder it's published under, below /demos/. It's the
 * post's folder for demo/, and that plus the name for demo-<name>/.
 *
 * ('notes/my-post') → 'notes/my-post'
 * ('notes/my-post', 'forced-colors') → 'notes/my-post/forced-colors'
 */
export function demoKey(post: string, name?: string): string {
	return name ? `${post}/${name}` : post;
}

/** The demo's folder, as a post's author sees it: for messages. */
export function demoDir(post: string, name?: string): string {
	return `src/data/${post}/${name ? `demo-${name}` : 'demo'}/`;
}

/** Whether a <Demo name="…"> could name a demo-<name>/ folder. */
export function isDemoName(name: string): boolean {
	return new RegExp(`^${demoName}$`).test(name);
}

// '/src/data/notes/my-post/demo-forced-colors/…' → its key, then the rest.
function inDemoFolder(file: string, rest: string) {
	const match = file.match(
		new RegExp(`^/src/data/(.+)/demo(?:-(${demoName}))?/(${rest})$`),
	);
	return match && { key: demoKey(match[1], match[2]), rest: match[3] };
}

/**
 * Where a demo file is published. A post keeps its demo in a `demo/` folder
 * beside it, laid out as a CodePen 2.0 Pen (index.html, style.css,
 * script.js); each file is served at /demos/<collection>/<post>/<file>, so
 * index.html loads ./style.css just as it does on CodePen. A second demo,
 * in demo-<name>/, is served at /demos/<collection>/<post>/<name>/.
 *
 * '/src/data/notes/my-post/demo/style.css'
 *   → { folder: 'notes/my-post', name: 'style.css' }
 * '/src/data/notes/my-post/demo-forced-colors/style.css'
 *   → { folder: 'notes/my-post/forced-colors', name: 'style.css' }
 *
 * Files in subfolders are left out, and so are dotfiles: the glob that feeds
 * this skips them (.codepen/pen.config.json is CodePen's, not the demo's,
 * as is cdpn's .cdpn.json). So are the files in `penSettings`.
 */
export function demoPath(
	file: string,
): { folder: string; name: string } | undefined {
	const match = inDemoFolder(file, '[^/]+');
	if (!match || penSettings.includes(match.rest)) return undefined;
	return { folder: match.key, name: match.rest };
}

/**
 * Files a Pen keeps beside its demo that configure CodePen's editor rather
 * than make up the demo: synced with the Pen, but not shown or published.
 */
const penSettings = ['prettier.config.json'];

/** The order files are shown in, as in CodePen's editor. */
const fileOrder = ['index.html', 'style.css', 'script.js'];

export function byFileOrder(a: string, b: string): number {
	const rank = (name: string) =>
		fileOrder.includes(name) ? fileOrder.indexOf(name) : fileOrder.length;
	return rank(a) - rank(b) || a.localeCompare(b);
}

/**
 * The folder a post's <Demo> reads from, worked out from the post's own
 * path, so the post needn't spell it out. Only a post written as a folder
 * (my-post/index.mdx) has one: its demo/ sits beside index.mdx.
 *
 * '/…/src/data/notes/my-post/index.mdx' → 'notes/my-post'
 */
export function demoFolderFor(postPath: string): string | undefined {
	return postPath.match(/\/src\/data\/(.+)\/index\.mdx$/)?.[1];
}

/**
 * A recording of a post's demo, for browsers that can't run it: a video
 * beside the post's index.mdx, not in demo/, so it isn't synced to CodePen.
 * A named demo's is recording-<name>. `folder` is the demo's key.
 *
 * '/src/data/notes/my-post/recording.mp4'
 *   → { folder: 'notes/my-post', kind: 'video', type: 'video/mp4' }
 * '/src/data/notes/my-post/recording-forced-colors.avif'
 *   → { folder: 'notes/my-post/forced-colors', kind: 'poster' }
 */
export function recordingPath(
	file: string,
):
	| { folder: string; kind: 'video'; type: string }
	| { folder: string; kind: 'poster' }
	| undefined {
	const match = file.match(
		new RegExp(`^/src/data/(.+)/recording(?:-(${demoName}))?\\.(\\w+)$`),
	);
	if (!match) return undefined;
	const [, post, name, extension] = match;
	const folder = demoKey(post, name);
	if (extension === 'mp4' || extension === 'webm') {
		return { folder, kind: 'video', type: `video/${extension}` };
	}
	if (['avif', 'webp', 'jpg', 'png'].includes(extension)) {
		return { folder, kind: 'poster' };
	}
	return undefined;
}

/**
 * The demo files the build publishes, each by its own route in
 * src/pages/demos/[...folder]/. Any other file would show in the code view
 * but 404 in the demo, so <Demo> refuses it: add a route for it first.
 */
export const servedFiles = ['index.html', 'style.css', 'script.js'];

export function unservedFiles(names: string[]): string[] {
	return names.filter((name) => !servedFiles.includes(name));
}

/**
 * The property a <Demo supports="…"> condition tests, or undefined if the
 * condition isn't a single `property: value` (wrapped in parentheses or
 * not). Catches a typo at build time, where CSS.supports() would just
 * return false in every browser and show everyone the fallback.
 *
 * 'timeline-trigger-name: --stuck' → 'timeline-trigger-name'
 */
export function supportsProperty(condition: string): string | undefined {
	return condition
		.trim()
		.match(/^\(?\s*(-?-?[a-z][a-z-]*)\s*:\s*[^;:()]+?\s*\)?$/)?.[1];
}

/**
 * The demo a .cdpn.json belongs to, by its key. cdpn (codepen-commander)
 * writes that file when it links a demo folder to a Pen, and keeps it as
 * the record of which Pen that is. Each demo folder is its own Pen.
 *
 * '/src/data/notes/my-post/demo/.cdpn.json' → 'notes/my-post'
 * '/src/data/notes/my-post/demo-forced-colors/.cdpn.json'
 *   → 'notes/my-post/forced-colors'
 */
export function penLinkFolder(file: string): string | undefined {
	return inDemoFolder(file, '\\.cdpn\\.json')?.key;
}

/**
 * The Pen's address from a .cdpn.json, for <Demo>'s "Edit on CodePen"
 * link. A folder that `cdpn init` set up but hasn't pushed has no address
 * yet, so it has no link.
 */
export function penURL(cdpn: unknown): string | undefined {
	const url = (cdpn as { url?: unknown } | null)?.url;
	return typeof url === 'string' && url.startsWith('https://codepen.io/')
		? url
		: undefined;
}

/**
 * The part of a demo's index.html worth reading in a <DemoCode> block:
 * what's inside <body>, without the doctype, <head> and the indentation
 * they add. A <body> with attributes (a class the CSS relies on, say) is
 * kept around its contents, so the reader still sees it. HTML without a
 * <body> is shown as it is.
 */
export function readableHTML(html: string): string {
	const body = html.match(/<body(\s[^>]*)?>([\s\S]*)<\/body>/i);
	if (!body) return html.trim();
	const [, attributes, contents] = body;
	const lines = contents.split('\n');
	const indents = lines
		.filter((line) => line.trim())
		.map((line) => line.match(/^\s*/)?.[0].length ?? 0);
	const indent = indents.length ? Math.min(...indents) : 0;
	const inner = lines
		.map((line) => line.slice(indent))
		.join('\n')
		.trim();
	if (!attributes?.trim()) return inner;
	const indented = inner
		.split('\n')
		.map((line) => (line ? `\t${line}` : line))
		.join('\n');
	return `<body${attributes}>\n${indented}\n</body>`;
}

/** The layer a demo's CSS keeps what readers needn't see in: see withoutSetupLayer. */
export const setupLayer = 'setup';

/**
 * A demo's CSS as <DemoCode> shows it: without the `@layer setup { … }`
 * blocks, which hold what the demo needs but the post isn't about (page
 * spacing, fonts, a fallback), and its sublayers (`setup.fonts`). The
 * demo still runs them. Only top-level
 * blocks are taken out, and `setup` is dropped from `@layer a, b;`
 * statements, the whole statement if it named only `setup`.
 */
export function withoutSetupLayer(css: string): string {
	let out = '';
	let depth = 0;
	let i = 0;
	const isSetup = (name: string) =>
		name === setupLayer || name.startsWith(`${setupLayer}.`);
	// Where the comment or string starting at `at` ends, or `at` if none does.
	const skip = (at: number): number => {
		if (css.startsWith('/*', at)) {
			const end = css.indexOf('*/', at + 2);
			return end === -1 ? css.length : end + 2;
		}
		const quote = css[at];
		if (quote === '"' || quote === "'") {
			let j = at + 1;
			while (j < css.length && css[j] !== quote) j += css[j] === '\\' ? 2 : 1;
			return j + 1;
		}
		return at;
	};
	// The index just past the `}` closing the block opened at `open`.
	const blockEnd = (open: number): number => {
		let level = 0;
		for (let j = open; j < css.length;) {
			const skipped = skip(j);
			if (skipped !== j) {
				j = skipped;
				continue;
			}
			if (css[j] === '{') level++;
			else if (css[j] === '}' && --level === 0) return j + 1;
			j++;
		}
		return css.length;
	};

	while (i < css.length) {
		const skipped = skip(i);
		if (skipped !== i) {
			out += css.slice(i, skipped);
			i = skipped;
			continue;
		}
		const char = css[i];
		if (depth === 0 && /^@layer\s/.test(css.slice(i, i + 7))) {
			const header = css.slice(i).match(/^@layer\s+([^{;]*)([{;])/);
			if (header) {
				const names = header[1].split(',').map((name) => name.trim());
				const headerEnd = i + header[0].length;
				if (header[2] === '{') {
					if (names.length === 1 && isSetup(names[0])) {
						i = blockEnd(headerEnd - 1);
						continue;
					}
				} else if (names.some(isSetup)) {
					const kept = names.filter((name) => !isSetup(name));
					if (kept.length) out += `@layer ${kept.join(', ')};`;
					i = headerEnd;
					continue;
				}
			}
		}
		if (char === '{') depth++;
		else if (char === '}') depth--;
		out += char;
		i++;
	}
	// What was taken out leaves blank lines: keep at most one between rules.
	return out.replace(/\n[ \t]*(?:\n[ \t]*)+\n/g, '\n\n').trim();
}
