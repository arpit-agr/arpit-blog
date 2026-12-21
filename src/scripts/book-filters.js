// The tag filter on /library/ and /antilibrary/: a multi-select toggle
// button group. Press a tag to show only books with it, press it again
// to drop it. With several pressed, a book shows if it has any of them;
// with none pressed, every book shows.

import { joinChosen } from '@utils/joinChosen';

// The gallery leaves the filter out when no tag is on two books.
const toolbar = document.querySelector('.book-filters [role="toolbar"]');
const buttons = Array.from(toolbar?.querySelectorAll('button') ?? []);
const list = document.querySelector('.book-list');
const books = Array.from(list.querySelectorAll(':scope > li'));
const summary = document.getElementById('books-results-summary');

// "Politics, Fiction, or Design": the "or" says it's a union.
const anyOf = new Intl.ListFormat('en', { type: 'disjunction' });

// Arrow keys between the buttons come from focusgroup. Where it isn't
// built in, load the polyfill; the check is the polyfill's own.
const supportsFocusgroup =
	'focusgroup' in HTMLElement.prototype ||
	'focusGroup' in HTMLElement.prototype;

if (toolbar && !supportsFocusgroup) {
	import('@microsoft/focusgroup-polyfill/shadowless').then(({ polyfill }) =>
		polyfill(toolbar),
	);
}

function pressedTags() {
	return buttons
		.filter((button) => button.getAttribute('aria-pressed') === 'true')
		.map((button) => button.value);
}

function matches(book, tags) {
	const bookTags = book.dataset.tags.split(',');
	return tags.length === 0 || tags.some((tag) => bookTags.includes(tag));
}

// The pressed tags first, with "or" between them ("Fiction or Essays"),
// as several widen the filter; then the rest, in their own order. The
// button with focus keeps it as it moves.
function arrangeButtons() {
	const focused = buttons.find((button) => button === document.activeElement);
	const pressed = (button) => button.getAttribute('aria-pressed') === 'true';
	toolbar.replaceChildren(
		...joinChosen(
			buttons.filter(pressed),
			buttons.filter((button) => !pressed(button)),
			'or',
		),
	);
	focused?.focus();
}

function showBooks(tags) {
	books.forEach((book) => (book.hidden = !matches(book, tags)));

	summarise(books.filter((book) => !book.hidden).length, tags);
}

// "6 books tagged Politics or Fiction", or "14 books" with none pressed.
// The heading is a live region, so screen readers hear it too.
function summarise(count, tags) {
	const total = document.createElement('strong');
	total.textContent = `${count} ${count === 1 ? 'book' : 'books'}`;

	const rest = tags.length > 0 ? ` tagged ${anyOf.format(tags)}` : '';
	summary.replaceChildren(total, rest);
}

// Covers further down load lazily. A filter can bring one up before it
// has, and the transition would capture it blank. So fetch them all once
// the filter is about to be used, and before animating, give the covers
// about to show a moment to decode (not long: a slow network won't hold
// the transition up).
const covers = books
	.map((book) => book.querySelector('img'))
	.filter((img) => img !== null);

// A lazy cover's sizes starts with "auto", which only a lazy image may
// use. Chrome doesn't fall back to the rest of the list for an eager one:
// it sizes it to the viewport and fetches the largest file. So drop
// "auto" (on the <source>s too) before making a cover eager.
function loadCovers() {
	for (const img of covers) {
		if (img.loading !== 'lazy') continue;
		for (const el of img.parentElement.querySelectorAll('source, img')) {
			el.sizes = el.sizes.replace(/^\s*auto\s*,\s*/, '');
		}
		img.loading = 'eager';
	}
}

function coversReady(tags) {
	const shown = covers.filter((img) => matches(img.closest('li'), tags));
	return Promise.race([
		Promise.allSettled(shown.map((img) => img.decode())),
		new Promise((resolve) => setTimeout(resolve, 300)),
	]);
}

toolbar?.addEventListener('pointerenter', loadCovers, { once: true });
toolbar?.addEventListener('focusin', loadCovers, { once: true });

let latestTransition = null;

toolbar?.addEventListener('click', async (event) => {
	const button = event.target.closest('button');
	if (!button) return;

	const pressed = button.getAttribute('aria-pressed') === 'true';
	button.setAttribute('aria-pressed', String(!pressed));
	arrangeButtons();

	if (!document.startViewTransition) {
		showBooks(pressedTags());
		return;
	}

	await coversReady(pressedTags());

	// Only the books animate. While the class is on, the page itself isn't
	// snapshotted (book-list.css), so the chips and the summary update in
	// place instead of cross-fading. Not scoped to the list with
	// list.startViewTransition(): in Chrome that aborts transitions that
	// hide books ("Prepaint layout check failed").
	document.documentElement.classList.add('filtering-books');

	// A second press before the first transition ends skips it. Each
	// update reads the buttons as they are when it runs, so the last one
	// matches them; the rejections the skip raises can be ignored. Only
	// the latest transition takes the class off when it ends.
	const transition = document.startViewTransition(() =>
		showBooks(pressedTags()),
	);
	latestTransition = transition;
	transition.ready.catch(() => {});
	transition.updateCallbackDone.catch(() => {});
	transition.finished
		.catch(() => {})
		.then(() => {
			if (transition !== latestTransition) return;
			document.documentElement.classList.remove('filtering-books');
		});
});
