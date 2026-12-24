# TODO

## Next Up

- [ ] Fix the social image: every page points `og:image` at `/images/opengraph.png`, which doesn't exist (`BaseHead.astro`)
- [ ] Post from mobile editors

## Someday/Maybe

- [ ] Reply to Mastodon/Bluesky posts from this site (see [docs/reply-posts.md](docs/reply-posts.md))
- [ ] Post notes from apps like Quill through a Micropub endpoint (built and parked on the `micropub` branch; see [docs/micropub.md](docs/micropub.md))
- [ ] Keep old "Join the conversation" links: the build only searches the newest 200 Mastodon / 500 Bluesky posts (`MAX_PAGES` in `syndicationLinks.ts`), so older entries lose them. Add a local build plugin that reads the `syndication` Blobs store (plugins can; the build command can't) into a file for `syndicationLinks.ts`, and keep the live search for posts made by hand
- [ ] Save linked pages to the Wayback Machine when a link post goes live (see [docs/web-archiving.md](docs/web-archiving.md))
- [ ] Let the mascot blink for as long as the page is open, with a click to put it to sleep, and end its wave within five seconds (see [docs/mascot-blinking.md](docs/mascot-blinking.md))
- [ ] Add [microdata](https://schema.org/docs/gs.html) (entries already carry `h-entry` microformats)
- [ ] Show preview cards for external links
- [ ] Add print stylesheet
