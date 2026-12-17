# Micropub (parked)

An endpoint so apps like [Quill](https://quill.p3k.io/) or an iOS Shortcut
can post a note to this site, the way
[adactio.com](https://adactio.com/) takes posts at `adactio.com/micropub`.

Parked in December 2026: even a short note takes me a while to think over,
so posting the moment something occurs to me isn't what holds notes back.
Worth picking up if I find notes stuck on my phone that I'd have published
from there.

The code is written and tested, but it's kept on the `micropub` branch, not
on `main`. Nothing on the live site mentions it.

## How it works

1. **Discovery.** An app fetches the homepage and reads three `<link>` tags:
   where to sign in, where to get a token, and where to send posts.
2. **IndieAuth.** The app sends me to an IndieAuth server, which checks I own
   arpit.blog (indieauth.com does it through the `rel="me"` link to GitHub,
   which has to link back), then gives the app an access token.
3. **Micropub.** The app POSTs the note with that token to `/micropub`, a
   Netlify function. The function checks the token, commits
   `src/data/notes/<slug>.md` to GitHub and answers `202 Accepted` with the
   note's future URL. The commit triggers the normal build, and the deploy
   posts the note to Mastodon and Bluesky through `post-to-socials.mts`.

Specs: [Micropub](https://www.w3.org/TR/micropub/) (W3C Recommendation, 2017),
[IndieAuth](https://indieauth.spec.indieweb.org/) (Living Standard, 2024). An
interactive explainer of the whole flow is in
`~/Projects/explainers/micropub-and-indieauth.html`, outside this repo.

## What's on the branch

- `src/utils/micropub.ts`: turns a request (form, multipart or JSON) into a
  note file. Pure functions, no HTTP.
- `src/utils/micropub.test.ts`: tests for the above. They run with
  `npm test`.
- `netlify/functions/micropub.mts`: the endpoint at `/micropub`. It handles
  auth, `q=config` and `q=syndicate-to`, slug clashes, and the GitHub commit.
- `src/components/BaseHead.astro`: the three discovery links.

## Decisions in the code

- **Notes only.** A request with a `name` is an article, and is refused.
- **At least one tag**, because the notes schema requires one. Categories are
  normalised to the schema's form: `#Web Platform` becomes `web-platform`.
- **Everything is validated before answering `202`.** The spec requires it,
  and it matters more here than on most sites: a file that fails the schema
  would break every build after it, while the app had already been told the
  post was accepted.
- **`202`, not `201`.** The page only exists after the build deploys.
- **Slug**: `mp-slug` if the app sends one, otherwise the note's first six
  words. `-2`, `-3` and so on are added if that name is taken.
- **`pubDate`** is written in India time (`+05:30`), in the same quoted format
  as hand-written notes. `post-status=draft` becomes `draft: true`.
- **Two ways to authenticate:**
  - `MICROPUB_TOKEN`: a fixed secret, for Shortcuts and scripts.
  - `TOKEN_ENDPOINT`: for IndieAuth apps. The function sends the token there
    as a Bearer GET and checks the answer's `me` is `https://arpit.blog/` and
    its `scope` includes `create`.
- **Error codes follow the spec:** no token is `401 unauthorized`, a token for
  another site is `403 forbidden`, a token without `create` is
  `401 insufficient_scope`, and a bad request is `400 invalid_request`.

## Turning it on

1. Merge the `micropub` branch into `main`. Run `npm run build`: the schema
   and the endpoint may have drifted apart.
2. In Netlify, set the environment variables:
   - `GITHUB_TOKEN`: a fine-grained token with Contents read/write on this
     repo only.
   - `TOKEN_ENDPOINT`: whatever the head's `rel="token_endpoint"` link points
     at.
   - `MICROPUB_TOKEN`: optional, a long random string.
3. Set the GitHub profile's website field to `https://arpit.blog`, so the
   `rel="me"` link goes both ways.
4. Deploy, sign in at Quill with `arpit.blog`, and post a tagged note. A
   commit should appear on `main`, and the note should go live after the
   build. [micropub.rocks](https://micropub.rocks/) tests the endpoint
   against the spec.

## Check first

- **indieauth.com is being retired.** In December 2026 its page carried a
  deprecation notice: people's own sites should move to
  [IndieKey](https://indiekey.id/) (passkey sign-in), with "plenty of notice"
  promised before shutdown. If it's gone, point the two head links at the
  replacement and update `TOKEN_ENDPOINT`.
- **Token checking may need updating.** The function checks tokens with a
  GET to the token endpoint, which is what tokens.indieauth.com answers. The
  current IndieAuth spec checks tokens with a POST of `token=…` to an
  introspection endpoint, found through a `rel="indieauth-metadata"` link.
  A newer server may only offer that.

## Not built

- Photos (multipart files, or a media endpoint).
- Update and delete (JSON only in the spec), and `q=source`, which updates
  need.
- Articles and links.
- `mp-syndicate-to`. Syndication happens on every deploy anyway.
