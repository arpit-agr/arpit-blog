import { loadAllEntries } from '@utils/loadAllEntries';
import { listedTopics, type Topic } from '@utils/topics';

// The site's topics: tags on enough published entries (see
// MIN_TOPIC_ENTRIES). Loaded once per build, as entry footers and the
// sidebar ask on every page.

let cached: Promise<Topic[]> | undefined;

export function getTopics(): Promise<Topic[]> {
	cached ??= loadAllEntries().then(listedTopics);
	return cached;
}
