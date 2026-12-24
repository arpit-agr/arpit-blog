---
pubDate: '2025-08-13T10:33:00+05:30'
updatedDate: '2026-12-24T16:09:00+05:30'
tags:
  - 'theme-color'
  - 'html'
  - 'css'
  - 'custom-properties'
mentions:
  - 'Manuel Matuzović'
---

I was reading [Manuel Matuzović's article on meta theme
color](https://css-tricks.com/meta-theme-color-and-trickery/#aa-custom-properties)
and came across this snippet:

```html title="index.html" 'content="var(--theme)"'
<style>
	:root {
		--theme: blue;
	}
</style>
<meta name="theme-color" content="var(--theme)" />
```

I wish it was possible to access custom properties outside the `<style>` tag in the `<head>`. It would keep things <i>DRY</i>.

Update: [Safari 26 no longer supports the `theme-color` meta tag](/articles/2025/11/safari-drops-support-theme-color/).
