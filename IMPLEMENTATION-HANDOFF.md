# Implementation handoff: arpit.blog redesign (Direction B2)

Prepared 7 December 2026, at the end of the design exploration. This is the primary context for the session that implements the redesign in the Astro app.

**Ground rules for the implementing session**

- Design exploration is finished. Don't produce new visual directions. Engineering problems found during implementation should be solved in the spirit of the references below. Anything that would change what readers see or how Arpit publishes goes in [§7](#7-known-risks-and-unresolved-questions) as a question, not a silent decision.
- Work on a branch. Don't commit to `main`, merge or deploy without Arpit's approval. Use a Netlify deploy preview for review.
- Every existing public URL must keep working (see [§4](#4-existing-functionality-to-preserve)).
- The prototypes are static-site generators written for exploration (`build.mjs` + `site.css`), not Astro code. Port their behaviour, markup and design intent into the existing Astro app and CSS architecture. Don't copy them in wholesale.
- Arpit publishes mostly from his phone, through GitHub's web editor: 186 of 231 content commits, one file per commit. Every new frontmatter field must stay optional, and a post with none of them must build.

Legend used below: **Settled** = decided by Arpit, or proposed and accepted without objection. **Open** = needs Arpit. **Recommendation** = Claude's proposal that hasn't been explicitly confirmed.

---

## 1. Final design direction

**Direction B2, second iteration**: a personal log that names its sources. Content comes first and metadata follows in footers and brackets. Banner, tagline, navigation, day headings, text and footers share one left edge, and nothing is framed or centred. The sidebar is a quiet index for exploring. Marigold is used as a system, not decoration.

### Authoritative references

| Part of the design | Authoritative reference | Notes |
|---|---|---|
| Overall look: palette, type, spacing, one left edge, masthead, feeds, day headings, entry presentation, article/note/link pages, collection page | `explorations/direction-b2/site.css`, `explorations/direction-b2/build.mjs`, output in `explorations/direction-b2/out/` (`index.html`, `notes-*.html`, `links-*.html`, `articles-*.html`, `collection-how-css-decides.html`) | The B2 *Sources* pages and sidebar in this folder are **superseded** (see next rows). |
| Sources index and individual source pages, entry credits (`by` / `via` / `mentions`), sidebar contents and order, Topics page, person-tag handling | `explorations/direction-b2-sources/` (`build.mjs`, `site.css`, `out/sources.html`, `out/source-*.html`, `out/topics.html`, `data/frontmatter-edits.json`) | Latest and authoritative for everything Sources-related. Same visual language as B2. |
| Search page and header search form | `explorations/direction-b2-ia/search.js` and the search section of `explorations/direction-b2-ia/build.mjs` (also copied into `direction-b2-sources/`) | Adapted from live `src/scripts/search.js`; tested against a real Pagefind index. |
| Decision records (read these, don't reimplement them) | `explorations/direction-b2/index.html` (B2 evaluation), `explorations/direction-b2-ia/index.html` (IA decisions: sources model, tag reconciliation, sidebar, search), `explorations/direction-b2-sources/index.html` (Sources comparison and counts), `explorations/validation/report.html` (earlier validation: accessibility checks, the case against automatic title cleaning) | |
| **Not references** | `explorations/creative-direction/`, `explorations/direction-b/` (first B), `explorations/comparison/`, `explorations/validation/` prototype visuals, `explorations/direction-b2/data/people.json` and `publications.json` | Kept for history. The hand-kept people/publications lists were rejected. |

To view prototypes, serve `explorations/` over HTTP (search needs it):

```bash
cd explorations && python3 -m http.server 8765
```

Rebuild a prototype from the repo root:

```bash
node explorations/direction-b2-sources/build.mjs && node_modules/.bin/pagefind --site explorations/direction-b2-sources/out
```

The screenshots in `explorations/direction-b2-sources/shots/` were rendered in **dark mode**; those in `direction-b2/shots/` are light.

### What to carry forward from B2 (precisely)

- **Palette.** From `explorations/direction-b2/site.css` `:root`. Contrast was measured with the WCAG formula on 7 Dec 2026:

  | Role | Light | Contrast | Dark | Contrast |
  |---|---|---|---|---|
  | Paper | `#ffffff` | — | `#151515` | — |
  | Ink | `#1b2130` | 16.07:1 | `#eceae6` | 15.2:1 |
  | Soft text | `#596172` | 6.22:1 | `#aaa7a1` | 7.61:1 |
  | Link | `#2c4b85` | 8.56:1 | `#9cb8ee` | 9.13:1 |
  | Visited | `#8a5a00` | 5.93:1 | `#e6b65c` | 9.75:1 |

  Marigold `#ffb800` is reserved for the banner, the current nav item, day-heading ticks, collection step numbers, source bars and the rule under the masthead. It is **1.73:1 on white**, so it must never be the only carrier of meaning, and never text.
- **Type.** Figtree, the existing local variable subset. Hierarchy comes from weight more than size. Footers and brackets are one step smaller than body text. Article titles are heavier and tighter.
- **Layout.** Text column about 38rem (about 68 characters), sidebar 15rem. Below 56rem the sidebar follows the content after a marigold rule. There are no boxes except code blocks.
- **Day headings.** Small bold date headings (`h2`) over a plain log, each with a square marigold tick.
- **Brackets.** The source domain in brackets after a link title.
- **Entry footers.** In the order time / credits / collection / topics.

### Rejected along the way (don't reintroduce)

| Rejected | Why |
|---|---|
| A "Margins" side column for entry metadata | Only 13% of pages had new information to put in it. See the validation report. |
| Sizing entries by length | Note and article lengths overlap (notes 30–265 words, articles 177–611). |
| Automatic rule-based link-title cleaning as a permanent mechanism | It got about 40 of 67 right, and invisible rules eventually strip real words. Titles were edited once in frontmatter instead. |
| Hand-kept `people.json` / `publications.json` | 8 of 10 recent links were to new sites, so the lists would need a line for almost every link. Replaced by derivation ([§3](#3-content-model)). |
| A People link or Sources link in the main navigation | Sources is reached from the sidebar and from entry credits. |
| A TIL badge | 15 of 16 `til` posts already open with "Today I learned". |
| A library subdomain | It would cut the link between books and the people Arpit cites. |
| A Sources link in the footer | Decided 7 Dec 2026. |
| A manual publication-name mapping (e.g. "MDN") | Decided 7 Dec 2026: domains are acceptable. |

---

## 2. Design decisions

### Banner and tagline — Settled

- Inline the SVG from `src/images/banner.svg` with `viewBox="0 0 958 131"`. The file currently declares `0 15 958 60`, but the glyphs run from y 0 to 131. The live site hides the clipping with `overflow: visible`. The full viewBox makes the focus ring wrap the whole lettering.
- The banner is always **stacked above** the tagline, at every width. The tagline is "The online home of [Arpit Agrawal](https://arpit.codes/), a web designer-developer from India." (`SITE_DESCRIPTION` in `src/consts.ts`).
- The live banner overlaps the page using `mix-blend-mode` (`src/css/blocks/banner-text.css`, `.banner-text:has(+ .page)`). B2 has no overlap: the banner sits above, with a marigold rule under the masthead. Remove the overlap rules deliberately, and check the focus and hover states afterwards.
- Home page `h1`: the live site uses the banner as the home `h1` (`<SiteBanner as="h1" />` in `src/pages/[...page].astro`). B2 uses a visually hidden `h1`, "Latest notes, links and articles", and keeps the banner as a link labelled "Arpit's Blog, home". **Decided 7 Dec 2026:** follow B2.

### Navigation and search — Settled

- Main navigation: **Home, Notes, Links, Articles**. B2 orders it this way; the live order is Home, Notes, Articles, Links. Arpit chose the B2 order on 7 Dec 2026.
- Keep the live `aria-current` logic from `src/components/SiteNav.astro`: `"page"` on the root page and `"true"` on its paginated and entry pages.
- No People, Sources or TIL items in the navigation.
- A search form follows the navigation in the header (same row on wide screens). It submits `GET /search/?q=…`. It is hidden on `/search/` itself. The sidebar search (`src/components/SidebarSearch.astro`) goes away.
- The search page keeps the live mechanism ([§4](#4-existing-functionality-to-preserve)): Pagefind, a debounce, `?q=` kept in the URL with `replaceState`, an `aria-live` result count, and a no-JS form that submits to DuckDuckGo with `sites=arpit.blog`.
- Result template (from `direction-b2-ia/search.js`): title link, site (for links), excerpt with `<mark>`, then a "Kind · date" line.

### Homepage and entry presentation — Settled

- The home page and the Notes, Links and Articles feeds are a log grouped under **day headings**. Entries are shown in full, with **20 per page**, as now.
- Pagination reads "← Newer · Page n of N · Older →". The live site shows only "Newer entries / Older entries". Keep `rel="prev"` / `rel="next"` and `aria-label="Pagination"` (or "Pages").
- No kind labels and no leading time before entries; metadata goes in the footer.
- **Notes**: no visible title. Wherever a note must be named (lists, "Linked from", Sources, collection, `<title>`, search title), use its **first sentence**, cut at about 80–90 characters. This replaces the live "Note - date", which doesn't say where a link goes. The hidden heading also uses the first sentence.
- **Links**: the title links to the external URL, followed by `(domain)` in brackets. The bracket links to the publication's Sources page when one exists, and is plain text otherwise. The body is rendered as written.
- **Articles**: title (`h1` on the article page), with a quiet date line under it on the article page only, so readers know how old the code is. The updated date is shown as a date only, never a diff (Arpit prunes when he revises). No word count.
- **TILs**: no badge. `til` remains an ordinary tag; its page is titled "Today I learned" (`/tags/til/`).

### Entry titles, dates, credits and footers — Settled

- **Footer order**: time (permalink) / `by …` / `via …` / `mentions …` / `in <collection>` / topic tags. On single-entry pages the time becomes the full date and time, plus "updated <date>" where applicable.
- **Permalink accessible name** includes the entry: "5:30 am, Tuesday, 21 May 2024, permalink to <title or first sentence>".
- **Topic tag links** carry a visually hidden "Topic:" prefix, so they don't collide with Sources links that have the same name.
- People are never tags (see [§3](#3-content-model)); they appear in credits from `by`, `via` and `mentions`.
- **Credits** link to the person's Sources page if it exists, otherwise to the `via` URL, otherwise plain text. "mentions" lists only people who have a Sources page.
- **"Linked from"** (backlinks from Arpit's own posts) on entry pages: automatic, and only where links exist (validated as reliable).
- **Link title text**: site names are removed from link titles in frontmatter, once (done 7 Dec 2026). New links follow the updated `STYLEGUIDE.md` rule. There is no automatic cleaning.

### Sidebar and Topics — Settled

The sidebar is for exploring and is the same on every page. Its order (from `direction-b2-sources/build.mjs`, `sidebar()`):

1. **Topics**: 8 featured topics with counts, then "All topics".
2. **Sources**: "Whose work I read, share and cite: most often <top 3 people>." and "All N people and M publications".
3. **Collections**: How CSS decides, with a count.
4. **About**: photo, name linked to arpit.codes, email.
5. **Elsewhere**: Bluesky, Mastodon, GitHub, CodePen, LinkedIn (same targets as `src/components/Socials.astro`).
6. **Subscribe**: the four RSS feeds.

Further sidebar decisions:

- No link is repeated between the navigation, the sidebar and the footer.
- The footer is **Archive · Library · Antilibrary** only (no Sources, no Topics).
- **Currently reading** is removed from the sidebar (Recommendation, accepted without objection). The three books with `status: reading` currently appear *only* in the sidebar: `/library/` shows `read` and `/antilibrary/` shows `unread`. So `/library/` needs a "Currently reading" section. See Library below.
- **Topics** answer "what have I written about?" They are listed on `/tags/` (titled **Topics**): featured topics, then all topic tags A–Z. Person tags are excluded. The intro links to Sources.
- The featured list is curated in a small data file (prototype: `explorations/direction-b2-sources/data/topics.json`). The prototype's rule for choosing them: subjects (not people, formats or `til`), used on 5 or more entries, still in use in 2026.

### Sources index and individual source pages — Settled

Authoritative: `explorations/direction-b2-sources/out/sources.html` and `source-*.html`.

**Index**

- An introduction explaining what Sources are, plus coverage ("104 of 114 entries involve at least one").
- The counting rule: each entry counts once per source, under its closest relationship.
- A cross-link to Topics.
- A **visible legend** (`<ul>`, labelled "Key") that defines the words used in every row: *linked*, *sent me*, *mentioned/cited*.
- A jump nav: People · Publications and organisations.

**People**

- One row each for people with 2 or more entries: name, bar, total, breakdown text ("linked 8 · sent me 3").
- **Once each**: a description list grouped by relationship ("I linked to their work", "They sent me there", "I mention them"). Each name links **directly to the entry**, with a hidden ", in <entry name>".

**Publications and organisations**

- Rows for domains with 2 or more entries.
- "Once each" lists only links with no named author, under "I linked to it" or "It sent me there".
- Domains cited once in passing (41 at present: specs, tools, demos) are **not listed**. A sentence gives their count.

**Bars**

- Segments are in a fixed order: linked, then sent me, then mentioned/cited.
- Widths are count divided by the largest total on the page, so all rows share one scale.
- Treatments: **solid** marigold (linked), **hatched** blue (sent me), **outline** (mentioned/cited). A 2px gap is drawn inside each segment's width so the proportions hold.
- Bars are `aria-hidden`. The written breakdown carries the meaning.
- In forced colours: solid, striped and outlined CanvasText.

**Source pages**

- Generated only for sources with **2 or more entries**, (the earlier "or a tagged person" rule went with the person tags). At M1 that's 33 pages: 17 people and 16 publications.
- Layout: breadcrumb "Sources / Person" or "Sources / Publication", the name, a bar scaled to that source's total, the breakdown, and "On my shelf" (books in `books.json` whose author matches their name; a lookup on the page, not part of `deriveSources()`). The "their own site" line is dropped: nothing states it.
- Three groups, each headed by its legend mark and a one-line explanation:
  - People: "Their work I linked to" and "Things they sent me to" (full entries); "Where I mention them" (a compact list of the entries).
  - Publications: "What I linked to" and "Things it sent me to" (full entries); "Where I cite it" (a compact list with the link text used).

**Navigation**: no primary-navigation link. Routes in are the sidebar, entry credits, link brackets and the Topics cross-link.

**URLs** (Recommendation; not yet confirmed): `/sources/`, `/sources/<person-slug>/` and `/sources/<domain-slug>/` (e.g. `/sources/developer-mozilla-org/`).

### Collections — the CSS cascade collection

**Settled**

- One collection, **How CSS decides**, rendered as an **index**, not full posts:
  1. a short introduction;
  2. "Start here": the map article `articles/css-value-resolution-process.mdx`;
  3. the stages taken from that article, each with its gloss, listing linked titles with "Note · 29 Mar 2026" or "Link · domain · date".
- The six stages are Filtering, Cascading, Defaulting, Resolving, Formatting and Constraining. Stages with no posts are omitted (currently Formatting and Constraining).
- Entry pages in the collection show "Part of How CSS decides, <stage>, n of N", with Before/Next links.
- Collection data lives in a small hand-made file (prototype: `explorations/direction-b2-sources/data/collections.json`). Placing a post in a stage is Arpit's editorial judgement and a desk task.

**Recommendation**: a build **warning** (not a failure) for `cascade`-tagged posts that aren't placed in a stage.

**Open**

- The intro text is still a **Claude draft**, flagged as such in `src/data/collections.json` (`introIsDraft`). Arpit chose to use it for now (8 Dec 2026); **he must rewrite it before release.**

**Decided 8 Dec 2026**: Arpit kept the stage placements as listed in `src/data/collections.json`.

**Decided 7 Dec 2026**: the URL is `/collections/how-css-decides/`.

### Library and antilibrary

**Settled**: keep `/library/` and `/antilibrary/` under the main domain, not a subdomain.

**Recommendation**

- Keep their existing data, components and filter behaviour (`src/layouts/BookGallery.astro`, `src/scripts/book-filters.js`) and restyle them within the new layout.
- Add a "Currently reading" section to `/library/` for `status: reading` books (**decided 7 Dec 2026**).
- No other redesign of the gallery is specified.

### Responsive behaviour — Settled

- Below 56rem the sidebar follows the content after a marigold rule.
- Below about 36rem, Sources rows become name, bar and count on one line with the breakdown underneath, and "Once each" groups stack.
- Long domains wrap (`overflow-wrap: anywhere`).
- Code blocks scroll inside themselves and remain keyboard-scrollable (`tabindex="0"`).
- Target: no horizontal overflow from 320 to 1440px, and usable at 200% text.

---

## 3. Content model

### Existing frontmatter (`src/content.config.ts`)

All three collections extend `rssSchema` from `@astrojs/rss`, plus these fields:

| Collection | Fields |
|---|---|
| All | `pubDate` (quoted ISO timestamp with offset, e.g. `'2025-02-05T09:00:00+05:30'`, coerced to `Date`), `tags: string[]` (required), `draft?: boolean` |
| `notes` (`src/data/notes/`) | No title |
| `articles` (`src/data/articles/`) | `title`, `updatedDate?` |
| `links` (`src/data/links/`) | `title`, `link`, `via?: { url, label }` |
| `books` (`src/data/books.json`) | `id`, `title`, `subtitle?`, `author`, `cover`, `tags`, `status: unread / read / reading`, `dominantColor` |

**Conventions** (`STYLEGUIDE.md`): tags are quoted, lowercase and hyphenated. All 61 tags in use are already slug-safe (checked with `github-slugger`). Link titles are copied from the page's `<title>`.

Real example, `src/data/links/vendoring.md`:

```yaml
title: '</> htmx ~ Vendoring'
pubDate: '2026-07-17T10:33:00+05:30'
link: 'https://htmx.org/essays/vendoring/'
tags:
  - 'dependencies'
  - 'javascript'
  - 'til'
via:
  url: 'https://blog.jim-nielsen.com/2025/be-mindful-of-what-you-make-easy/index.html'
  label: "Jim's Blog"
```

### New optional fields — Settled

```yaml
by: Dave Rupert              # links only; a name or a list of names. Who made the linked thing.
mentions: [Adam Argyle]      # any collection; optional. The only way a person is credited for being named in a post.
```

- Neither field is ever required. A missing value is not a warning.
- `mentions` is the only way a post names a person for Sources. Names in the text are **not** matched (decided 7 Dec 2026), so every credit traces to a line Arpit wrote on purpose.
- `via` is unchanged: links only (decided 7 Dec 2026). A hat tip in a note or article is credited with `mentions`.
- `via.label` takes a name or a list of names, like `by` (decided 7 Dec 2026): whoever wrote the piece that sent Arpit there, even on a publication's site. A label that is a domain (`web.dev`) names a publication; use it only when the piece has no byline. The credit joins names as "via Jeremy Wagner and Rachel Andrew" (`Intl.ListFormat`, in `LinkVia.astro`).

### How people and publications are identified — Decided 7 Dec 2026

Sources come from what the posts state; nothing is guessed. There are **no hand-kept lists**. The logic is `deriveSources()` in `src/utils/sources.ts`. This replaces the prototype's `linkSources()`, which also matched names in the text, seeded names from the library's authors, decided whose personal site a domain was, and guessed whether a `via` was a person from its label. Those rules were dropped as over-engineered.

**People** come from frontmatter only: `by`, `mentions`, and the names in a `via` label.

**Publications** are domains, with `www.` stripped. These never count as sources:

- **Platforms**, held in a code constant, not content data: youtube.com, github.com, x.com, twitter.com, mastodon.social, bsky.app, codepen.io, medium.com, en.wikipedia.org, front-end.social, linkedin.com, stackoverflow.com, example.com.
- **Arpit's own domains**: anything matching `arpit.blog` or `arpit.codes`.

A personal site is treated like any other domain. A link with `by` credits the person, not the domain; a link to bram.us inside a post cites bram.us.

### Relationships

| | People | Publications |
|---|---|---|
| **linked** | The link's `by` | The link's domain, when the link has no `by` |
| **sent me** (`via`) | Each name in the `via` label | A `via` label that is a domain |
| **mentioned / cited** | `mentions` | A link to the domain inside a post, other than the post's own `link` |

### Counting without double-counting — Settled

- Each entry counts **once per source**, under its closest relationship: linked, then sent me, then mentioned (people) or cited (publications).
- The total equals the sum of the segments. Each entry gets exactly one closest relationship, so this holds by construction and needs no assertion.
- Current figures (7 Dec 2026, from `deriveSources()`):
  - 58 people, of whom 17 have pages;
  - 64 publication domains: 16 with pages, 7 linked or sent-me once, 41 cited once and unlisted;
  - 104 of 114 published entries involve a source.

### Topics and Sources are different — Settled

**Topics** answer "what have I written about?" They are tags shown on `/tags/`. **Sources** answer "whose work have I encountered, cited or shared?" They are derived as above. They may share infrastructure, but the visitor-facing indexes stay separate.

**Person tags were removed — Decided 7 Dec 2026.** Tags are topics only; people are recorded with `by`, `via` and `mentions`. The six former person tags (`jim-nielsen`, `simon-willison`, `jeremy-keith`, `dave-rupert`, `heydon-pickering`, `nic-chan`) were taken off 20 posts on `redesign` (21 tags: one link had two). 17 of those posts already credited the person with `by` or `via`; the other 4 got `mentions` (Dave Rupert ×3, Heydon Pickering ×1). Sources shows the same people as before.

- **No redirects (decided 7 Dec 2026).** The six `/tags/<person>/` URLs are retired and simply stop existing after release; don't redirect them to Sources.
- Two links had only `jim-nielsen` as a tag; Arpit gave them topic tags: `links/just-build-websites.md` (`frameworks`, `career`) and `links/make-it-work-vs-make-it-good.md` (`software-engineering`).

`piccalilli` is a topic (a publication and a course), not a person tag. It stays a topic, and `piccalil.li` gets its own Sources page.

Per-person reconciliation tables are in `explorations/direction-b2-ia/index.html#tags`.

### Required content migrations

Simulated values are in `explorations/direction-b2-sources/data/frontmatter-edits.json`. In production these are one-time edits to the posts. **Claude inferred all of these values, so Arpit should review them before they are applied.**

| Migration | Count | Status |
|---|---|---|
| Add `by:` to links | 51 links | **Done** on `redesign`: the 47 proposed values, plus Steve Bagley (`links/crowdstruck-windows-outage-computerphile.md`), Carson Gross (`links/vendoring.md`), Jeremy Wagner and Rachel Andrew (`links/how-to-choose-your-baseline-target.md`) and Chris Coyier (`links/emoji-as-favicon.md`). The schema doesn't declare `by` yet, so it's stripped until M1. |
| Normalise `via.label` "Jim's Blog", "Jim Nielsen's Notes" and "Jim Nielsen’s Notes" to "Jim Nielsen" | 3 links | **Done** on `redesign`, 7 Dec 2026 |
| Add `mentions:` | 20 posts | **Done** on `redesign`, 7 Dec 2026: Dave Rupert ×4, Temani Afif ×2, Miriam Suzanne ×2, Kevin Powell ×2, Manuel Matuzović ×2, and once each Adam Argyle, Jen Simmons, Olivia Coumans, Paweł Grzybek, Josh Comeau, Ahmad Shadeed, Brad Frost, Kilian Valkhof, Bramus, Tab Atkins-Bittner, David Aerne, Jan Miksovsky, Heydon Pickering, Scott Riley, Chris Coyier and James Stuckey Weber (the last four added by Arpit). A sweep found only names written as links; unlinked first-name mentions may still be missing. |
| Remove site names from link titles | 55 titles | **Done** on `redesign` (`c9ac4a5`), 7 Dec 2026; `STYLEGUIDE.md` updated |
| New data files: collections and featured topics | 2 small JSON files (suggested in `src/data/`) | Settled |

---

## 4. Existing functionality to preserve

Inventory from `src/` at commit `6dc656e`, and from the local `dist/` build. Prototypes cover only part of this.

### URLs and routing

The site is `https://arpit.blog` with `trailingSlash: 'always'` (`astro.config.mjs`). There are **no redirects today**: no `public/_redirects` and no redirect rules in `netlify.toml`.

| URL | Source | Notes |
|---|---|---|
| `/`, `/2/` … | `src/pages/[...page].astro` | All entries, 20 per page |
| `/notes/`, `/notes/2/`, `/notes/YYYY/MM/<id>/` | `src/pages/notes/[...page].astro`, `[...slug].astro` | The same pattern for `/links/` and `/articles/` |
| `/archive/`, `/archive/YYYY/MM/` | `src/pages/archive.astro`, `archive/[year]/[month].astro` | Must be kept; linked from the new footer |
| `/tags/`, `/tags/<tag>/` | `src/pages/tags/index.astro`, `[tag].astro` | Becomes Topics. The six former person-tag pages are not generated and not redirected. |
| `/search/` | `src/pages/search/index.astro` | Shows "Search is disabled in Dev mode." under `astro dev` |
| `/library/`, `/antilibrary/` | `src/pages/library/index.astro`, `antilibrary/index.astro`, `src/layouts/BookGallery.astro` | Filter radios enhanced by `book-filters.js` |
| `/rss.xml`, `/notes/rss.xml`, `/articles/rss.xml`, `/links/rss.xml` | `src/pages/**/rss.xml.js`, `src/utils/rss.ts` | See RSS below |

How entry URLs are built:

- `YYYY/MM` is computed in **Asia/Kolkata** by `getYearMonth()` in `src/utils/date.ts`. Netlify builds in UTC, so changing this would move posts.
- Folder posts drop `/index`: `notes/cascade/index.md` is served at `/notes/2026/03/cascade/` (checked in `dist/`).
- Changing a post's `pubDate` month changes its URL.

Two route details:

- `src/pages/tags/[tag].astro` uses the raw tag as the param, while the tags index and `TagList.astro` link to `slug(tag)`. That's safe today because every tag is slug-safe, but it's fragile.
- Drafts are excluded **only in production** (`import.meta.env.PROD` in `src/utils/collection.ts`). There are 13 drafts, which appear in `astro dev`.

### RSS

- There are four feeds, each with full rendered HTML. Relative `src`/`href` are absolutised with the site origin.
- Notes use `description`; articles and links use `content`.
- **A link item's `<link>` is the external URL**, from frontmatter. Article and note items link to the entry page.
- Titles come from frontmatter, so editing link titles changes RSS titles too.
- `netlify.toml` caches `/*.xml` for an hour.

### Search (Pagefind)

- `astro-pagefind` (^2.0.1) runs after the build, and Rolldown treats `/pagefind/pagefind.js` as external (`astro.config.mjs`).
- Indexing: `src/layouts/EntryPage.astro` puts `data-pagefind-body`, `data-pagefind-meta="date:<ISO>"` and `data-pagefind-filter="collection:<name>"` on the entry content.
- The search UI is `src/components/SearchWithResults.astro` and `src/scripts/search.js`:
  - a 300ms debounce;
  - `?q=` kept in the URL with `replaceState`;
  - an `aria-live` count;
  - excerpts escaped, with `<mark>` restored;
  - a clear button;
  - a DuckDuckGo no-JS fallback.

Production changes found by the prototype (`explorations/direction-b2-ia/build.mjs`):

- Put `data-pagefind-meta="title"` on the link title and `data-pagefind-meta="site"` on the bracket.
- For notes, add `data-pagefind-ignore` to the hidden heading and give the title through an attribute meta: `<span hidden data-pagefind-meta="title[data-title]" data-title="…">`. Without this, the hidden heading repeated inside excerpts.
- Put `data-pagefind-ignore` on entry footers and the article dateline.
- **Recommendation:** add `data-pagefind-filter="tag"` so posts whose only match is a tag can be found. "cascade" returns 4 results, but a fifth post has the word only as a tag.
- **Keep** the `netlify.toml` comment and rule: `/pagefind/*` must stay at `max-age=0`.

### Markdown, MDX, images and footnotes

- **Code highlighting**: Shiki with the `css-variables` theme and `defaultColor: false`. Token colours are in `src/css/blocks/astro-code.css` (`light-dark()`). Shiki gives `<pre>` `tabindex="0"`, confirmed in `dist/` during validation.
- **MDX**: no posts import components. The MDX files contain raw HTML instead: `<dl class="flow">` in `articles/css-value-resolution-process.mdx`, demo `<div>`/`<button>` markup in `articles/transparent-borders/index.mdx` and `articles/selector-scoping-element-query-selector.mdx`. Global styles such as `dl.flow` must keep working.
- **Footnotes**: GFM footnotes in `articles/css-value-resolution-process.mdx`.
- **Raw HTML in Markdown posts**: `<kbd>` in `notes/tabindex--1.md`, `<details>` and an `<iframe>` in `notes/positive-tabindex-value.md`, `<dl>` in `notes/rollback-css.md`. There are no Markdown tables in the content.
- **Co-located images**: `articles/transparent-borders/` (.jpg, .webp), `notes/cascade/cascade.jpeg`, and `articles/cool-fonts/` (a draft). Astro optimises them.
- **Book covers**: through `src/components/BookCover.astro`, with `scripts/update-book-colors.mjs` (`npm run books:colors`) writing `dominantColor`.
- **Heading demotion in lists**: `src/components/EntryList.astro` passes `H2`–`H6` components to `<entry.Content components={…}>` to demote post headings. Whether this affects `.md` posts (as opposed to `.mdx`) is **unverified**; check heading levels in feeds.

### Page chrome and behaviour

- **Head** (`src/components/BaseHead.astro`):
  - `no-js`/`js` class swap;
  - Astro Fonts API with Figtree preloaded;
  - title and description;
  - Open Graph tags with `og:locale en_IN`;
  - canonical URL;
  - favicons in production only, and an emoji favicon in dev;
  - `rel="me"` links (Mastodon, email) and `fediverse:creator`;
  - four RSS `alternate` links.
- **Entry actions** (`src/components/EntryActions.astro`): share to Bluesky, share to Mastodon (`mastodon-share.js`), copy link (`copy-to-clipboard.js`), and reply by email with a prefilled subject. There is also a Back link (`<back-link>` custom element, `back-link.js`). **None of these appear in the prototypes**; keep all of them, restyled (decided 7 Dec 2026).
- **Updated articles**: the live site shows the original date in `<del>` and the updated date in `<ins>`. B2 shows dates only ("· updated <date>"); both avoid showing diffs.
- **View transitions**: `@view-transition { navigation: auto; }` (`src/css/global.css`, line 1).
- **HTML minifier**: `astro-html-minifier-next` with `caseSensitive: true` and `continueOnMinifyError: false`. Inline SVG and attribute casing must survive it.
- **CSS architecture** (README): layers in the order reset → theme → global → composition → blocks → utilities → exceptions, with Utopia fluid type and space (`postcss-utopia`), `oklch` and `light-dark()` colours. **Recommendation:** express B2's values as tokens within this system rather than importing `site.css`.

### Existing accessibility features to keep

- A skip link (`SkipLink.astro`) to `#main`.
- `aria-current` in the navigation.
- Visually hidden text: "Posted on", "Discovered via", "RSS" after feed names, "To This Entry" on Copy link.
- Sections labelled with `aria-labelledby`.
- The `aria-live` search count.
- `aria-label="Pagination"`.
- `:target` scroll margin under the sticky header.
- `scroll-behavior: smooth` only under `prefers-reduced-motion: no-preference` (`src/css/reset.css`).
- Forced-colours rules in `src/css/global.css`.
- Decorative images with empty `alt`.

---

## 5. Accessibility and engineering requirements

### Verified findings

| Finding | Where verified | Status |
|---|---|---|
| The live focus outline is marigold, about **1.68:1** on paper, below the 3:1 that WCAG 1.4.11 asks of focus indicators. `a:focus-visible` also removes the underline. | Validation report §4, measured on arpit.blog. On 7 Dec 2026 the code was unchanged: `--color-focus: var(--color-accent)` in `src/css/theme/color.css`; `:focus-visible` at `src/css/global.css` lines 253–254; underline removal at line 121. The ratio was not re-measured. | **Must fix.** B2 uses a 3px outline in the link colour (8.56:1 light). **Fixed 8 Dec 2026.** |
| `@view-transition { navigation: auto }` isn't gated by `prefers-reduced-motion` | Code inspection, `src/css/global.css` line 1 | Gate it, or confirm browser behaviour. **Gated 8 Dec 2026.** |
| `og:image` defaults to `/images/opengraph.png`, which exists in neither `public/images/` nor the local `dist/images/` | Local files; `TODO.md` lists "Update social image URL" | Pre-existing. Not in redesign scope unless Arpit says so. |
| B2 prototype: 257 pages, each with one `h1`, no skipped heading levels, no duplicate ids, no images without `alt`, no empty links. No horizontal overflow at 375px on the nine heaviest pages. Keyboard order: skip link, banner, tagline link, navigation, search, content. | `explorations/direction-b2/audit.mjs`, B2 evaluation | Re-run against the Astro build |
| Sources: each row reads "Jim Nielsen, link · 11 entries: linked 8 · sent me 3". The bars are hidden. Segment widths sum correctly. The bars are distinguishable in greyscale. Only links are focusable, in reading order. | Browser checks of `direction-b2-sources/out/sources.html`, plus a greyscale render (`shots/bars-grey.jpg`) | Re-check after porting |
| Pagefind on the prototype: "cascade" returns 4 results and "tabindex" returns 3. The note-heading leak was fixed with `data-pagefind-ignore`. | `direction-b2-ia/out/search.html` over HTTP | Re-test with the production build |
| B2 palette contrast (table in [§1](#1-final-design-direction)) | Computed with the WCAG formula, 7 Dec 2026 | Marigold is 1.73:1 on white: decoration only |

### Assumptions and untested areas

- **Never tested**:
  - a screen reader pass (VoiceOver on macOS and iOS; NVDA);
  - Windows High Contrast / forced colours (the CSS is written but has never been rendered);
  - real phones at default and largest text size;
  - search on the production build or a deploy preview.
- **The usability study has not been run.** It is designed in `explorations/validation/report.html` §5. Whether readers reach Sources through brackets and credits is unknown.
- **Validation checks need repeating on the Astro build**: zoom at 200%, widths 320–1440, reduced motion. They were run on the validation prototype, not on B2.
- **Not prototyped**: the library restyle, the archive pages, the entry actions and the 404 page. None exist in B2.

### Engineering constraints

- **Stack**: Astro ^7.4, MDX, `@astrojs/rss`, `astro-pagefind`, `astro-html-minifier-next`, `sharp`. Don't add dependencies without a clear reason; source derivation needs none.
- **Date logic** goes through `src/utils/date.ts` (Temporal, pinned to Asia/Kolkata). Reuse it for day headings and labels.
- **Build** is `npm run build` = `astro check && astro build`. Type errors fail the build.
- **New checks**: start new content checks (unplaced cascade posts, broken internal links, count assertions) as **warnings**. Fail only on internal invariants. A phone-published post must never fail the build because of optional metadata.
- **Netlify**: `netlify.toml` deliberately has no `[build]` section; build settings live in the Netlify UI. The redesign adds no redirects. Mind the file's caching comments.
- **Pages**: the existing `.page` / sidebar composition and the `container-type-inline` sidebar may be replaced, but keep the CSS layer order.

---

## 6. Implementation sequence

Each milestone ends in a reviewable deploy preview. Dependencies are noted.

**M0 — Baseline (no visual change)**: **done 7 Dec 2026**, saved in `baseline/m0/` (built from `main` at `9b679b6`; the work happens on the existing `redesign` branch).

1. Branch from `main`.
2. Build the current site and save the list of every output path from `dist/`, plus the four RSS files, as the regression baseline.
3. Record `astro check` status.

**M1 — Content model and derivation (no visual change).** Needs M0.

1. ~~Add optional `by` (links) and `mentions` (all collections) to `src/content.config.ts`; `via` stays links-only.~~ **Done 7 Dec 2026.** `by` and `mentions` accept a name or a list and always come out as a list. Output paths match the M0 baseline apart from the six person tags; RSS differs only in the 55 link titles and the removed person-tag categories.
2. ~~Port `linkSources()` into a utility, including the counting assertion.~~ **Done 7 Dec 2026, then simplified.** `deriveSources()` in `src/utils/sources.ts` is pure (no Astro imports) and typed; `getSources()` in `src/utils/loadSources.ts` feeds it the published entries once per build. Pages are `/sources/<slug>/` at 2+ entries, and the build throws if a person and a publication would share a URL. A first port matched the prototype exactly; after review it was cut to frontmatter plus cited links (see [§3](#how-people-and-publications-are-identified--decided-7-dec-2026)). Compared with the prototype: Adam Argyle and Jen Simmons lose their pages, Bramus and Manuel Matuzović drop to 2, and bram.us and daverupert.com become cited publications. 13 credits the prototype found by reading the text are gone; add `mentions` where Arpit wants them.
3. ~~Port the first-sentence note naming.~~ **Done 7 Dec 2026.** `entryName()` in `src/utils/entryName.ts` returns a note's first sentence (via `firstSentence()`) and the title for articles and links. It is pure and not yet used by any page; the pages switch from "Note - date" in later milestones. On all 39 published notes it matches the prototype, except that a trailing comma before "…" is now dropped (2 notes). Two notes name poorly because their first sentence introduces a quote: "Hemant Mohapatra on X:" and "Ana Tudor wrote on Mastodon:". Rewording is Arpit's call.
4. The `by` and `via.label` migrations are already applied on `redesign`; nothing to do here.
5. ~~Confirm all output paths and RSS are unchanged, apart from intended title changes.~~ **Done 7 Dec 2026** against `baseline/m0/`. Paths: 214 files; the only differences are the six retired person-tag pages. RSS: every feed has the same items, dates and channel; the only differences are the 55 link titles, the 21 person tags removed from 20 items' categories, topic tags Arpit added (`software-engineering`; `frameworks`, `career`; `til`), and the new opening sentences of two notes. `astro check`: 0 errors, 0 warnings; the 14 hints match the baseline once the gitignored `explorations/*/out/pagefind/` files (84 more hints, present only when the prototypes have been built locally) are left out. **M1 is complete.**

**M2 — Layout shell and tokens.** Can start alongside M1.

- ~~Tokens for the B2 palette, type steps, 38rem/15rem layout, one left edge, the 56rem breakpoint.~~ **Done 7 Dec 2026.** Added alongside the existing tokens, so nothing looks different yet; the build differs from before only by the new custom properties. Components move to them as they are restyled, and the old colour tokens (`--color-dark`, `--color-light`, `--color-brand` and their aliases) go once nothing uses them.
  - Colour (`theme/color.css`): `--color-paper`, `-ink`, `-soft`, `-link`, `-visited`, `-rule`, `-tint`, `-marigold`, with B2's values.
  - Type (`theme/text-roles.css`): roles on the existing Utopia scale instead of B2's fixed sizes: `--text-fine` (step −2: B2's .75–.8125rem), `--text-meta` (step −1: .875–.9375rem), `--text-body` (step 0: 1.0625–1.125rem), `--text-section` (step 1: 1.25rem), `--text-title` (step 2: 1.5rem), `--text-page-title` (step 3: 1.75rem). Entry titles lose B2's 1px over body text, and the page title is a little larger on wide screens (up to about 31px instead of 28px). Weight `--font-heavy: 750` (700 in dark mode) joins the existing weights; B2's 650 maps to `--font-bold`.
  - Layout (`theme/layout.css`): `--measure-text: 56ch` (B2's 38rem at its 17px body; it scales with the fluid body text, so lines stay about 80 characters. B2's "about 68 characters" was wrong: Figtree averages 0.44em per character), `--measure-sidebar: 15rem`, `--gap-columns: 5rem`, `--edge`, `--frame-max-width`, and the breakpoints as custom media, `--sidebar-beside` (width ≥ 56rem; later removed, see the sidebar task) and `--narrow` (width < 36rem). `postcss-preset-env` compiles custom media across the imported files. "One left edge" is a property of the shell, not a token.
- ~~The inlined banner with the corrected viewBox; remove the blend overlap.~~ **Done 7 Dec 2026.** `banner.svg` is `viewBox="0 0 958 131"` (the glyphs' measured box is 957 × 131), and Astro already inlines it. The overlap came from the short viewBox plus `overflow: visible`; with the full box the banner pushes the page down, so the `mix-blend-mode` and overlap rules are gone. The focus ring now wraps the whole lettering. The home `h1` follows B2: a visually hidden "Latest notes, links and articles" (", page N" after page 1), and the banner is a link labelled "Arpit's Blog, home" on every page. The banner's size and the space above it are left to the header task: it still spans the full width, and its lettering touches the top of the page.
- ~~Header with navigation and search.~~ **Done 7 Dec 2026.** `SiteMasthead.astro` replaces `SiteBanner` plus the sticky `SiteHeader` (deleted) on all eight pages that had them: banner (15–23rem wide, B2's `clamp(15rem, 40vw, 23rem)`), tagline, then navigation (Home, Notes, Links, Articles; the live `aria-current` logic) and `SiteSearch.astro` on one row, wrapping on narrow screens. A marigold rule runs under it to both edges of the window. Layout uses the composition primitives (`.flow` for the masthead, `.repel` for the navigation/search row, `.cluster` for the navigation list and the search form) and the spacing utilities; the blocks only set their custom properties. Banner, tagline, navigation and content share one left edge. The search form submits `GET /search/?q=` and is left out on `/search/`; on a built site it lands on Pagefind results. The banner is now filled with `--color-marigold` in both modes (it used the darker accent in dark mode). Interim states, for later tasks: the masthead is no longer sticky, so `:target` still reserves room for the old sticky navigation (revisit with M3's sticky day headings); the sidebar still has its own search and the tagline under "About this site" until the sidebar task; focus rings are still the old marigold outline until the focus task.
- ~~Sidebar (sections as in [§2](#2-design-decisions); the Sources section needs M1).~~ **Done 7 Dec 2026.** `SiteSidebar.astro` has Topics (the 8 in `src/data/topics.json`, with counts, then "All topics" → `/tags/`), Sources (the top three people with pages, then "All 58 people and 24 publications"; publications cited once in passing are not counted), About (photo, name, email), Elsewhere (`rel="me"`) and Subscribe (Everything, Notes, Links, Articles). Collections was left out until M5 and is now added (8 Dec 2026). Currently reading is gone from the sidebar (the Library section is still to do), as are the old sidebar search, the repeated tagline, the social icons and the paper clip; `AboutSite`, `SidebarSearch`, `Socials` and `Subscribe` are deleted. The Sources links point to `/sources/…`, which 404 until M4. The masthead and the columns share one frame (`.wrapper` with `--frame-max-width`); the columns use the `.sidebar` composition, so the sidebar follows the text when the text would drop below 65% of the width (between 880 and 1000px wide, close to B2's 56rem), and draws a marigold rule above its sections only then. The `--sidebar-beside` custom media is removed as unused, and `--edge` is now `var(--space-l)`. The old page box (outline and separators) is gone; the page background and grain are unchanged. The text column's components still pad themselves, so `.page` has no gutter and the column gap allows for that padding; simplify this when M3 restyles them. Unused images left in `src/images/`: the five social icons and `paper-clip.png`.
- ~~Footer.~~ **Done 8 Dec 2026.** `SiteFooter.astro`: Archive · Library · Antilibrary in a `.cluster` list, `aria-current` on the matching page, under a hairline in `--color-rule` that runs edge to edge. The middle dots are CSS with empty alternative text. It sits in the same frame as the masthead and columns on the eight pages that have them. The Library and Antilibrary pages have their own layout without masthead or footer; they get the shell when they're redesigned. Archive and Library had no route from the old sidebar after the sidebar task ("browse the archive" and "View Library" went with it); the footer restores both. Watch for `ch`: the frame is measured in `ch`, so a block that uses `--frame-max-width` must not change its own font size (the footer sizes its list instead).
- ~~Fix the focus outline and gate view transitions here.~~ **Done 8 Dec 2026.** `--color-focus` now points at `--color-link`, so every focus ring (the global `:focus-visible`, the skip links, the banner, search, the book filters) is a 3px outline in the link colour: 8.56:1 on paper in light mode, 9.13:1 in dark. Focused links keep their underline (the `a:focus-visible { text-decoration: none }` rule is gone). Button and input hover outlines also use `--color-focus`, so they turn link blue instead of marigold. `@view-transition { navigation: auto }` is now inside `@media (prefers-reduced-motion: no-preference)`, so it no longer depends on how each browser treats reduced motion. Checked by keyboard in both colour modes on the dev server; the build passes.

**M3 — Feeds and entries.** Needs M2; credits need M1.

- ~~Day headings, entry footers, permalink names, link title and bracket, article dateline, pagination text.~~ **Done 8 Dec 2026.** `EntryList.astro` groups entries by day in India time: each day is a `section` whose `h2` ("Friday, 4 December 2026", with a `<time datetime>`) sticks to the top of the window, with a square marigold tick (CanvasText in forced colours). Entries are `h3`, so headings inside entries now start at `h4` (`Heading.astro` offsets by 2). This applies everywhere entries are listed: home, Notes, Links, Articles, tag pages and archive months. Link titles go to the linked page and are followed by the domain in brackets (`(web.dev)`; YouTube by name); the ↗ arrow is gone. Notes have a visually hidden heading with their first sentence. `EntryFooter.astro` reads time / by / via / mentions / topics: the time is the permalink, named "10:20 am, Friday, 4 December 2026, permalink to <title or first sentence>"; topic links carry a hidden "Topic:" prefix; mentions lists only people with a Sources page (`getMentionedPeople` in `loadSources.ts`). **For M4:** `by` and `mentions` are plain text, `via` links to the via URL and the bracket is plain text; M4 makes them Sources links. Pagination reads "← Newer   Page n of N   Older →" (B2's layout, without the middle dots), keeping `rel="prev"`/`"next"` and `aria-label="Pagination"`. Article pages have a dateline under the title ("Friday, 18 April 2025, 5:30 am · updated Tuesday, 6 January 2026"), and their footer no longer repeats the dates; `UpdatedDate.astro` is deleted. CSS: `entry-log.css`, `entry-title.css` and `entry-footer.css` replace `entry-item.css` and `link-entry-title.css`. Interim state: `:target` still uses the old sticky-nav scroll margin, which happens to clear the day heading.
- ~~Single-entry pages, including the restyled entry actions.~~ **Done 8 Dec 2026.** `EntryPage.astro` uses the same heading and footer as the feeds. The title is the page's `h1`: a link's title with its domain in brackets, an article's title at page-title size with its dateline under it, and a note's first sentence, visually hidden. `<title>` is "<title or first sentence> - Notes/Links/Articles | Arpit's Blog", so notes are no longer "date - Notes" (Mastodon sharing uses `document.title`, so it gets the better name too). The footer sits under a hairline and reads full date and time / by / via / mentions / "tagged" topics; articles leave out the date, which is in the dateline. Entry actions keep everything: "Share: Bluesky, Mastodon, Copy link" and "Reply: hello@arpit.codes" in the footer's type size, with the copy and Mastodon-edit buttons styled as links; then "← Back". The reply subject now names notes by their first sentence (it had no title before). Deleted: `PubDate`, `LinkVia` and `TagList` (now unused), and the `entry-page` and `share-feedback` exceptions. Copying was not confirmed in the browser pane, which denies clipboard access; the button and script are unchanged.
- ~~"Linked from" backlinks.~~ **Done 8 Dec 2026.** `deriveBacklinks` (`src/utils/backlinks.ts`, pure) finds Markdown links and `href`s to `/notes/`, `/links/` or `/articles/`, relative or on arpit.blog, ignoring `#fragments` and `?queries`; an entry never lists itself, and a source that links twice is listed once. `getBacklinks` (`loadBacklinks.ts`) memoizes it per build. `LinkedFrom.astro` shows a "Linked from" section (`h2` and a list, named by title or first sentence, newest first) after the entry's footer, only where links exist. Today that's three pages: "rollback-css" and "undefined-custom-property" (from the donut-scope article) and Jason Lengstorf's "developer job" link (from a note).
- ~~Pagefind attribute changes; search page and header form.~~ **Done 8 Dec 2026.** `data-pagefind-body`, the date meta and the collection filter moved from the entry content to the entry's `article`, so titles are indexed. Link titles give `data-pagefind-meta="title"` and the bracket `site`; notes give their first sentence as the title through `<span hidden data-pagefind-meta="title[data-title]">`, with the hidden heading ignored; the article dateline is ignored. **Found while testing:** Pagefind skips `<footer>` elements by default (checked on a four-page test index), so footers stay out of excerpts without `data-pagefind-ignore`, and topics in the footer were never searchable. Topics are now a `tag` filter, plus a hidden `data-pagefind-index-attrs="data-topics"` span on entry pages, so "cascade" finds 5 posts instead of 4; when a post matches only by a topic, the topics can show at the end of its excerpt ("grid, css, til…"). The search page uses the header form's look at full width (Clear with JavaScript, Search and the DuckDuckGo fallback without), and results read title (site) / excerpt / "Note · 5 February 2025" in the feeds' type. Behaviour is unchanged: 300ms debounce, `?q=` in the URL, live count, escaped excerpts with `<mark>`, the page title. `search.css` and the `search-with-results` exception are replaced by `search-page.css`. The header form was done in M2. Checked on a built site at 1280px and 375px. Not a regression: the built sidebar counts 23 publications and dev counts 24, because dev includes the draft `cool-fonts` article.
- ~~Check feeds, RSS, the archive and search.~~ **Done 8 Dec 2026; M3 is complete.** Compared with `baseline/m0`: every output path is still there except the six person-tag pages (expected). The four feeds have the same items (114, 39, 67, 8), links and dates, and identical `content`. Differences, all expected: 55 link titles without site names, 2 note descriptions (the new opening sentences), and categories on 21 items, which only lose person tags or gain topic tags. Every page still has the four RSS `alternate` links. The archive index (years and months) is unchanged; month pages use the day log. Search was checked on a built site in the previous task. Nothing names notes "Note - date" any more.

**M4 — Topics and Sources.** Needs M1 and M3.

- ~~`/tags/` as Topics.~~ **Done 8 Dec 2026.** `/tags/` is titled Topics ("Topics | Arpit's Blog"): the intro "What I write about. For the people and publications whose work I share and cite, see Sources." (the link 404s until the Sources task), then Featured (the 8 in `src/data/topics.json`, larger, with counts) and "All 49, A to Z" in columns with counts. The old size-by-count tag cloud and the `tag-page` exception are gone. `countTopics` (`src/utils/topics.ts`) counts tags for both this page and the sidebar. `FeedHeader` takes its description from a slot when it needs links. Individual topic pages are unchanged (still titled "Tagged: css").
- ~~`/tags/til/` titled "Today I learned".~~ **Dropped 8 Dec 2026** (Arpit): `/tags/til/` keeps the same title as every other topic page.
- ~~`/sources/` index and source pages.~~ **Done 8 Dec 2026.** `src/pages/sources/index.astro` and `[slug].astro`, from `getSources()`. The index has the intro with coverage ("104 of 114 entries involve at least one" on a production build), the counting rule, a link to Topics, a visible key labelled "Key", and a jump nav; then People and Publications and organisations, each with a row per source with a page (name, bar on one scale for the whole page, total, "linked 8 · sent me 3"), a "Once each" description list by relationship whose names link straight to the entry, and for publications the count of sites cited once in passing (not listed). Source pages: "Sources / Person" or "Publication", the name, a bar scaled to the source's own total with the breakdown, the publication's site, then a group per relationship headed by its key mark: linked and sent-me entries in full (with their date), mentions and citations as a compact list (citations say "links to it as “…”"). 33 pages on a production build: 17 people and 16 publications. Bars: solid marigold, hatched blue, outlined; `aria-hidden`; CanvasText in forced colours. `EntryItem.astro` is the entry the feeds and source pages share. **Left out:** "On my shelf" (M6). Gloss for "Where I mention them" no longer mentions tags, since people are no longer tags. The credit and bracket links are the next task.
- ~~Bracket and credit links.~~ **Done 8 Dec 2026; M4 is complete.** `getCredits(entry)` (`loadSources.ts`) gives each credited name its link: the person's Sources page, otherwise the `via` URL, otherwise plain text ("by Lean Rada"); a `via` that names a domain goes to that publication's page. Two names are linked separately ("by Jeremy Wagner and Rachel Andrew", `CreditList.astro`). "mentions" lists only people with a page, all linked. The bracket after a link title links to the publication's page when it has one ("(web.dev)" → `/sources/web-dev/`) and is plain text otherwise; it reads in the footer's quiet link style. Every `/sources/…` link on a production build resolves (34 distinct). `getMentionedPeople` is replaced by `getCredits`.

**M5 — Collection.** Needs M3.

- ~~Collection data file and page, "Part of" navigation on entries, the unplaced-post warning.~~ **Done 8 Dec 2026.** `src/data/collections.json` holds the slug, title, intro, the map article, the `warnTag` (`cascade`) and the six stages with their glosses and entry paths (paths under `src/data/`). `getCollections()` (`src/utils/loadCollections.ts`) matches the paths to entries, **fails the build** if a path matches nothing, drops empty stages but keeps each stage's own number (Formatting and Constraining are left out), and logs a `[collections]` **warning** for each `cascade`-tagged post not placed; none on the current content. `/collections/how-css-decides/`: "Collection" label, title, intro, "10 pieces, October 2025 to November 2026. Steps I haven't written about yet are left out.", then "Start here" and each stage with its marigold number (CanvasText border in forced colours), gloss and items ("Note · 29 Mar 2026", "Link · domain · date"). Entry pages in the collection get `CollectionNav` after the footer: "Part of How CSS decides, Defaulting, 6 of 10", then Before and Next. The entry footer gets "in How CSS decides" before the topics. The sidebar's Collections section is added, before About, with the count. Checked at 1280px and 375px.
- ~~Arpit supplies the intro text and confirms the placements.~~ Placements confirmed 8 Dec 2026. **The intro is Claude's draft, used for now; Arpit rewrites it before release.**

**M6 — Library.** Needs M2.

- ~~Restyle `/library/` and `/antilibrary/` within the layout.~~ **Done 8 Dec 2026.** `BookGallery.astro` now uses the masthead, the `.page` columns with the sidebar, and the footer (which marks Library or Antilibrary as current); the old "Home" link and the `book-gallery` exception are gone. Kept as they were: the data, the "Library / Antilibrary" heading with the other page as a link, the descriptions, the filter radios and `book-filters.js` (now found by `.book-filters` rather than the first `fieldset`), the live count, the view transitions, the slight random tilt and the cover shadows. Restyled: the heading in page-title type; "Filter" as a small uppercase label like the sidebar's; the tags as small bordered chips, the chosen one filled in ink, with a focus outline and a thicker border in forced colours; the filter no longer sits in an outlined box; titles in meta type and authors in fine soft type under each cover. The grid fits about four covers beside the sidebar and two on a phone. Checked at 1280px and 375px. On a phone the Antilibrary's 28 tags fill most of the first screen, as before.
- ~~Add a Currently reading section.~~ **Done 8 Dec 2026.** `CurrentlyReading.astro` (rewritten; it was the old sidebar component) lists the `status: reading` books on `/library/` only, between the description and the filter, under a small uppercase "Currently reading" label like the filter's: a 4rem cover beside the title and author, in a grid (two then one beside the sidebar, one per row on a phone). It renders nothing when no book is being read. The filter and the count cover only the read books, as before. `BookGallery.astro` takes it through a slot. Checked at 1280px and 375px.
- ~~"On my shelf" on source pages (needs M4).~~ **Done 8 Dec 2026; M6 is complete.** A person's page lists the books in `books.json` by them, under the breakdown: "On my shelf: *DOM Scripting* (reading now)". The status words link to the page that shows the book ("reading now" and "read" to `/library/`, "not yet read" to `/antilibrary/`). The match is `booksBy()` in `src/utils/shelf.ts`: the full name, ignoring case, against each author of a book (split on commas, "&" and "and", with notes in brackets dropped). A lookup on the page, not part of `deriveSources()`, and only for people. On the current data, two pages have it: Jeremy Keith and Manuel Matuzović.

**M7 — QA and release.**

- ~~Diff output paths and RSS against M0.~~ **Done 8 Dec 2026** against `baseline/m0/`, on a production build after M6 (`f0d0e82`). **Paths:** every M0 path is still there except the six person-tag pages (expected). The 35 new pages are all from later milestones: `/sources/` and its 33 source pages, and `/collections/how-css-decides/`; nothing else is new apart from `_astro/` and `pagefind/`. **RSS:** the four feeds have the same items (114, 39, 67, 8), links, dates, `content` and channel. Differences, all expected and the same as at the M3 check: 55 link titles without site names; 2 note descriptions (the new opening sentences); categories on 21 items, which only lose person tags (jim-nielsen 8, dave-rupert 4, simon-willison 3, heydon-pickering 2, jeremy-keith 2, nic-chan 2) or gain topic tags (`software-engineering`; `frameworks`, `career`; `til`).
- ~~Re-run the heading, id, alt and overflow audit at 320–1440px.~~ **Done 8 Dec 2026** on a production build, all 241 pages. **Markup:** each page has one `h1` and a `main`, no skipped heading levels, no duplicate ids, no images without `alt`, no empty links and no in-page links to missing ids. **One fix:** footnote references (`aria-describedby="footnote-label"`) pointed to nothing in the feeds (home, `/articles/`, `/tags/css/`, `/archive/2026/08/`), because `Heading.astro` drops heading ids there; it now keeps that one id. This was already the case on `main`. **Overflow:** no page scrolls sideways at 320, 375, 768, 1024, 1280 or 1440px (checked in an iframe at each width; scrolling inside code blocks is intended and not counted). **Not fixed, for Arpit:** the footnotes heading carries `class="sr-only"`, which no stylesheet defines, so "Footnotes" shows as a small visible heading above the notes; the project's class is `visually-hidden`. Same on `main`.
- ~~Keyboard pass.~~ **Done 8 Dec 2026**, on the build (`dist-static`), with real Tab, arrow and Enter presses in the browser pane. Tab order matches B2's: skip links, banner, tagline link, navigation, search, content, then the sidebar and footer. No positive `tabindex` and nothing focusable inside `aria-hidden`. Every focusable element on the home page (162) and `/tags/css/` (292, at about 750px and at 375px) was focused in turn: each shows the 3px link-colour ring, and none ends up under a sticky day heading. Checked by hand: skip links land on `#main` and `#aside` and Tab carries on from there; the Library filter chips change with the arrow keys and the hidden count updates; search submits with Enter, results are links, and Clear returns focus to the field; footnote references and "Back to reference" links go both ways; Share, Copy link and Back are native links and buttons. **Fixed:**
  - Code blocks didn't scroll with the arrow keys. Shiki makes the `pre` focusable, but `astro-code.css` moved the scrolling onto the `code` inside it, which can't take focus. The `pre` scrolls again (as the reset intends) and the `code` grows to its longest line so its padding stays at the end. This was already the case on `main`.
  - A focused skip link pushed the whole page down by about 50px and sat against the window edge, so its ring was cut off on the right. As in B2, it now sits over the top corner on paper, `--edge` in, and nothing moves.
  - The Library and Antilibrary had no "Jump to sidebar" link, a leftover from when they had no sidebar; every page has one now.
  - Not checked here: the Mastodon prompt (it blocks the page in the pane) and copying (the pane denies clipboard access). Both are unchanged native controls.
- Arpit's manual tests: screen reader, forced colours, real phone, search on the deploy preview.
- Merge and deploy only with Arpit's approval.

- **B2 drift check — done 8 Dec 2026** (asked by Arpit after the audit: keep B2's character, not pixel parity). Compared B2 (`explorations/direction-b2/out/`) and the dev site side by side at 1280px and 375px on the home feed, a note with code, the article page and a source page, measuring computed styles. **Matched already:** frame, one left edge, text measure (about 38rem) and sidebar (15rem), masthead, day headings, entry titles and brackets, footers. **Drift fixed, all from pre-redesign CSS in `global.css` and the theme, not from redesign decisions:**
  - Body text and headings were the old `--color-text-primary`, which in light mode is the same blue as links, so text and links differed only by underline. `body` now uses `--color-ink`.
  - The page was the old cream `--color-bg-primary` with the grain texture above 75rem; B2's paper is white. `:root` uses `--color-paper`; the grain rule and `theme/images.css` are removed. Day headings, the search input and the source bars' separators also moved to `--color-paper` (in dark mode they showed as a lighter strip).
  - Every link had a marigold underline (`--color-underline`), against B2's rule that marigold is only for the banner, current nav item, ticks, step numbers, bars and the masthead rule. Links are now `--color-link` with a 1px underline in the same colour, 2px on hover, and visited links turn `--color-visited` (B2). Blocks that quieten links (footers, brackets, nav, masthead) still set their own colours. The entry actions and archive lists lost their marigold underline too.
  - Blockquotes had a 7.5px rule; B2's is 3px in `--color-rule` (`--border-thickness-blockquote`).
  - Code blocks were outlined boxes on the page colour at 0.9em with loose leading; B2 has a tinted block with no outline. `pre` and inline code now use `--color-tint`, `--code-font-size` is 0.875em, `pre` leading is `--leading-normal`, and the language label is soft text without its own background.
  - An article's title on its own page was the page-title size (31px at 1280px), the same as a section page's h1; B2 makes it the largest type on the site (38px). New role `--text-display` (`--step-4`, 37px) in `theme/text-roles.css`.
  - The "Footnotes" heading showed because its `sr-only` class was undefined. `.sr-only` now shares the `visually-hidden` rule (configuring the class through `markdown.remarkRehype` would need `@astrojs/markdown-remark`, no longer installed in Astro 7). Footnotes are B2's: meta size, soft colour, under a hairline.
  - **Page headers and topic pages** (found comparing `/tags/semantic-html/` with B2's `tag-semantic-html.html`). Every page `h1` came from the old global rule: `--step-2` (26px) at weight 600. B2's are heavy (750) and slightly tight. The global `h1` now uses `--text-page-title`, `--font-heavy`, `--leading-tight` and -0.015em tracking, so feed, Topics, Sources, archive, search and collection headings all match; blocks that set their own (article titles, Library) are unchanged. The feed header also sat directly on the first day heading (0px apart; B2 leaves about 26px): `.entry-log` now has `--space-m` above it, which also gives the home page's first day heading B2's breathing room. Header descriptions are soft text and sit `--space-xs` under the h1, as in B2. Topic pages (`/tags/<tag>/`) had never been restyled and still read "Tagged: semantic-html"; they now follow B2: a "Topics" crumb linking to `/tags/` (a new `crumb` slot in `FeedHeader.astro`), the topic's name as the h1, and "4 entries." Their `<title>` is now "semantic-html - Topics | Arpit's Blog", in the pattern of source pages. Not in any feed, so RSS is unchanged.
  - **Left as is (harmless):** body text 18px against B2's 17px and the matching steps (the Utopia scale); the masthead rule 5px against 3px; entry title weight 700 against 650; `dt`/`strong` 550 against 650; the code block's language label (an existing feature); sidebar order and content (superseded by `direction-b2-sources`).
- **Archive pages brought into the system — done 8 Dec 2026.** B2 never prototyped them, so they follow the Topics and Sources pages. Before, the index (`/archive/`) still used the pre-redesign styles: an ink "■" glyph in its own grid column that moved years and months 14px right of the h1, year headings at weight 600, 1.5px separators, `1lh` padding around each year, and months separated by slashes. Now `blocks/archive-index.css` replaces `exceptions/archive-page.css` (the exceptions folder is now empty). Each year is a `.flow` section with Topics' spacing. Its `h2` is at section size and weight 750, with the day headings' marigold tick (CanvasText in forced colours) and the Sources hairline under it. The months are a `.cluster` with entry counts in the Topics count style. The counts add up to 115, the same total as Sources. Month pages follow topic pages: an "Archive" crumb, "February 2025" as the h1, "3 entries.", and `<title>` "February 2025 - Archive | Arpit's Blog". Checked at 1280px and 375px in both colour modes, with one left edge and no sideways scroll; `astro check` is clean.

**After M7 — Arpit's reminders.** Moved here from M2 on 8 Dec 2026.

- **Arpit to verify** whether the layout tokens in `src/css/theme/layout.css` (`--gap-columns`, `--measure-sidebar`, and possibly the measures (`--edge` is now `var(--space-l)`); also the banner width `clamp(15rem, 40vw, 23rem)` in `blocks/banner-text.css` and the search input width in `blocks/site-search.css`) should become Utopia fluid space tokens, like the rest of the project (asked 7 Dec 2026).
- **When M3 restyles the text column's components: Arpit to check** the `.page > :first-child` rule in `src/css/blocks/page.css`. It caps the text column at `--measure-text + 2 × --edge` so lines stay about 80 characters when the sidebar follows the text; once the components stop padding themselves, it should become just `--measure-text`, and the column gap in the same file should become `--gap-columns` (asked 8 Dec 2026).
- **Arpit to decide** whether to go back to the banner overlap. The old `viewBox="0 15 958 60"` was deliberate: it framed the lettering from cap height to baseline, like `text-box: cap alphabetic`, so spacing was measured from the letters' bodies and the swashes hung over the page. A middle option is that cap-to-baseline box with `overflow: visible`, but with enough space below that the swashes clear the content, and no blend (asked 7 Dec 2026).

---

## 7. Known risks and unresolved questions

### Questions for Arpit (don't decide silently)

1. ~~Link titles vs the style guide.~~ **Decided 7 Dec 2026:** the 55 titles were edited once in `src/data/links/` (committed on `redesign`), and `STYLEGUIDE.md` now says to remove site names when copying a title. RSS and search titles change with them.
2. ~~Entry actions.~~ **Decided 7 Dec 2026:** keep Share (Bluesky, Mastodon, copy link), Reply by email and Back on entry pages, restyled to the new design.
3. ~~Navigation order.~~ **Decided 7 Dec 2026:** Links before Articles, as in B2.
4. ~~`mentions` migration.~~ **Decided 7 Dec 2026:** applied to 20 posts on `redesign` (see the migrations table): the 10 remaining simulated mentions (Steve Bagley is now covered by `by:`), Temani Afif and Miriam Suzanne on one more post each, five people found by a sweep for linked names, and Scott Riley (added by Arpit). Jan Miksovsky (a hat tip) is a mention too.
5. **Collection.** URL **decided 7 Dec 2026:** `/collections/how-css-decides/`. Placements confirmed 8 Dec 2026. Still open: the intro text, which is Claude's draft and live for now; Arpit rewrites it before release.
6. ~~Sources URL scheme.~~ **Decided 7 Dec 2026:** `/sources/<slug>/` for both people and domains; the six former person-tag URLs are not redirected.
7. ~~Currently reading on `/library/`.~~ **Decided 7 Dec 2026:** add the section.
8. ~~Home page `h1`.~~ **Decided 7 Dec 2026:** visually hidden heading, as in B2.

### Risks for the implementer

- **Heuristics can misattribute.** Domain ownership, via-label classification ("contains a dot or 'Blog'") and full-name matching are rules, not knowledge. Known limits:
  - css-tip.com (Temani Afif's site) counts as a publication;
  - first names alone aren't matched;
  - subdomains aren't merged (`courses.oddbird.net` and `oddbird.net`);
  - a new library author whose surname appears in a cited domain could claim it.

  Keep the rules in one module, with the stats output (people, publications, multi-relation entries) available for inspection at build time.
- **URL stability.** The six former person-tag URLs will 404 after release, by decision (see [§3](#3-content-model)); every other URL must survive. Don't rename tags; retitle instead, because renaming means editing every member file.
- **Thin pages and thresholds.** Pages appear at 2 or more entries. Bars are scaled to the largest total (currently developer.mozilla.org, 12), so a new very large source compresses every bar.
- **Search titles change.** Notes will be titled by their first sentence instead of "Note - date", in search, `<title>` and Sources. The live `search.js` has a "Note - date" special case to update.
- **Phone publishing.** YAML mistakes in `by` or `mentions` (e.g. an unquoted name containing a colon) fail schema validation. Keep both fields as simple strings or lists, and say so in `STYLEGUIDE.md`.
- **Heading levels in feeds.** See the unverified heading-demotion note in [§4](#4-existing-functionality-to-preserve).
