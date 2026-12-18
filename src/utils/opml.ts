/**
 * An OPML 2.0 subscription list (https://opml.org/spec2.opml), the file
 * feed readers import and export. Each feed becomes one outline of type
 * "rss": `text` and `title` are its name, `xmlUrl` the feed and `htmlUrl`
 * the site.
 */

export interface OpmlFeed {
	title: string;
	site: string;
	feed: string;
}

export interface OpmlDocument {
	title: string;
	ownerName: string;
	/** The owner's site. */
	ownerId: string;
	feeds: readonly OpmlFeed[];
}

const escapeXml = (value: string) =>
	value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');

export function opml({ title, ownerName, ownerId, feeds }: OpmlDocument) {
	const outlines = feeds.map(
		(feed) =>
			`\t\t<outline type="rss" text="${escapeXml(feed.title)}" title="${escapeXml(feed.title)}" xmlUrl="${escapeXml(feed.feed)}" htmlUrl="${escapeXml(feed.site)}"/>`,
	);
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<opml version="2.0">',
		'\t<head>',
		`\t\t<title>${escapeXml(title)}</title>`,
		`\t\t<ownerName>${escapeXml(ownerName)}</ownerName>`,
		`\t\t<ownerId>${escapeXml(ownerId)}</ownerId>`,
		'\t\t<docs>https://opml.org/spec2.opml</docs>',
		'\t</head>',
		'\t<body>',
		...outlines,
		'\t</body>',
		'</opml>',
		'',
	].join('\n');
}

/** Feeds A to Z by name, ignoring case and accents: "Šime" sorts with S. */
export function byTitle<T extends { title: string }>(feeds: readonly T[]) {
	const collator = new Intl.Collator('en', { sensitivity: 'base' });
	return [...feeds].sort((a, b) => collator.compare(a.title, b.title));
}
