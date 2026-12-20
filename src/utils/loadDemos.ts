import {
	byFileOrder,
	demoDir,
	demoKey,
	isDemoName,
	demoPath,
	penLinkFolder,
	penURL,
	readableHTML,
	setupLayer,
	withoutSetupLayer,
	recordingPath,
	supportsProperty,
	servedFiles,
	unservedFiles,
} from '@utils/demoPath';

// Every demo file, as text: demo/ and demo-<name>/ (see `@utils/demoPath`).
// Dotfiles are left out by the glob.
const raw = import.meta.glob<string>(
	['/src/data/**/demo/*', '/src/data/**/demo-*/*'],
	{
		query: '?raw',
		import: 'default',
		eager: true,
	},
);

export interface DemoFile {
	// The demo's key, see demoKey.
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
const cdpnFiles = import.meta.glob<unknown>(
	['/src/data/**/demo/.cdpn.json', '/src/data/**/demo-*/.cdpn.json'],
	{
		import: 'default',
		eager: true,
		// Vite's glob skips dotfiles without this.
		exhaustive: true,
	},
);
const penLinks = new Map(
	Object.entries(cdpnFiles).flatMap(([file, cdpn]) => {
		const folder = penLinkFolder(file);
		const url = penURL(cdpn);
		return folder && url ? [[folder, url] as const] : [];
	}),
);

// Recordings, as URLs the build emits (hashed, under /_astro/).
const recordingURLs = import.meta.glob<string>(
	[
		'/src/data/**/recording.{mp4,webm,avif,webp,jpg,png}',
		'/src/data/**/recording-*.{mp4,webm,avif,webp,jpg,png}',
	],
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
	// Which of the post's demos: leave it out for demo/, or give the <name>
	// of a demo-<name>/ folder beside it.
	name?: string;
	title: string;
	// The iframe's height, as a CSS length.
	height?: string;
	// A CSS.supports() condition the demo needs, as `property: value`.
	// Browsers without it start on the recording, if there is one.
	supports?: string;
}

/**
 * Everything <Demo> and <FeedDemo> show, checked: the build stops on a
 * demo that wouldn't work, rather than publishing it half-broken.
 */
export function loadDemo(props: DemoProps) {
	const { demo, name, title, supports } = props;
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
	const key = findDemo('<Demo>', demo, name);
	const files = getDemo(key);
	if (!files.some((file) => file.name === 'index.html')) {
		throw new Error(`<Demo>: no ${demoDir(demo, name)}index.html`);
	}
	const unserved = unservedFiles(files.map((file) => file.name));
	if (unserved.length) {
		throw new Error(
			`<Demo>: ${demoDir(demo, name)} has ${unserved.join(', ')}, which the build doesn't publish. Only ${servedFiles.join(', ')} are served (src/pages/demos/[...folder]/).`,
		);
	}
	// Caught here: CSS.supports() would just return false on a typo.
	if (supports && !supportsProperty(supports)) {
		throw new Error(
			`<Demo supports="${supports}">: write one condition as \`property: value\`, e.g. "display: grid"`,
		);
	}
	return {
		src: `/demos/${key}/index.html`,
		recording: getRecording(key),
		pen: penLinks.get(key),
	};
}

// index.html shows its <body>, and CSS leaves out its setup layer.
function readable(file: string, code: string): string {
	if (file === 'index.html') return readableHTML(code);
	if (file.endsWith('.css')) return withoutSetupLayer(code);
	return code.trim();
}

/**
 * The key of the demo a component names, once it's checked that the
 * post has it: the build stops on a name with no folder, and says which
 * demos the post does have.
 */
function findDemo(component: string, post: string, name?: string): string {
	if (name !== undefined && !isDemoName(name)) {
		throw new Error(
			`${component} name="${name}": a demo's name is lowercase words joined by hyphens, as in its folder, demo-forced-colors/`,
		);
	}
	const key = demoKey(post, name);
	if (demoFiles.some((file) => file.folder === key)) return key;
	const folders = [
		...new Set(
			demoFiles.flatMap(({ folder }) => {
				if (folder === post) return ['demo/'];
				const rest = folder.startsWith(`${post}/`)
					? folder.slice(post.length + 1)
					: '';
				return rest && !rest.includes('/') ? [`demo-${rest}/`] : [];
			}),
		),
	];
	throw new Error(
		`${component}: no ${demoDir(post, name)}. Beside src/data/${post}/index.mdx: ${folders.join(', ') || 'no demo folders'}.`,
	);
}

export interface DemoCodeProps {
	// Filled in like <Demo>'s, by the demo-folder plugin.
	demo?: string;
	// Which of the post's demos, as for <Demo>.
	name?: string;
	// A file in the post's demo/ folder, e.g. 'style.css'.
	file: string;
}

/**
 * One of a demo's files, for <DemoCode>: the build stops if the post
 * names a file its demo doesn't have, or an empty one.
 */
export function loadDemoFile({ demo, name, file }: DemoCodeProps) {
	if (!demo) {
		throw new Error(
			`<DemoCode file="${file}">: write the post as a folder, my-post/index.mdx, with the demo in my-post/demo/`,
		);
	}
	const files = getDemo(findDemo(`<DemoCode file="${file}">`, demo, name));
	const found = files.find((candidate) => candidate.name === file);
	if (!found?.code.trim()) {
		const names = files
			.filter((candidate) => candidate.code.trim())
			.map((candidate) => candidate.name);
		const problem = found ? `${file} is empty` : `there's no ${file}`;
		throw new Error(
			`<DemoCode file="${file}">: in ${demoDir(demo, name)}, ${problem}. Files with code: ${names.join(', ') || 'none'}.`,
		);
	}
	// What readers needn't see is left out; the demo itself is served whole.
	const code = readable(file, found.code);
	if (!code) {
		throw new Error(
			`<DemoCode file="${file}">: everything in ${demoDir(demo, name)}${file} is in @layer ${setupLayer}, which <DemoCode> leaves out, so there's nothing to show`,
		);
	}
	return {
		code,
		language: languages[file.split('.').pop() ?? ''] ?? 'plaintext',
	};
}
