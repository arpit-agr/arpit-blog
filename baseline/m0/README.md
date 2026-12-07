# M0 baseline

Built from `main` at `9b679b6` on 7 Dec 2026, before any redesign change.

- `paths.txt`: every file in `dist/` except `_astro/` (hashed assets) and `pagefind/` (search index). 220 files, 212 of them pages.
- `rss/`: the four feeds as built: `rss.xml` (114 items), `notes.xml` (39), `links.xml` (67), `articles.xml` (8).
- `astro-check.txt`: `astro check` on `main`: 0 errors, 0 warnings, 14 hints.

## Expected differences on `redesign`

These are intended and should not be treated as regressions:

- The six person-tag pages are gone and not redirected: `tags/dave-rupert/`, `tags/heydon-pickering/`, `tags/jeremy-keith/`, `tags/jim-nielsen/`, `tags/nic-chan/`, `tags/simon-willison/`.
- 55 link titles lost their site names, so those `<title>` values change in `links.xml` and `rss.xml`.
- Person tags are gone from the categories of 20 items, and some items gained topic tags.
- Edited posts change their `<description>` (for example the two notes given new opening sentences on 7 Dec 2026).
- `astro check` also reports hints for `explorations/*/out/pagefind/` when the prototypes have been built locally. Those files are gitignored; leave them out when comparing.
- New pages added by later milestones (`/sources/…`, `/collections/how-css-decides/`).

Every other path must still exist.
