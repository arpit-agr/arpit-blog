/**
 * "Linked from": which of the site's own entries link to each entry.
 *
 * Finds Markdown links and `href` attributes to `/notes/`, `/links/` or
 * `/articles/`, relative or on arpit.blog, ignoring any `#fragment` or
 * `?query`. Pure, so it runs in Node as well as Astro.
 */

const OWN_LINK =
	/(?:\]\(<?|href=["'])((?:https?:\/\/(?:www\.)?arpit\.blog)?\/(?:notes|links|articles)\/[^)\s>"'#?]+)/g;

/** `/notes/2026/02/rollback-css/` from any spelling of a link to it. */
function toPath(url: string): string {
	return url
		.replace(/^https?:\/\/(?:www\.)?arpit\.blog/, '')
		.replace(/\/?$/, '/');
}

/**
 * Maps each linked entry's URL to the entries that link to it, in the order
 * given (pass them newest first). An entry never lists itself, and each
 * linking entry is listed once however often it links.
 */
export function deriveBacklinks<E extends { url: string; body: string }>(
	entries: readonly E[],
): Map<string, E[]> {
	const byUrl = new Map(entries.map((entry) => [entry.url, entry]));
	const backlinks = new Map<string, E[]>();
	for (const entry of entries) {
		for (const [, url] of entry.body.matchAll(OWN_LINK)) {
			const target = byUrl.get(toPath(url));
			if (!target || target === entry) continue;
			const list = backlinks.get(target.url) ?? [];
			if (!list.includes(entry)) backlinks.set(target.url, [...list, entry]);
		}
	}
	return backlinks;
}
