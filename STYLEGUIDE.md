# Style Guide

- Add a period to the end of a bullet point if it contains a sentence
- All tags in quotes in lowercase with no spaces and with words separated by hyphens
- Tags are topics only. Don't tag people: credit them with `byline` (who made a linked piece), `via` (who sent me to it) or `mentions` (who I name in the post). Names in the text aren't picked up, so add `mentions` for anyone you want credited.
- Give each entry one broad tag (`css`, `html`, `accessibility`, `ai`) and one or two specific ones (`inheritance`, `keyboard-navigation`, `lazy-loading`). Pick them by asking what someone would search to find the entry, not what fits. Reuse an existing tag before making a new one, and only make one if a second entry would fit it too: a tag on one entry connects nothing. Format tags (`til`, `video`, `course`, `resource`, `conference`) come on top of these, never instead of them.
- `byline` and `via` name people, never publications: people write for publications. A `via` label names who wrote what sent me, even on a publication's site (Chris Coyier on Frontend Masters): one name, or a list for co-authors. When a piece names no author, leave `byline` out; when what sent me names no author, leave `via` out.
- Grab the title for each link entry from the head, then remove the site's name and everything that only identifies the site: separators and suffixes such as " - Jim Nielsen’s Blog", " | MDN", " - YouTube", and prefixes such as "Adactio: Journal—". Keep the piece's own wording and capitalisation, including anything that belongs to its title (for example "with Nic Chan" in a talk title). The link's domain still identifies the site, and the exact title still lets someone search for the piece if the link breaks.
- A note has no title: its first sentence names it in search, the browser tab and lists, cut at about 90 characters. Open with a sentence that says what the note is about, not only a lead-in to a quote such as "Ana Tudor wrote on Mastodon:".
- Apostrophe’s should be trimmed from file names. (for eg. input: "apostrophe’s should be trimmed", output: "apostrophes-should-be-trimmed")

## Semantics

- Use the <i> to mark text that is in an alternate tone or mood, such as foreign words, thoughts, technical terms, taxonomical designations.
- Use <em> to indicate stress emphasis.
- Use <strong> to indicate importance, seriousness, or urgency.
- Use <mark> to indicate relevance.
- Use <cite> to mark up the name of a work, such as a book, play, or song.
- Use <dfn> to mark up the defining instance of a term.

## Astro Frontmatter Order

1. Type imports
2. Regular imports (components, assets, constants, etc.)
3. Interface Props
4. Extract props
5. Other local constants or functions
