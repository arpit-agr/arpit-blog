// Pagefind's quiet fallback, and how search.js says so. When a word of
// the query is in no entry, Pagefind drops letters off its end until
// what's left starts some word that is, and searches for that instead:
// "inclusive" becomes "in" (67 results), "javascrpt" becomes
// "javascr" (every "javascript"). Nothing in the results says so.
//
// So each word of the query is checked against the words the results
// matched. A word is found when a matched word starts with it (Pagefind
// matches prefixes, for searching as you type) or when Pagefind finds it
// in quotes: quoted, it still matches other forms ("learnings" finds
// "learned"), but never falls back. A word that isn't found is either
// close to a matched word ("javascrpt", "javascript"), and replaced by
// it, or missing, and left out of the search.

export type WordCheck =
	| { word: string; status: 'found' }
	| { word: string; status: 'near'; replacement: string }
	| { word: string; status: 'missing' };

/** Words as Pagefind splits them: letters and digits, any case. */
export const words = (text: string) =>
	text
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

const commonPrefix = (a: string, b: string) => {
	let i = 0;
	while (i < a.length && a[i] === b[i]) i++;
	return i;
};

/**
 * The matched word closest to `word`: the longest shared start, then the
 * most often matched. Close means it shares at least three quarters of
 * the word, and at least four letters: "javascrpt" is close to
 * "javascript", "inclusive" isn't close to "in", nor "cssxyz" to "css".
 */
function nearest(word: string, matched: readonly string[]) {
	const counts = new Map<string, number>();
	for (const m of matched) counts.set(m, (counts.get(m) ?? 0) + 1);

	let best: string | null = null;
	let bestLength = 0;
	for (const [m, count] of counts) {
		const length = commonPrefix(word, m);
		if (
			length > bestLength ||
			(length === bestLength && best && count > counts.get(best)!)
		) {
			best = m;
			bestLength = length;
		}
	}
	const close = bestLength >= Math.max(4, Math.ceil(word.length * 0.75));
	return close ? best : null;
}

/**
 * Checks each word of the query. `matched` is the text at the results'
 * match locations, as it stands in the entries ("CSS-Tricks."), and
 * `inQuotes` asks Pagefind whether a quoted word finds anything; it's
 * only asked about the words the results don't start with.
 */
export async function checkWords(
	query: string,
	matched: readonly string[],
	inQuotes: (word: string) => Promise<boolean>,
): Promise<WordCheck[]> {
	const matchedWords = matched.flatMap(words);
	return Promise.all(
		words(query).map(async (word): Promise<WordCheck> => {
			if (
				word.length < 2 ||
				matchedWords.some((m) => m.startsWith(word)) ||
				(await inQuotes(word))
			) {
				return { word, status: 'found' };
			}
			const replacement = nearest(word, matchedWords);
			return replacement
				? { word, status: 'near', replacement }
				: { word, status: 'missing' };
		}),
	);
}

// Words in nearly every entry. Pagefind has no stopwords, so "the" finds
// 105 of them: a search left with only these is no search at all. Short
// words that carry meaning ("css", "ai", "ux") aren't here.
const FILLER = new Set(
	(
		'a about an and are as at be by can do does for from how i if in is it ' +
		'its me my no not of on or so that the this to vs was what when where ' +
		'which who why will with you your'
	).split(' '),
);

/**
 * What to search for instead, or null when every word was found and the
 * query stands. Close words are swapped for their match; missing ones
 * are left out. With nothing left, or only filler ("the inclusive"),
 * it's the empty string: no matches.
 */
export function rewrite(checks: readonly WordCheck[]): string | null {
	if (checks.every((c) => c.status === 'found')) return null;
	const rest = checks.flatMap((c) =>
		c.status === 'found'
			? [c.word]
			: c.status === 'near'
				? [c.replacement]
				: [],
	);
	return rest.every((word) => FILLER.has(word)) ? '' : rest.join(' ');
}

/**
 * The query without its filler, as a search engine ignores stopwords.
 * Pagefind wants every word in every result, so "why is grid" misses
 * the grid posts that never say "why". A term with any other word in it
 * stays as typed ("grid-row", "no-js"); with nothing but filler, the
 * query stands ("how to").
 */
export function dropFiller(query: string): string {
	const kept = query
		.split(/\s+/)
		.filter((term) => !words(term).every((word) => FILLER.has(word)));
	return kept.length ? kept.join(' ') : query;
}
