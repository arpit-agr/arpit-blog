import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob, file } from 'astro/loaders';
import { rssSchema } from '@astrojs/rss';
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

const baseCollectionFields = {
	pubDate: timestamp,
	tags: z.array(z.string()),
	draft: z.boolean().optional(),
	// People named in the post. Optional; feeds Sources as "mentioned".
	mentions: names.optional(),
};

const notes = defineCollection({
	loader: glob({ base: './src/data/notes', pattern: '**/*.{md,mdx}' }),
	schema: rssSchema.extend(baseCollectionFields).transform((entry) => ({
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
			updatedDate: timestamp.optional(),
		})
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
			via: z.object({ url: z.url(), label: names }).optional(),
		})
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

export const collections = { notes, articles, links, books };
