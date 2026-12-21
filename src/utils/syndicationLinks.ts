/**
 * Where an entry was posted on Mastodon and Bluesky, kept in its own front
 * matter under `syndication`, for its "Reply on…" links.
 *
 * netlify/functions/post-to-socials.mts writes it there just after posting,
 * by committing the change to GitHub, so a link is recorded once, when the
 * post is made, and never has to be looked for again. A post written by hand
 * is added by hand, and the function then leaves that network alone.
 */

export interface SyndicationLinks {
	mastodon?: string;
	bluesky?: string;
}

const NETWORKS = ['mastodon', 'bluesky'] as const;

/** A YAML single-quoted string, as the rest of the front matter is written. */
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * The entry's source with `links` as its front matter's `syndication`,
 * replacing any there. The rest of the file is left exactly as it was.
 */
export function withSyndication(source: string, links: SyndicationLinks): string {
	const match = source.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
	if (!match) throw new Error('The entry has no front matter');
	const present = NETWORKS.filter((network) => links[network]);
	if (!present.length) return source;

	const lines = match[1].split('\n');
	const block = [
		'syndication:',
		...present.map((network) => `  ${network}: ${quote(links[network]!)}`),
	];
	const start = lines.indexOf('syndication:');
	if (start === -1) {
		lines.push(...block);
	} else {
		let end = start + 1;
		while (end < lines.length && /^\s+\S/.test(lines[end])) end++;
		lines.splice(start, end - start, ...block);
	}
	const frontMatter = `---\n${lines.join('\n')}\n---`;
	return frontMatter + source.slice(match[0].trimEnd().length);
}
