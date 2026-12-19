/**
 * Where a demo file is published. A post keeps its demo in a `demo/` folder
 * beside it, laid out as a CodePen 2.0 Pen (index.html, style.css,
 * script.js); each file is served at /demos/<collection>/<post>/<file>, so
 * index.html loads ./style.css just as it does on CodePen.
 *
 * '/src/data/notes/my-post/demo/style.css'
 *   → { folder: 'notes/my-post', name: 'style.css' }
 *
 * Files in subfolders are left out, and so are dotfiles: the glob that feeds
 * this skips them (.codepen/pen.config.json is CodePen's, not the demo's,
 * as is cdpn's .cdpn.json). So are the files in `penSettings`.
 */
export function demoPath(
	file: string,
): { folder: string; name: string } | undefined {
	const match = file.match(/^\/src\/data\/(.+)\/demo\/([^/]+)$/);
	if (!match || penSettings.includes(match[2])) return undefined;
	return { folder: match[1], name: match[2] };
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
 *
 * '/src/data/notes/my-post/recording.mp4'
 *   → { folder: 'notes/my-post', kind: 'video', type: 'video/mp4' }
 * '/src/data/notes/my-post/recording.avif'
 *   → { folder: 'notes/my-post', kind: 'poster' }
 */
export function recordingPath(
	file: string,
):
	| { folder: string; kind: 'video'; type: string }
	| { folder: string; kind: 'poster' }
	| undefined {
	const match = file.match(/^\/src\/data\/(.+)\/recording\.(\w+)$/);
	if (!match) return undefined;
	const [, folder, extension] = match;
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
 * The post a demo's .cdpn.json belongs to. cdpn (codepen-commander) writes
 * that file when it links demo/ to a Pen, and keeps it as the record of
 * which Pen that is.
 *
 * '/src/data/notes/my-post/demo/.cdpn.json' → 'notes/my-post'
 */
export function penLinkFolder(file: string): string | undefined {
	return file.match(/^\/src\/data\/(.+)\/demo\/\.cdpn\.json$/)?.[1];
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
