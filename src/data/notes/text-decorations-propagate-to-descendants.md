---
pubDate: '2026-05-25T08:47:00+05:30'
updatedDate: '2026-12-10T16:12:44+05:30'
tags:
  - 'css'
  - 'text-decoration'
  - 'inheritance'
  - 'typography'
  - 'til'
mentions:
  - 'Paweł Grzybek'
syndication:
  bluesky: 'https://bsky.app/profile/arpit.codes/post/3mmnnyecnik2p'
---

Today I learned that text decorations aren't inherited. They propagate to their descendants. I picked this up from [Paweł Grzybek's post on Mastodon](https://mastodon.social/@pawelgrzybek/116623309838307564), where [Temani Afif](https://front-end.social/@css/116623467529621115) pointed it out.

The difference between propagation and inheritance is that the descendants don't get their own `text-decoration` property. So, the line, color, style and thickness are all determined by the ancestor where `text-decoration` was declared.

Take a link with a `span` inside it:

```html
<a href="/"><span>Home</span></a>
```

```css
/* UA stylesheet, roughly */
:any-link {
	text-decoration: underline;
}
```

The `span` renders underlined, but its computed `text-decoration-line` is `none`. The underline belongs to the `a` and is drawn across the `span`'s text.

A descendant can still declare its own `text-decoration`, but that creates an additional decoration on top, it doesn't modify or remove the ancestor's.

```css
span {
	color: red;
	text-decoration: none;
}
```

The text turns red, but the underline keeps the link's color and doesn't go away.
