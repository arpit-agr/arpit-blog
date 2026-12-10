// The tag filter on /library/ and /antilibrary/: a multi-select toggle
// button group. Press a tag to show only books with it, press it again
// to drop it. With several pressed, a book shows if it has any of them;
// with none pressed, every book shows.

// The gallery leaves the filter out when no tag is on two books.
const toolbar = document.querySelector('.book-filters [role="toolbar"]');
const buttons = Array.from(toolbar?.querySelectorAll('button') ?? []);
const books = Array.from(document.querySelectorAll('.book-list li'));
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

function showBooks(tags) {
	books.forEach((book) => {
		const bookTags = book.dataset.tags.split(',');
		const shown =
			tags.length === 0 || tags.some((tag) => bookTags.includes(tag));
		book.hidden = !shown;
	});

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

toolbar?.addEventListener('click', (event) => {
	const button = event.target.closest('button');
	if (!button) return;

	const pressed = button.getAttribute('aria-pressed') === 'true';
	button.setAttribute('aria-pressed', String(!pressed));

	if (!document.startViewTransition) {
		showBooks(pressedTags());
		return;
	}

	// A second press before the first transition ends skips it. Each
	// update reads the buttons as they are when it runs, so the last one
	// matches them; the rejections the skip raises can be ignored.
	const transition = document.startViewTransition(() =>
		showBooks(pressedTags()),
	);
	transition.ready.catch(() => {});
	transition.finished.catch(() => {});
	transition.updateCallbackDone.catch(() => {});
});
