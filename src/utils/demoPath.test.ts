import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	byFileOrder,
	demoFolderFor,
	demoPath,
	penLinkFolder,
	penURL,
	recordingPath,
	supportsProperty,
	unservedFiles,
} from './demoPath.ts';

test('demoPath: a file in a post’s demo folder', () => {
	assert.deepEqual(demoPath('/src/data/notes/my-post/demo/style.css'), {
		folder: 'notes/my-post',
		name: 'style.css',
	});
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
