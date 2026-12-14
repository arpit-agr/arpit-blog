# Reply posts (parked)

A sketch for replying to someone's Mastodon, Bluesky or blog post from this
site, the way [adactio.com/notes/19668](https://adactio.com/notes/19668) does:
the reply is a note here, and a copy goes into the conversation on the
network where it happened.

Parked in December 2026: my replies aren't worth publishing as posts yet.
Nothing below is built.

## What already exists

- `netlify/functions/deploy-succeeded.mts` posts each new entry to Mastodon
  and Bluesky after a production deploy.
- `src/utils/syndicationLinks.ts` finds those posts at build time for the
  "Join the conversation" links (`u-syndication`).
- Bridgy sends likes and replies back as webmentions; `src/utils/webmentions.ts`
  shows them. Bridgy matches a post to an entry by the link to the entry
  inside the post.

So the job is to post a reply's copy *as a reply*, not as a new post.

## 1. Front matter

In `src/content.config.ts`, add `inReplyTo: z.url().optional()` to `notes`:

```md
---
pubDate: '2026-12-15T10:00:00+05:30'
tags: ['css']
inReplyTo: 'https://mastodon.social/@someone/1133…'
---
Ha, `revert-layer` caught me out the same way.
```

## 2. Markup

In `src/layouts/EntryPage.astro`, inside the existing `h-entry`, above the
content: "In reply to <a class="u-in-reply-to" href="…">@someone on
mastodon.social</a>". Derive the label from the URL, so the build fetches
nothing. Show the same line in feed lists so a reply has its context.

## 3. Syndicate as a reply

`src/pages/syndication.json.ts` passes `inReplyTo` through, and
`deploy-succeeded.mts` decides by the URL:

| `inReplyTo` is | Then |
|---|---|
| A fediverse post | Resolve it on indieweb.social: `GET /api/v2/search?q=<url>&resolve=true` (with the token) gives the local status id. Post with `in_reply_to_id`, text starting with `@user@instance` so they're notified. Don't post to Bluesky. |
| `bsky.app/profile/<handle>/post/<rkey>` | Resolve the handle to a DID (`com.atproto.identity.resolveHandle`), fetch the post (`app.bsky.feed.getPostThread`) for its `uri`, `cid` and the thread root. Create the record with `reply: { root, parent }`. Don't post to Mastodon. |
| Anything else (a blog) | Post to neither; send a webmention instead (step 4). |

- A reply goes only to the network the conversation is on: anywhere else it's
  a post nobody can make sense of.
- Keep the link back to the note in the copy, so Bridgy still matches
  responses to it. The Blobs record and `Idempotency-Key` already stop
  double posts.
- Keep the URL parsing and text building (mention prefix, length limits) in
  pure exported functions, like `mastodonText`, and test them with `node --test`.

## 4. Things that would break

- `src/utils/syndicationLinks.ts` reads the Bluesky feed with
  `filter: 'posts_no_replies'`, so a Bluesky reply copy would never get a
  "Join the conversation" link. Switch to `posts_with_replies`. (The Mastodon
  side already includes replies.)
- Replies to blogs: after deploy, discover the target's webmention endpoint
  and send one. Can come later; most replies will be to Mastodon or Bluesky.

## Open question

Should replies show in the main notes list and RSS? Adactio's do. If not,
filter them out in `loadAndFormatCollection`. Leaning towards keeping them,
with the "In reply to" line.

## Order

1. Field, markup, and the Bluesky filter fix (small, safe).
2. Mastodon replies.
3. Bluesky replies.
4. Webmentions to blogs.
