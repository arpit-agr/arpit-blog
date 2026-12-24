---
title: 'Underlining Links With CSS'
pubDate: '2026-02-25T17:15:00+05:30'
link: 'https://www.alwaystwisted.com/articles/underlining-links-with-css'
byline: 'Stuart Robson'
tags:
  - 'css'
  - 'text-decoration'
  - 'typography'
  - 'til'
---

Today I learned about the CSS property `text-underline-position`. As Stuart mentions, <q>the `under` value forces the underline to sit below all the descenders, giving you a consistent baseline.</q>

```css
a {
	text-underline-position: under;
}
```

To move the underline further from the text, there's also [`text-underline-offset`](/notes/2024/01/text-underline-offset/).
