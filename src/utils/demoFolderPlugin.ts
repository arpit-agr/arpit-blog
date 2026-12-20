import type {
	MdastPluginDefinition,
	MdastVisitorContext,
	MdxJsxFlowElement,
	MdxJsxTextElement,
} from 'satteri';
import { fileURLToPath } from 'node:url';
import { demoFolderFor } from './demoPath.ts';

type Context = Pick<MdastVisitorContext, 'fileURL' | 'setAttribute'>;

// The components that read the post's demo/ folder.
const demoComponents = new Set(['Demo', 'DemoCode']);

/**
 * Gives each <Demo> and <DemoCode> in an .mdx post the folder its demo is
 * in, worked out from the post's path (see demoFolderFor), unless it names
 * one. So a post writes <Demo title="…" />, and it works wherever the post is rendered:
 * its page, lists and feeds. Registered in astro.config.mjs.
 */
export function fillDemoFolder(node: MdxJsxFlowElement, ctx: Context) {
	if (!demoComponents.has(node.name ?? '') || !ctx.fileURL) return;
	const named = node.attributes.some(
		(attribute) =>
			attribute.type === 'mdxJsxAttribute' && attribute.name === 'demo',
	);
	if (named) return;
	const folder = demoFolderFor(fileURLToPath(ctx.fileURL));
	if (folder) ctx.setAttribute(node, 'demo', folder);
}

/**
 * A <Demo> or <DemoCode> inside a paragraph would put its figure or code
 * block in a <p>, which the browser breaks apart, so the build stops and
 * says where.
 */
export function refuseInlineDemo(node: MdxJsxTextElement, ctx: Context) {
	if (!demoComponents.has(node.name ?? '')) return;
	const where = ctx.fileURL ? fileURLToPath(ctx.fileURL) : 'an .mdx file';
	throw new Error(
		`${where}: put <${node.name}> on a line of its own, with a blank line before and after, not inside a paragraph`,
	);
}

export const demoFolderPlugin = {
	name: 'demo-folder',
	mdxJsxFlowElement: fillDemoFolder,
	mdxJsxTextElement: refuseInlineDemo,
} satisfies MdastPluginDefinition;
