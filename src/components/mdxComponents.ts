import Demo from '@components/Demo.astro';
import DemoCode from '@components/DemoCode.astro';

// Components every .mdx entry can use without importing them, passed to
// <Content components={…}> wherever an entry is rendered: its page
// (EntryPage.astro), lists (EntryItem.astro) and the feeds (utils/rss.ts).
// A component missing from one of those fails that page's build, saying
// the component isn't defined.
export const mdxComponents = {
	Demo,
	DemoCode,
};
