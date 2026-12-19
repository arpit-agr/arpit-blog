import {
	byFileOrder,
	demoPath,
	penLinkFolder,
	penURL,
	recordingPath,
	supportsProperty,
	servedFiles,
	unservedFiles,
} from '@utils/demoPath';

// Every demo file, as text. Dotfiles are left out by the glob.
const raw = import.meta.glob<string>('/src/data/**/demo/*', {
	query: '?raw',
	import: 'default',
	eager: true,
});

export interface DemoFile {
	folder: string;
	name: string;
	code: string;
}

export const demoFiles: DemoFile[] = Object.entries(raw).flatMap(
	([file, code]) => {
		const path = demoPath(file);
		return path ? [{ ...path, code }] : [];
	},
);

/** A post's demo files, in CodePen's order. See `@utils/demoPath`. */
export function getDemo(folder: string): DemoFile[] {
	return demoFiles
		.filter((file) => file.folder === folder)
		.sort((a, b) => byFileOrder(a.name, b.name));
}

/**
 * A route that publishes one of a demo's files for every demo that has it.
 * Each file has its own route (src/pages/demos/[...folder]/), its name
 * spelt out, so trailingSlash: 'always' leaves the URL alone: a route with
 * the name as a parameter got a slash added in development.
 */
export function demoFileRoute(name: string, contentType: string) {
	return {
		getStaticPaths: () =>
			demoFiles
				.filter((file) => file.name === name)
				.map(({ folder, code }) => ({ params: { folder }, props: { code } })),
		GET: ({ props }: { props: { code: string } }) =>
			new Response(props.code, {
				headers: { 'Content-Type': `${contentType}; charset=utf-8` },
			}),
	};
}

// The Pen each demo is synced to, from the .cdpn.json cdpn keeps in
// demo/ (see `@utils/demoPath`): the "Edit on CodePen" link.
const cdpnFiles = import.meta.glob<unknown>('/src/data/**/demo/.cdpn.json', {
	import: 'default',
	eager: true,
	// Vite's glob skips dotfiles without this.
	exhaustive: true,
});
const penLinks = new Map(
	Object.entries(cdpnFiles).flatMap(([file, cdpn]) => {
		const folder = penLinkFolder(file);
		const url = penURL(cdpn);
		return folder && url ? [[folder, url] as const] : [];
	}),
);

// Recordings, as URLs the build emits (hashed, under /_astro/).
const recordingURLs = import.meta.glob<string>(
	'/src/data/**/recording.{mp4,webm,avif,webp,jpg,png}',
	{ query: '?url', import: 'default', eager: true },
);

export interface Recording {
	// WebM first: a browser plays the first source it can.
	sources: { src: string; type: string }[];
	poster?: string;
}

/** A post's recording of its demo, if it has one. See `@utils/demoPath`. */
export function getRecording(folder: string): Recording | undefined {
	const sources: Recording['sources'] = [];
	let poster: string | undefined;
	for (const [file, src] of Object.entries(recordingURLs)) {
		const path = recordingPath(file);
		if (path?.folder !== folder) continue;
		if (path.kind === 'poster') poster = src;
		else sources.push({ src, type: path.type });
	}
	sources.sort((a, b) => b.type.localeCompare(a.type));
	return sources.length ? { sources, poster } : undefined;
}

const languages: Record<string, string> = {
	html: 'html',
	css: 'css',
	js: 'javascript',
};

export interface DemoProps {
	// The post's folder under src/data, e.g. 'notes/my-post'. Filled in from
	// the post's path by the demo-folder plugin (astro.config.mjs), so posts
	// leave it out.
	demo?: string;
	title: string;
	// The iframe's height, as a CSS length.
	height?: string;
	// A CSS.supports() condition the demo needs, as `property: value`.
	// Browsers without it get a notice, and the recording if there is one.
	supports?: string;
}

/**
 * Everything <Demo> and <FeedDemo> show, checked: the build stops on a
 * demo that wouldn't work, rather than publishing it half-broken.
 */
export function loadDemo(props: DemoProps) {
	const { demo, title, supports } = props;
	if ('pen' in props) {
		throw new Error(
			`<Demo title="${title}">: drop pen="…": the CodePen link comes from demo/.cdpn.json, which cdpn writes when it links the demo to its Pen`,
		);
	}
	if (!demo) {
		throw new Error(
			`<Demo title="${title}">: write the post as a folder, my-post/index.mdx, with the demo in my-post/demo/`,
		);
	}
	const files = getDemo(demo);
	if (!files.some((file) => file.name === 'index.html')) {
		throw new Error(`<Demo>: no src/data/${demo}/demo/index.html`);
	}
	const unserved = unservedFiles(files.map((file) => file.name));
	if (unserved.length) {
		throw new Error(
			`<Demo>: src/data/${demo}/demo/ has ${unserved.join(', ')}, which the build doesn't publish. Only ${servedFiles.join(', ')} are served (src/pages/demos/[...folder]/).`,
		);
	}
	const property = supports && supportsProperty(supports);
	if (supports && !property) {
		throw new Error(
			`<Demo supports="${supports}">: write one condition as \`property: value\`, e.g. "display: grid"`,
		);
	}
	return {
		src: `/demos/${demo}/index.html`,
		// Empty files (CodePen makes script.js whether or not it's used) aren't shown.
		files: files
			.filter((file) => file.code.trim())
			.map((file) => ({
				name: file.name,
				code: file.code.trim(),
				language: languages[file.name.split('.').pop() ?? ''] ?? 'plaintext',
			})),
		recording: getRecording(demo),
		pen: penLinks.get(demo),
		property: property || undefined,
	};
}
