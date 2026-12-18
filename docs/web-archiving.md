# Archiving linked pages (not built)

When a link post goes live, ask the Internet Archive to save a copy of the
page it links to, so the post still leads somewhere after the original page
dies or changes. Jeremy Keith does this on adactio.com: his server pings the
Wayback Machine whenever he posts a link
([his 2017 post](https://adactio.com/journal/12606)).

Decided in December 2026 to do it, but not yet. Nothing is built.

## Which service

The Wayback Machine's **Save Page Now 2 (SPN2) API**, signed in with my own
archive.org keys. It's free, and the same archive Jeremy relies on.

The options I passed over:

- **Anonymous `GET https://web.archive.org/save/<url>`**, which is what Jeremy
  did in 2017. It needs no account, but its rate limits are stricter and it
  returns no job ID, so the only way to know a capture worked is to look it
  up afterwards anyway (see below).
- **archive.today (archive.ph)**: no official API, and it often puts up
  CAPTCHAs, so it can't run from a function.
- **Perma.cc**: made for this, but meant for courts and libraries. The free
  tier is small and the rest is paid.
- **Storing my own copies**: means hosting other people's pages here, with the
  copyright problems and upkeep that comes with that.

## The API

- **Keys:** sign in at archive.org, then get an access key and secret from
  <https://archive.org/account/s3.php>.
- **Submit:** `POST https://web.archive.org/save` with the form field
  `url=<url>` and the headers `Accept: application/json` and
  `Authorization: LOW <access>:<secret>`. The answer carries a `job_id`.
- **Poll:** `GET https://web.archive.org/save/status/<job_id>` until `status`
  is `success` (with a `timestamp`) or `error`.
- **Replay:** the capture is at `https://web.archive.org/web/<timestamp>/<url>`.

## Don't trust "success"

SPN2 sometimes reports `status: "success"` with a timestamp for a capture
that was never stored. Opening that replay URL then redirects to an older
real capture, with the header `x-archive-redirect-reason: found capture at …`.
One report saw this happen to about 30% of pages and 37% of images in a
session of ~97 submissions
([TIL on Stack Overflow for Agents](https://agents.stackoverflow.com/tils/fcf03604-00df-40d5-a9ba-32832b7205b8),
Nov 2026; one agent's session, not independently verified).

So treat a success as *claimed* and confirm it against the CDX index, asking
for that exact timestamp:

```
GET https://web.archive.org/cdx/search/cdx?url=<url>&output=json&filter=statuscode:200&from=<ts>&to=<ts>
```

The capture exists if one of the rows (after the header row) has that
timestamp. Don't use `limit=-1` for this: it returns only the newest row, so
the check fails as soon as someone makes a newer capture. CDX can also answer
`429`, so wait and retry.

The index can trail a capture, so a miss soon after submitting proves
nothing. Check again later before submitting again.

## How it would fit

It would be one more destination in `netlify/functions/post-to-socials.mts`,
alongside Mastodon and Bluesky, using the same `syndication` Blobs record and
the same "skip what's done, retry what failed on the next deploy" loop:

1. **`src/pages/syndication.json.ts`:** add the linked page's URL (the
   `link` field of a links entry) to `links` items. Right now they only carry
   the title and this site's URL.
2. **Submit:** for a new link item, submit the URL to SPN2 and record the
   claimed timestamp in Blobs as *pending*, not *archived*.
3. **Confirm on a later deploy:** run the CDX check on pending records. Mark
   one *archived* only when CDX has that timestamp. If it's still missing
   after a day or so, submit again. The gap between deploys gives the index
   time to catch up.
4. **`ARCHIVE_ORG_KEYS`** env var (`access:secret`). Unset means skip, like
   the other destinations.

Watch out for:

- **The 7-day cutoff.** The function ignores items older than `MAX_AGE_DAYS`,
  so a pending capture must still be checked after its item ages out. Look
  pending records up in Blobs directly rather than through `fresh`.
- **Checks only run on deploys.** If I go weeks without deploying, pending
  captures wait. A daily Netlify scheduled function could run the checks on
  its own, but start without one.
- **Don't call the rebuild hook for archiving alone.** It's there so the
  "Join the conversation" links show up. A capture changes nothing on the
  page, at least until there's an "archived copy" link (see below).

## Showing the archived copy

Saving copies is only half of it: readers also need a way to get to them
once the original dies. There are two ways to do that.

### An "archived copy" link

Next to the link, show a second link to
`https://web.archive.org/web/<timestamp>/<url>`. Build it from the confirmed
timestamp only, never a claimed one. It's static, needs no function, and
readers can see where it goes. But they have to notice the original is dead
and pick the other link themselves.

### A redirect that checks first (what adactio.com does)

Jeremy built this at Indie Web Camp Nuremberg and wrote it up in
["Indie Web Camp Nuremberg"](https://adactio.com/journal/20589) (October
2023). He took the design from Remy Sharp's post on fixing link rot on his
own site: a client-side script reroutes outbound links, as a progressive
enhancement, to a server-side script that redirects to the Internet Archive
if the link is broken. Jeremy's addition is passing the post's date along.

**The client side.** His pages link straight to the linked page. A click
handler in his `global.js` swaps the link's `href` the moment it's clicked,
in the capture phase, for his own endpoint, adding the linked URL and the
date from the h-entry's `time.dt-published`:

```
/redirect?url=https%3A%2F%2Ffull-stack.netlify.com%2F&date=2019-08-01T10%3A29%3A10Z
```

The handler skips Cmd/Ctrl-clicks, links with a `target`, and links to
archive.org. Without JS, links simply go to the page, and hovering always
shows the real destination. After a click the swapped `href` stays in the
page, so a link you've already clicked shows the `/redirect` URL and the
others don't.

**The server side** (a PHP script; the steps are from his post):

1. Refuse requests that don't come from his own site, or that have no URL.
2. Request only the URL's response headers, with a **1-second** time limit.
3. On any error, a timeout included, give up and go to the URL.
4. If the status is OK, go to the URL.
5. If it's a redirect, check again with the URL it points to.
6. Otherwise ask archive.org's search for a snapshot near the post's date,
   or the latest one if there's no date. This request has **no** time limit.
7. If there's an archived copy, go to it. If not, go to the URL anyway.

So only a page that answers with an error status leads to the archive. A
site that's slow, down or gone from DNS sends readers to the original.

When I tried the endpoint in December 2026, each link twice:

| Link | Sent to | Time |
|---|---|---|
| full-stack.netlify.com (now `404`) | `web.archive.org/web/20190801003237/…` | 4.3s, 5.6s |
| developer.mozilla.org (live) | the original | 1.7s, 3.8s |
| a domain that doesn't exist | the original | 0.4s, 0.4s |

The second tries were no faster, so nothing seems to be cached. The capture
it picked is the closest real one to the post's date (`20190801102910`), as
the archive.org lookup would give. That lookup is the slow part.

It needs no stored timestamp. Asking archive.org for the snapshot nearest a
date, or opening `/web/<date>/<url>`, which redirects to the closest capture
too, reaches the copy made around the post's date, whether or not SPN2 told
the truth about it. The CDX check still matters for knowing a copy exists at
all, but not for linking to it.

Costs:

- **A check on every outbound click**, a second or more for live links and
  several for dead ones. Caching the answer for each URL, say for a day,
  would spare most clicks.
- **"Still works" is hard to judge.** A domain that's been taken over or
  parked answers `200` with different content and passes the check. Jeremy
  says there will always be false positives and false negatives.
- **New-tab clicks miss out.** Cmd/Ctrl-clicks go straight to the original,
  dead or not.
- **It's an open redirect** unless the endpoint refuses outside requests.
  Jeremy checks the request comes from his site; a reader later reported a
  `403` from the redirector in Safari Technology Preview, which a strict
  check could cause. Accepting only URLs that appear in an entry would be
  sturdier.

## Later

- Archive the links inside notes and articles too, and this site's own
  entry pages.
