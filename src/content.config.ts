import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob, file } from 'astro/loaders';
import { rssSchema } from '@astrojs/rss';
import tagList from './data/tags.json';
/* https://github.com/withastro/astro/blob/main/packages/astro-rss/src/schema.ts */

// Quoted, with seconds and an offset: '2025-02-05T09:00:00+05:30'.
// Output is a Date because Astro's content cache and @astrojs/rss need one.
const timestamp = z.iso
	.datetime({
		offset: true,
		precision: 0,
		error: "Use a quoted timestamp like '2025-02-05T09:00:00+05:30'",
	})
	.pipe(z.coerce.date());

// A person's name, or a list of names: 'Jim Nielsen' or ['Jeremy Wagner', 'Rachel Andrew'].
// Output is always a list.
const names = z
	.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)], {
		error: "Use a quoted name like 'Jim Nielsen', or a list of quoted names",
	})
	.transform((value) => (typeof value === 'string' ? [value] : value));

// A tag from src/data/tags.json, which also keeps them lowercase words
// joined by hyphens (src/lint/content.test.ts checks it).
const knownTags = new Set(tagList.tags);
const tag = z.string().refine((value) => knownTags.has(value), {
	error: (issue) =>
		`'${issue.input}' isn't a known tag. Use one from src/data/tags.json, or add it there first`,
});

// Collections are .strict(): an unknown or misspelt key fails the build
// instead of being dropped without a word.
const baseCollectionFields = {
	pubDate: timestamp,
	// When the text last changed in a way a reader would notice, not a typo
	// or formatting fix. Shown on the entry's own page.
	updatedDate: timestamp.optional(),
	tags: z
		.array(tag)
		.min(1)
		.refine((tags) => new Set(tags).size === tags.length, {
			error: 'Each tag once: this entry lists a tag twice',
		}),
	draft: z.boolean().optional(),
	// People named in the post. Optional; feeds Sources as "mentioned".
	mentions: names.optional(),
	// Where the entry was posted, for its "Reply on…" links. Written by
	// netlify/functions/post-to-socials.mts; add one by hand for a post it
	// didn't make, and it won't post there again.
	syndication: z
		.object({
			mastodon: z.url({ protocol: /^https$/ }).optional(),
			bluesky: z.url({ protocol: /^https$/ }).optional(),
		})
		.strict()
		.optional(),
};

const notes = defineCollection({
	loader: glob({ base: './src/data/notes', pattern: '**/*.{md,mdx}' }),
	schema: rssSchema
		.extend(baseCollectionFields)
		.strict()
		.transform((entry) => ({
			...entry,
			categories: entry.tags ?? [],
		})),
});

const articles = defineCollection({
	loader: glob({ base: './src/data/articles', pattern: '**/*.{md,mdx}' }),
	schema: rssSchema
		.extend({
			...baseCollectionFields,
			title: z.string(),
			// Only why-is-grid-row-1--1-not-working has one; nothing renders it yet.
			summary: z.string().optional(),
		})
		.strict()
		.transform((entry) => ({
			...entry,
			categories: entry.tags ?? [],
		})),
});

const links = defineCollection({
	loader: glob({ base: './src/data/links', pattern: '**/*.{md,mdx}' }),
	schema: rssSchema
		.extend({
			...baseCollectionFields,
			title: z.string(),
			link: z.string(),
			// Who made the linked piece. Feeds Sources as "linked".
			byline: names.optional(),
			// Who sent me to the linked piece. Feeds Sources as "sent me".
			// label: the name or names of whoever wrote what sent me.
			via: z.object({ url: z.url(), label: names }).strict().optional(),
		})
		.strict()
		.transform((entry) => ({
			...entry,
			categories: entry.tags ?? [],
		})),
});

// The book tags the library filter offers: what a book is about, not its
// form (see `form`). A new tag goes here first, so a typo or a casing
// variant fails the build instead of becoming a stray filter. A tag is
// kept only while two books or more carry it; a book may have none. The
// gallery also leaves out any tag on fewer than two books on its page.
const bookTags = [
	'Arts',
	'Biography',
	'Caste',
	'Classics',
	'Comics',
	'Design',
	'Dystopia',
	'History',
	'Humour',
	'India',
	'Journalism',
	'Law',
	'Memoir',
	'Politics',
	'Science',
	'Speculative fiction',
	'Web',
] as const;

const books = defineCollection({
	loader: file('src/data/books.json'),
	schema: z.object({
		id: z.string(),
		title: z.string(),
		subtitle: z.string().optional(),
		author: z.string(),
		cover: z.string(),
		form: z.enum(['fiction', 'non-fiction', 'poetry']),
		tags: z.array(z.enum(bookTags)),
		status: z.enum(['unread', 'read', 'reading']).default('unread'),
		dominantColor: z.string(),
	}),
});

// The feeds I follow in Reeder, for /blogroll/ and /blogroll.opml. `site`
// is the page a reader visits, `feed` what a feed reader subscribes to.
const blogroll = defineCollection({
	loader: file('src/data/blogroll.json'),
	schema: z
		.object({
			id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
			title: z.string().trim().min(1),
			site: z.url({ protocol: /^https$/ }),
			feed: z.url({ protocol: /^https$/ }),
		})
		.strict(),
});

export const collections = { notes, articles, links, books, blogroll };
