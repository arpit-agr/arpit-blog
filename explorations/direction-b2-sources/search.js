// Search for the prototype: the live site's src/scripts/search.js, adapted to this layout and to a sub-folder.
// Same engine (Pagefind), same behaviour: results as you type, ?q= in the URL, DuckDuckGo when JavaScript is off.
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);
const KIND = { notes: 'Note', links: 'Link', articles: 'Article' };
const fmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
let pagefind;
async function lib() {
	if (!pagefind) {
		pagefind = await import('./pagefind/pagefind.js');
		await pagefind.options({ baseUrl: new URL('./', import.meta.url).pathname, excerptLength: 30 });
	}
	return pagefind;
}
const form = document.getElementById('search-form');
const input = document.getElementById('search-term');
const box = document.getElementById('search-results');
const count = document.getElementById('search-results-count');
const list = document.getElementById('search-results-list');
function item(r) {
	const kind = r.filters.collection?.[0];
	const site = r.meta.site ? ` <span class="src">${esc(r.meta.site)}</span>` : '';
	const excerpt = r.excerpt.replace(/</g, '&lt;').replace(/&lt;mark>/g, '<mark>').replace(/&lt;\/mark>/g, '</mark>');
	return `<li class="result"><h3 class="t"><a href="${esc(r.url)}">${esc(r.meta.title || r.url)}</a>${site}</h3><p class="excerpt">${excerpt}</p><p class="foot">${KIND[kind] || ''} · <time datetime="${esc(r.meta.date)}">${fmt.format(new Date(r.meta.date))}</time></p></li>`;
}
async function run(q) {
	q = q.trim();
	if (q.length < 2) { box.hidden = true; list.innerHTML = ''; document.title = "Search · Arpit's Blog"; return; }
	box.hidden = false;
	count.textContent = `Searching for “${q}”…`;
	const pf = await lib();
	const res = await pf.search(q);
	if (input.value.trim() !== q) return; // a newer query is on its way
	const data = await Promise.all(res.results.slice(0, 30).map((r) => r.data()));
	list.innerHTML = data.map(item).join('');
	const n = res.results.length;
	count.textContent = n ? `${n} result${n === 1 ? '' : 's'} for “${q}”${n > 30 ? ', showing the first 30' : ''}` : `No matches for “${q}”`;
	document.title = `${count.textContent} · Search · Arpit's Blog`;
}
const later = debounce(run, 250);
form.addEventListener('submit', (e) => { e.preventDefault(); run(input.value); });
input.addEventListener('input', () => {
	const url = new URL(location);
	input.value ? url.searchParams.set('q', input.value) : url.searchParams.delete('q');
	history.replaceState(null, '', url);
	later(input.value);
});
const initial = new URLSearchParams(location.search).get('q');
if (initial) { input.value = initial; run(initial); }
