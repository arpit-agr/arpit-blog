import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	byFileOrder,
	demoDir,
	demoFolderFor,
	demoKey,
	demoPath,
	penLinkFolder,
	penURL,
	readableHTML,
	recordingPath,
	supportsProperty,
	isDemoName,
	unservedFiles,
	withoutSetupLayer,
} from './demoPath.ts';

test('demoPath: a file in a post’s demo folder', () => {
	assert.deepEqual(demoPath('/src/data/notes/my-post/demo/style.css'), {
		folder: 'notes/my-post',
		name: 'style.css',
	});
});

test('demoPath: a file in a named demo folder', () => {
	assert.deepEqual(
		demoPath('/src/data/notes/my-post/demo-forced-colors/style.css'),
		{ folder: 'notes/my-post/forced-colors', name: 'style.css' },
	);
});

test('demoPath: leaves out folders that only look like demo folders', () => {
	assert.equal(demoPath('/src/data/notes/my-post/demos/style.css'), undefined);
	assert.equal(demoPath('/src/data/notes/my-post/demo-/style.css'), undefined);
	assert.equal(
		demoPath('/src/data/notes/my-post/demo-Forced_Colors/style.css'),
		undefined,
	);
});

test('demoKey and demoDir: the main demo and a named one', () => {
	assert.equal(demoKey('notes/my-post'), 'notes/my-post');
	assert.equal(demoKey('notes/my-post', 'two'), 'notes/my-post/two');
	assert.equal(demoDir('notes/my-post'), 'src/data/notes/my-post/demo/');
	assert.equal(
		demoDir('notes/my-post', 'two'),
		'src/data/notes/my-post/demo-two/',
	);
});

test('isDemoName: lowercase words joined by hyphens', () => {
	assert.ok(isDemoName('forced-colors'));
	assert.ok(isDemoName('step2'));
	assert.ok(!isDemoName('Forced colors'));
	assert.ok(!isDemoName('-two'));
	assert.ok(!isDemoName('two/three'));
	assert.ok(!isDemoName(''));
});

test('demoPath: leaves out files in subfolders and outside a demo folder', () => {
	assert.equal(demoPath('/src/data/notes/my-post/demo/img/a.png'), undefined);
	assert.equal(demoPath('/src/data/notes/my-post/index.mdx'), undefined);
});

test('byFileOrder: html, css, js first, then the rest by name', () => {
	assert.deepEqual(
		['b.svg', 'script.js', 'a.json', 'style.css', 'index.html'].sort(
			byFileOrder,
		),
		['index.html', 'style.css', 'script.js', 'a.json', 'b.svg'],
	);
});

test('demoFolderFor: a post written as a folder', () => {
	assert.equal(
		demoFolderFor('/home/me/blog/src/data/notes/my-post/index.mdx'),
		'notes/my-post',
	);
});

test('demoFolderFor: a post written as one file has no demo folder', () => {
	assert.equal(
		demoFolderFor('/home/me/blog/src/data/notes/my-post.mdx'),
		undefined,
	);
	assert.equal(
		demoFolderFor('/home/me/blog/src/data/notes/index.md'),
		undefined,
	);
});

test('recordingPath: videos and posters beside the post', () => {
	assert.deepEqual(recordingPath('/src/data/notes/my-post/recording.webm'), {
		folder: 'notes/my-post',
		kind: 'video',
		type: 'video/webm',
	});
	assert.deepEqual(recordingPath('/src/data/notes/my-post/recording.avif'), {
		folder: 'notes/my-post',
		kind: 'poster',
	});
});

test('recordingPath: a named demo’s recording', () => {
	assert.deepEqual(
		recordingPath('/src/data/notes/my-post/recording-forced-colors.mp4'),
		{ folder: 'notes/my-post/forced-colors', kind: 'video', type: 'video/mp4' },
	);
});

test('recordingPath: leaves out other files and other names', () => {
	assert.equal(
		recordingPath('/src/data/notes/my-post/recording.gif'),
		undefined,
	);
	assert.equal(recordingPath('/src/data/notes/my-post/demo.mp4'), undefined);
});

test('unservedFiles: anything but index.html, style.css and script.js', () => {
	assert.deepEqual(
		unservedFiles([
			'index.html',
			'style.css',
			'script.js',
			'logo.svg',
			'style.scss',
		]),
		['logo.svg', 'style.scss'],
	);
});

test('supportsProperty: one property and value, in parentheses or not', () => {
	assert.equal(
		supportsProperty('timeline-trigger-name: --stuck'),
		'timeline-trigger-name',
	);
	assert.equal(supportsProperty('(display: grid)'), 'display');
});

test('supportsProperty: anything else is a mistake', () => {
	assert.equal(supportsProperty('timeline-trigger-name'), undefined);
	assert.equal(supportsProperty('display: grid; color: red'), undefined);
	assert.equal(supportsProperty(''), undefined);
});

test('demoPath: leaves out CodePen’s editor settings', () => {
	assert.equal(
		demoPath('/src/data/notes/my-post/demo/prettier.config.json'),
		undefined,
	);
});

test('penLinkFolder: a demo’s .cdpn.json', () => {
	assert.equal(
		penLinkFolder('/src/data/notes/my-post/demo/.cdpn.json'),
		'notes/my-post',
	);
	assert.equal(
		penLinkFolder('/src/data/notes/my-post/demo-two/.cdpn.json'),
		'notes/my-post/two',
	);
	assert.equal(penLinkFolder('/src/data/notes/my-post/.cdpn.json'), undefined);
});

test('penURL: the Pen’s address, once the demo is pushed', () => {
	assert.equal(
		penURL({ url: 'https://codepen.io/editor/me/pen/0193' }),
		'https://codepen.io/editor/me/pen/0193',
	);
	assert.equal(penURL({ info: { title: 'Not pushed yet' } }), undefined);
	assert.equal(penURL({ url: 'javascript:alert(1)' }), undefined);
	assert.equal(penURL(null), undefined);
});

const page = (body: string) =>
	`<!doctype html>\n<html lang="en">\n\t<head>\n\t\t<title>Pen</title>\n\t</head>\n${body}\n</html>\n`;

test('readableHTML: only what is inside <body>, unindented', () => {
	assert.equal(
		readableHTML(
			page(
				'\t<body>\n\t\t<div>\n\t\t\t<button>A</button>\n\t\t</div>\n\t</body>',
			),
		),
		'<div>\n\t<button>A</button>\n</div>',
	);
});

test('readableHTML: a <body> with attributes stays around its contents', () => {
	assert.equal(
		readableHTML(
			page('\t<body class="flow">\n\t\t<p>A</p>\n\n\t\t<p>B</p>\n\t</body>'),
		),
		'<body class="flow">\n\t<p>A</p>\n\n\t<p>B</p>\n</body>',
	);
});

test('readableHTML: HTML without a <body> is left as it is', () => {
	assert.equal(readableHTML('  <p>A</p>\n'), '<p>A</p>');
});

test('withoutSetupLayer: takes out @layer setup blocks, nested braces and all', () => {
	const css = [
		'@layer setup {',
		'\tbody {',
		'\t\tmargin: 1rem;',
		'\t}',
		'',
		'\t@media (width > 40em) {',
		'\t\tbody { margin: 2rem; }',
		'\t}',
		'}',
		'',
		'button {',
		'\tborder: 2px solid transparent;',
		'}',
	].join('\n');
	assert.equal(
		withoutSetupLayer(css),
		'button {\n\tborder: 2px solid transparent;\n}',
	);
});

test('withoutSetupLayer: drops setup from @layer statements', () => {
	assert.equal(
		withoutSetupLayer('@layer setup, demo;\n\n@layer demo {\n\ta { b: c; }\n}'),
		'@layer demo;\n\n@layer demo {\n\ta { b: c; }\n}',
	);
	assert.equal(
		withoutSetupLayer('@layer setup;\n\na { b: c; }'),
		'a { b: c; }',
	);
});

test('withoutSetupLayer: leaves other layers, comments and strings alone', () => {
	const css = [
		'/* @layer setup { not code } */',
		'@layer setups {',
		'\ta::before { content: "}"; }',
		'}',
		'',
		'@layer demo {',
		'\t@layer setup {',
		'\t\ta { b: c; }',
		'\t}',
		'}',
	].join('\n');
	assert.equal(withoutSetupLayer(css), css);
});

test('withoutSetupLayer: CSS without a setup layer comes back as it is', () => {
	assert.equal(withoutSetupLayer('  a { b: c; }\n'), 'a { b: c; }');
});
