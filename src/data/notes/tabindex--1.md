---
pubDate: '2026-09-02T15:56:00+05:30'
tags:
  - 'html'
  - 'accessibility'
  - 'keyboard-navigation'
---

`tabindex="-1"` (or any negative value) makes an element focusable if it isn't already, and removes it from the tab order. It can still receive focus programmatically or by click, but not via the <kbd>Tab</kbd> key.

One place you probably don't need it any more is on [skip link targets](/notes/2026/05/tabindex-skip-link-targets/).
