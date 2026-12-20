import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fillDemoFolder, refuseInlineDemo } from './demoFolderPlugin.ts';

const post = pathToFileURL('/home/me/blog/src/data/notes/my-post/index.mdx');

// A stand-in for satteri's context: records what the plugin sets.
function context(fileURL: URL | undefined = post) {
	const set: [string, unknown][] = [];
	return {
		set,
		ctx: {
			fileURL,
			setAttribute: (_node: unknown, name: string, value: unknown) => {
				set.push([name, value]);
			},
		},
	};
}

function element(name: string, attributes: string[] = []) {
	return {
		type: 'mdxJsxFlowElement',
		name,
		attributes: attributes.map((attribute) => ({
			type: 'mdxJsxAttribute',
			name: attribute,
			value: 'x',
		})),
		children: [],
	} as never;
}

test('fillDemoFolder: a <Demo> gets its post’s folder', () => {
	const { set, ctx } = context();
	fillDemoFolder(element('Demo', ['title']), ctx as never);
	assert.deepEqual(set, [['demo', 'notes/my-post']]);
});

test('fillDemoFolder: a <DemoCode> gets it too', () => {
	const { set, ctx } = context();
	fillDemoFolder(element('DemoCode', ['file']), ctx as never);
	assert.deepEqual(set, [['demo', 'notes/my-post']]);
});

test('fillDemoFolder: leaves alone a folder the post names', () => {
	const { set, ctx } = context();
	fillDemoFolder(element('Demo', ['demo', 'title']), ctx as never);
	assert.deepEqual(set, []);
});

test('fillDemoFolder: leaves alone other components and single-file posts', () => {
	const { set, ctx } = context();
	fillDemoFolder(element('Aside'), ctx as never);
	const single = context(
		pathToFileURL('/home/me/blog/src/data/notes/my-post.mdx'),
	);
	fillDemoFolder(element('Demo'), single.ctx as never);
	assert.deepEqual([...set, ...single.set], []);
});

test('refuseInlineDemo: a <Demo> or <DemoCode> inside a paragraph stops the build', () => {
	const { ctx } = context();
	assert.throws(
		() => refuseInlineDemo(element('Demo'), ctx as never),
		/my-post\/index\.mdx: put <Demo> on a line of its own/,
	);
	assert.throws(
		() => refuseInlineDemo(element('DemoCode'), ctx as never),
		/put <DemoCode> on a line of its own/,
	);
	assert.doesNotThrow(() => refuseInlineDemo(element('kbd'), ctx as never));
});
