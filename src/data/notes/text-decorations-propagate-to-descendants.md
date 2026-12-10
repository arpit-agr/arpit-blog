---
pubDate: '2026-05-25T08:47:00+05:30'
tags:
  - 'css'
  - 'text-decoration'
  - 'til'
mentions:
  - 'Paweł Grzybek'
---

Today I learned that text decorations propagate to their descendants, they aren't inherited, via [Paweł Grzybek's post on Mastodon](https://mastodon.social/@pawelgrzybek/116623309838307564), where [Temani Afif pointed it out](https://front-end.social/@css/116623467529621115).

The difference between propagation and inheritance is that the descendants don't get their own `text-decoration` property. So, the line, color, style and thickness are all determined by the ancestor where `text-decoration` was declared.

A descendant can still declare its own `text-decoration`, but that creates an additional decoration on top, it doesn't modify or remove the ancestor's.
