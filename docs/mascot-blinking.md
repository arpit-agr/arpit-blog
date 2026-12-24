# Endless blinking for the mascot (parked)

A sketch for letting the masthead's mascot blink for as long as the page is
open, with a click to put it to sleep.

Parked in December 2026, to mull over. Nothing below is built.

## Why it blinks only once

Each flower blinks once per page load, within five seconds.
[WCAG 2.2.2 Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)
(Level A) covers any movement that starts by itself, lasts more than five
seconds and sits beside other content: people need a way to pause, stop or
hide it. Small or decorative movement isn't excepted. The people it's for are
those who find it hard to read next to something that moves.

`prefers-reduced-motion` already turns the blinking off, but that only helps
people who know about the setting. I wouldn't count it as the way to stop it.

## The idea: click to sleep

- It blinks every 8 seconds or so, for ever.
- Clicking it puts it to sleep, nightcap and all. Clicking again wakes it.
  That's the pause button, as part of the character.

What it takes:

- A real `<button>` around the drawing, with a name such as "Put the mascot to
  sleep" and `aria-pressed`, a visible focus style, and a target of at least
  24 by 24 pixels. The drawing is only decoration now, so check how it's
  hidden from screen readers.
- The sleeping pose is already in the page: `mastheadPair()` in
  `src/utils/mascot.ts` draws both `.by-day` and `.by-night`. `mascot.css`
  picks one by colour scheme, and would need to go by the button too.
- A small script to toggle it and remember the choice between pages
  (`localStorage`), applied before the first paint so it doesn't fall asleep
  again on every page. Without JavaScript there's no way to stop it, so keep
  the single blink there.
- The "z"s stop within five seconds, and should still do so.
- Decide what the button does in a dark scheme, where it's already asleep:
  wake it up, or not be there.
- On phones it's small (under 60px tall) and right above the search box, so
  check that it isn't pressed by accident. On the narrowest ones it's hidden,
  so there's nothing to stop.

## Also to fix: the wave

While it's pointed at, the mascot waves for as long as the pointer stays
(`--waves: infinite` in `mascot.css`). The same W3C page counts movement that
starts on hover as starting by itself, so the wave should end within five
seconds too. This doesn't depend on the rest.

## Tried and reverted

Staying within five seconds, but livelier: a double blink at 2 seconds and
another at 4.6, plus a blink whenever it's pointed at.
