// Direction B2, Sources variant. B2's Sources index and pages rebuilt on the information-architecture variant's lighter model.
// Sources come from frontmatter (by, via, mentions, link, tags), the library's authors and the links and names in each post. No list is maintained.
// Reads src/ read-only; writes only to explorations/direction-b2-sources/out/. Run from the repo root:
//   node explorations/direction-b2-sources/build.mjs && node_modules/.bin/pagefind --site explorations/direction-b2-sources/out
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import MarkdownIt from 'markdown-it';
import { createHighlighter } from 'shiki';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const DATA = join(ROOT, 'src', 'data');
const OUT = join(HERE, 'out');
const J = (f) => JSON.parse(readFileSync(join(HERE, 'data', f), 'utf8'));
const FM = J('frontmatter-edits.json').edits; // stands in for one-time edits to the posts' frontmatter
const { collections: COLLECTIONS } = J('collections.json');
const TOPICS = J('topics.json');
const SOCIAL = J('social.json');
const PAGE_SIZE = 20;
const BOOKS = JSON.parse(readFileSync(join(DATA, 'books.json'), 'utf8')); // the library's authors are known names too
const OWN = /(^|\.)arpit\.(blog|codes)$/;
// Hosts that carry many unrelated authors. A code constant, not content data: it changes when the web does, not when you post.
const PLATFORMS = new Set(['youtube.com', 'github.com', 'x.com', 'twitter.com', 'mastodon.social', 'bsky.app', 'codepen.io', 'medium.com', 'en.wikipedia.org', 'front-end.social', 'linkedin.com', 'stackoverflow.com', 'example.com']);

/* ---------- load ---------- */
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.mdx?$/.test(f) ? [p] : []; });
function load() {
	const all = ['notes', 'articles', 'links'].flatMap((c) => walk(join(DATA, c)).map((file) => {
		const raw = readFileSync(file, 'utf8');
		const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
		const rel = relative(DATA, file);
		let id = rel.slice(c.length + 1).replace(/\.mdx?$/, '');
		if (id.endsWith('/index')) id = id.slice(0, -6);
		return { rel, file, dir: dirname(file), collection: c, id, data: YAML.parse(m[1]), body: m[2] };
	}));
	const es = all.filter((e) => e.data.draft !== true);
	for (const e of es) {
		const fx = FM[e.rel];
		if (fx?.by) e.data.by = fx.by;
		if (fx?.title) e.data.title = fx.title;
		if (fx?.['via.label']) e.data.via = { ...e.data.via, label: fx['via.label'] };
		const ts = String(e.data.pubDate);
		e.date = new Date(ts);
		e.url = `/${e.collection}/${ts.slice(0, 4)}/${ts.slice(5, 7)}/${e.id}/`;
		e.page = `${e.collection}-${e.id.replace(/\//g, '-')}.html`;
		e.tags = e.data.tags || [];
		e.by = [].concat(e.data.by || []);
		e.mentions = [].concat(fx?.mentions || e.data.mentions || []);
		e.title = e.data.title;
		e.site = e.data.link ? host(e.data.link) : null;
	}
	return es.sort((a, b) => b.date - a.date);
}

/* ---------- helpers ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...o }).format(d);
const dayKey = (d) => fmt(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
const dayLabel = (d) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = (d) => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' });
const timeLabel = (d) => fmt(d, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', ' ');
function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const plain = (s) => s.replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]*)`/g, (_, c) => c.replace(/</g, '\u0000')).replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, ' ').replace(/\u0000/g, '<').replace(/[*_]/g, '');
function firstSentence(body) {
	const p = body.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !/^(```|<|>|!\[|\||import )/.test(s)) || '';
	const t = plain(p).replace(/\s+/g, ' ').trim();
	const s = (t.match(/^.+?[.?!:](?=\s|$)/) || [t])[0];
	return s.length > 90 ? s.slice(0, s.lastIndexOf(' ', 87)) + '…' : s;
}
const nameOf = (e) => (e.collection === 'notes' ? firstSentence(e.body) : e.title);
const prettyHost = (h) => (h === 'youtube.com' ? 'YouTube' : h);

/* ---------- markdown ---------- */
const fenceLangs = new Set();
let hl;
const md = new MarkdownIt({
	html: true, linkify: false, typographer: true,
	highlight: (code, lang) => {
		const l = hl.getLoadedLanguages().includes(lang) ? lang : 'text';
		return hl.codeToHtml(code, { lang: l, themes: { light: 'github-light', dark: 'github-dark' }, defaultColor: false })
			.replace('<pre ', `<pre tabindex="0" data-lang="${esc(lang || '')}" `);
	},
});
function render(e, ctx, uid) {
	let body = e.body.replace(/^import .*$/gm, '');
	const notes = [];
	body = body.replace(/^\[\^(\w+)\]:[ \t]*((?:.*)(?:\n(?:[ \t]{2,}|\t).*)*)/gm, (all, k, text) => { notes.push([k, text.replace(/\n\s+/g, ' ').trim()]); return ''; });
	const order = notes.map((n) => n[0]);
	body = body.replace(/\[\^(\w+)\]/g, (all, k) => { const n = order.indexOf(k) + 1; return n ? `<sup><a href="#fn-${uid}-${k}" id="ref-${uid}-${k}" aria-label="Footnote ${n}">${n}</a></sup>` : all; });
	body = body.replace(/^(\s*<.*|\t+.*)$/gm, (line) => line.replace(/\[([^\]]+)\]\(<?([^)>\s]+)>?\)/g, '<a href="$2">$1</a>').replace(/(^|[\s(])_([^_]+)_(?=[\s).,]|$)/g, '$1<em>$2</em>'));
	body = body.replace(/!\[([^\]]*)\]\(\.\/([^)]+)\)/g, (all, alt, f) => { const src = join(e.dir, f); const name = `${e.id.replace(/\//g, '-')}-${f}`; if (existsSync(src)) copyFileSync(src, join(OUT, 'img', name)); return `![${alt}](img/${name})`; });
	let html = md.render(body);
	if (notes.length) html += `<section class="footnotes" aria-label="Footnotes"><ol>${notes.map(([k, t]) => `<li id="fn-${uid}-${k}">${md.renderInline(t)} <a href="#ref-${uid}-${k}" aria-label="Back to reference ${order.indexOf(k) + 1}">↩</a></li>`).join('')}</ol></section>`;
	return html.replace(/href="([^"]+)"/g, (all, href) => {
		const p = href.replace(/^https?:\/\/(www\.)?arpit\.blog/, '').replace(/[?#].*$/, '').replace(/\/?$/, '/');
		const t = href.match(/^(https?:\/\/(www\.)?arpit\.blog)?\//) && ctx.byUrl.get(p);
		return t ? `href="${t.page}"` : all;
	});
}

/* ---------- sources, from frontmatter, the library and the text ---------- */
// People are the names in by, via and mentions, plus the authors in the library (books.json). There is no other list.
// Publications are domains: a link's, a via that names a publication, or a domain cited in the text.
// Each entry counts once per source, under its closest relationship: linked, then via, then mentioned (people) or cited (publications).
const RANK = ['linked', 'via', 'mentioned', 'cited'];
const WORD = { linked: 'linked', via: 'sent me', mentioned: 'mentioned', cited: 'cited' };
const deacc = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '');
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isPubVia = (v) => /\.|\bBlog\b/.test(v.label); // "web.dev", "kottke.org", "Frontend Masters Blog"; everything else is a person
const bodyLinks = (e) => [...e.body.matchAll(/\[([^\]]*)\]\(<?(https?:\/\/[^)\s>]+)|href="(https?:[^"]+)"/g)].map((m) => ({ text: m[1] ? plain(m[1]).trim() : '', host: host(m[2] || m[3]) }));
function sentenceAt(t, i) {
	let a = Math.max(t.lastIndexOf('. ', i), t.lastIndexOf('? ', i), t.lastIndexOf('! ', i), t.lastIndexOf('\n\n', i));
	a = a < 0 ? 0 : a + 1;
	let b = t.slice(i).search(/[.?!:](\s|$)|\n\s*\n/);
	b = b < 0 ? t.length : i + b + 1;
	let s = t.slice(a, b).replace(/^[\s#>*-]+/, '').replace(/\s+/g, ' ').trim();
	if (s.length > 200) { const j = i - a; if (j > 110) s = '…' + s.slice(j - 90); if (s.length > 200) s = s.slice(0, s.lastIndexOf(' ', 195)) + '…'; }
	return s;
}
function linkSources(es, tags) {
	const people = new Map(), pubs = new Map();
	const person = (name) => { const s = slugify(name); if (!people.has(s)) people.set(s, { type: 'person', slug: s, name, url: null, books: [], declared: false, entries: new Map(), how: new Map() }); return people.get(s); };
	const pub = (h) => { if (!pubs.has(h)) pubs.set(h, { type: 'pub', slug: h.replace(/[^a-z0-9]+/g, '-'), name: h, host: h, entries: new Map(), how: new Map() }); return pubs.get(h); };
	const add = (s, e, r, how) => { if (!s.entries.has(e)) s.entries.set(e, new Set()); s.entries.get(e).add(r); if (how && !s.how.has(e)) s.how.set(e, how); };
	// 1. names: from frontmatter, then the library
	for (const e of es) {
		for (const n of [...e.by, ...e.mentions]) person(n).declared = true;
		if (e.data.via && !isPubVia(e.data.via)) { const p = person(e.data.via.label); p.declared = true; p.url ||= `https://${host(e.data.via.url)}/`; }
	}
	for (const b of BOOKS) for (const n of String(b.author).replace(/\(.*?\)/g, '').split(',').map((s) => s.trim()).filter(Boolean)) person(n).books.push(b);
	// 2. whose site is a domain? All its links are by one person, and there are two or more of them or the domain carries their name.
	const linksAt = new Map();
	for (const e of es) if (e.site) { if (!linksAt.has(e.site)) linksAt.set(e.site, []); linksAt.get(e.site).push(e); }
	// e.g. daverupert.com, bram.us, nicchan.me, ky.fyi, matuzo.at
	const named = (p, h) => {
		const label = h.split('.').slice(0, -1).join('').replace(/[^a-z]/g, '');
		const t = deacc(p.name).toLowerCase().split(/[^a-z]+/).filter(Boolean);
		return t.includes(label) || label.includes(t.join('')) || t.some((x) => (x.length >= 5 && label.includes(x)) || (label.length >= 4 && x.startsWith(label)));
	};
	// a single link with a single author, to a domain nothing else refers to: credit the author, not the domain
	const elsewhere = new Set(es.flatMap((e) => [...bodyLinks(e).map((l) => l.host), ...(e.data.via && isPubVia(e.data.via) ? [host(e.data.via.url)] : [])]));
	const owner = new Map();
	const ownerOf = (h) => {
		if (owner.has(h)) return owner.get(h);
		let o = null;
		const l = linksAt.get(h);
		if (l) { if (new Set(l.map((e) => e.by.join('+'))).size === 1 && l[0].by.length === 1) { const p = people.get(slugify(l[0].by[0])); if (l.length >= 2 || named(p, h) || !elsewhere.has(h)) o = p; } }
		else o = [...people.values()].find((p) => named(p, h)) || null;
		owner.set(h, o);
		return o;
	};
	const skip = (h) => !h || PLATFORMS.has(h) || OWN.test(h);
	// 3. relationships
	const rx = new Map([...people.values()].map((p) => [p, new RegExp(`(^|[^\\p{L}])${reEsc(deacc(p.name))}(?![\\p{L}])`, 'u')]));
	for (const e of es) {
		for (const n of e.by) add(person(n), e, 'linked');
		if (e.data.via) isPubVia(e.data.via) ? add(pub(host(e.data.via.url)), e, 'via') : add(person(e.data.via.label), e, 'via');
		if (e.site && !skip(e.site) && !ownerOf(e.site)) add(pub(e.site), e, 'linked');
		// only my own words: quoted passages are someone else's
		const text = plain(e.body.replace(/^\s*>.*$/gm, ' ').replace(/<blockquote[\s\S]*?<\/blockquote>/g, ' ')).normalize('NFC'), flat = deacc(text);
		for (const p of people.values()) { const m = flat.match(rx.get(p)); if (m) add(p, e, 'mentioned', { q: sentenceAt(text, m.index + m[1].length) }); }
		for (const n of e.mentions) add(person(n), e, 'mentioned', { note: 'named in the post' });
		for (const l of bodyLinks(e)) {
			if (skip(l.host) || l.host === e.site) continue;
			const o = ownerOf(l.host);
			if (o) add(o, e, 'mentioned', { note: `links to ${l.host}` });
			else add(pub(l.host), e, 'cited', { note: l.text ? `links to it as “${l.text}”` : `links to ${l.host}` });
		}
		for (const t of e.tags) if (people.has(t)) add(people.get(t), e, 'mentioned', { note: `tagged ${t}` });
	}
	// 4. counts: one per entry, under its closest relationship
	const finish = (s) => {
		s.list = [...s.entries.keys()].sort((a, b) => b.date - a.date);
		s.rank = (e) => RANK.find((r) => s.entries.get(e).has(r));
		s.counts = Object.fromEntries(RANK.map((r) => [r, s.list.filter((e) => s.rank(e) === r).length]));
		s.total = s.list.length;
		if (s.total !== RANK.reduce((n, r) => n + s.counts[r], 0)) throw new Error(`count mismatch for ${s.name}`);
		s.tagged = !!tags[s.slug];
		s.page = s.total >= 2 || s.tagged ? `source-${s.slug}.html` : null;
		return s;
	};
	const order = (a, b) => b.total - a.total || a.name.localeCompare(b.name);
	const P = [...people.values()].filter((p) => p.entries.size).map(finish).sort(order);
	const Q = [...pubs.values()].map(finish).sort(order);
	for (const p of P) p.homes = [...owner].filter(([h, o]) => o === p && ((linksAt.get(h)?.length || 0) >= 2 || named(p, h))).map(([h]) => h);
	return { people: P, pubs: Q };
}

/* ---------- page parts ---------- */
const BANNER = readFileSync(join(ROOT, 'src/images/banner.svg'), 'utf8')
	.replace(/<svg[\s\S]*?>/, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 958 131" class="banner" aria-hidden="true" focusable="false">')
	.replace(/\sfill="#ffb800"/g, '');
const NAV = [['index.html', 'Home'], ['notes.html', 'Notes'], ['links.html', 'Links'], ['articles.html', 'Articles']];
function layout({ title, body, current, ctx, head = '' }) {
	const onSearch = current === 'search.html';
	return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}${title === "Arpit's Blog" ? '' : " · Arpit's Blog"}</title><link rel="stylesheet" href="site.css">${head}</head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="masthead"><div class="frame">
<a class="brand" href="index.html" aria-label="Arpit's Blog, home">${BANNER}</a>
<p class="tagline">The online home of <a href="https://arpit.codes/">Arpit Agrawal</a>, a web designer-developer from India.</p>
<div class="bar"><nav aria-label="Main"><ul>${NAV.map(([h, l]) => `<li><a href="${h}"${current === h ? ' aria-current="page"' : ''}>${l}</a></li>`).join('')}</ul></nav>
${onSearch ? '' : `<search class="find"><form action="search.html" method="get"><label for="q" class="vh">Search this site</label><input id="q" type="search" name="q" placeholder="Search" autocomplete="off"><button type="submit">Search</button></form></search>`}</div>
</div></header>
<div class="frame cols"><main id="main">${body}</main>${sidebar(ctx)}</div>
<footer class="site"><div class="frame"><p><a href="https://arpit.blog/archive/">Archive</a> · <a href="https://arpit.blog/library/">Library</a> · <a href="https://arpit.blog/antilibrary/">Antilibrary</a></p>
<p class="proto">Direction B2, Sources variant: B2's Sources index and pages, rebuilt from frontmatter, the library and the text instead of hand-kept lists. Built from arpit.blog's published content by <code>explorations/direction-b2-sources/build.mjs</code>.</p></div></footer></body></html>`;
}
// The sidebar is for exploring. Each link appears here and nowhere else in the page chrome.
function sidebar(ctx) {
	const top = ctx.people.slice(0, 3);
	return `<aside class="side" aria-label="Explore">
<section aria-labelledby="sb-topics"><h2 id="sb-topics">Topics</h2><ul class="topics">${TOPICS.featured.map((t) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${ctx.tags[t].length}</span></li>`).join('')}</ul><p class="more"><a href="topics.html">All topics</a></p></section>
<section aria-labelledby="sb-src"><h2 id="sb-src">Sources</h2><p>Whose work I read, share and cite: most often ${top.map((p) => `<a href="${p.page}">${esc(p.name)}</a>`).join(', ')}.</p><p class="more"><a href="sources.html">All ${ctx.people.length} people and ${ctx.pubs.filter((p) => p.total > 1 || p.rank(p.list[0]) !== 'cited').length} publications</a></p></section>
<section aria-labelledby="sb-coll"><h2 id="sb-coll">Collections</h2><ul class="plainlist">${COLLECTIONS.map((c) => `<li><a href="collection-${c.slug}.html">${esc(c.title)}</a> <span class="n">${ctx.collEntries.get(c).length}</span></li>`).join('')}</ul></section>
<section aria-labelledby="sb-about"><h2 id="sb-about">About</h2><div class="me"><img src="arpit.png" alt="" width="56" height="56"><p><a href="https://arpit.codes/">Arpit Agrawal</a><br><a href="mailto:hello@arpit.codes">hello@arpit.codes</a></p></div></section>
<section aria-labelledby="sb-else"><h2 id="sb-else">Elsewhere</h2><ul class="inline">${SOCIAL.elsewhere.map(([l, h]) => `<li><a href="${h}" rel="me">${l}</a></li>`).join('')}</ul></section>
<section aria-labelledby="sb-sub"><h2 id="sb-sub">Subscribe</h2><ul class="inline">${SOCIAL.feeds.map(([l, h]) => `<li><a href="${h}" type="application/rss+xml">${l}<span class="vh"> RSS feed</span></a></li>`).join('')}</ul></section>
</aside>`;
}
let PERSON_TAGS = new Set();
const srcLink = (s, label) => (s?.page ? `<a href="${s.page}">${esc(label)}</a>` : s?.url ? `<a href="${esc(s.url)}">${esc(label)}</a>` : esc(label));
// Credits are how readers reach Sources from an entry: by, via, and the people with a page whom the entry mentions.
function credits(e, ctx) {
	const out = [];
	if (e.by.length) out.push(`by ${e.by.map((n) => srcLink(ctx.personBy.get(slugify(n)), n)).join(', ')}`);
	if (e.data.via) { const v = e.data.via; const s = isPubVia(v) ? ctx.pubBy.get(host(v.url)) : ctx.personBy.get(slugify(v.label)); out.push(`via ${s?.page ? `<a href="${s.page}">${esc(v.label)}</a>` : `<a href="${esc(v.url)}">${esc(v.label)}</a>`}`); }
	const men = ctx.people.filter((p) => p.page && p.entries.has(e) && p.rank(e) === 'mentioned');
	if (men.length) out.push(`mentions ${men.map((p) => `<a href="${p.page}">${esc(p.name)}</a>`).join(', ')}`);
	return out;
}
const topicTags = (e) => e.tags.filter((t) => !PERSON_TAGS.has(t));
const tagLinks = (e) => topicTags(e).map((t) => `<a href="tag-${t}.html"><span class="vh">Topic: </span>${esc(t)}</a>`).join(', ');
function siteLabel(ctx, e) { const s = ctx.pubBy.get(e.site); return s?.page ? `<a href="${s.page}">${esc(prettyHost(e.site))}</a>` : esc(prettyHost(e.site)); }
function linkHead(e, H, ctx) {
	return `<${H} class="t"><a href="${esc(e.data.link)}" data-pagefind-meta="title">${esc(e.title)}</a> <span class="src" data-pagefind-meta="site">(${siteLabel(ctx, e)})</span></${H}>`;
}
function entryHTML(e, ctx, { level = 3 } = {}) {
	const uid = e.page.replace(/\W/g, '').slice(0, 24);
	const H = `h${level}`;
	let head;
	if (e.collection === 'links') head = linkHead(e, H, ctx);
	else if (e.collection === 'articles') head = `<${H} class="t"><a href="${e.page}">${esc(e.title)}</a></${H}>`;
	else head = `<${H} class="vh">${esc(firstSentence(e.body))}</${H}>`;
	const coll = ctx.inCollection.get(e);
	const meta = [
		`<a class="perma" href="${e.page}"><time datetime="${e.data.pubDate}">${timeLabel(e.date)}</time><span class="vh">, ${esc(dayLabel(e.date))}, permalink to ${esc(nameOf(e))}</span></a>`,
		...credits(e, ctx),
		...(coll ? [`in <a href="collection-${coll.c.slug}.html">${esc(coll.c.title)}</a>`] : []),
		...(e.tags.length ? [tagLinks(e)] : []),
	];
	return `<article class="entry e-${e.collection}">${head}<div class="body">${render(e, ctx, uid)}</div><p class="foot">${meta.join(' <span class="sep" aria-hidden="true">/</span> ')}</p></article>`;
}
function log(list, ctx) {
	const days = new Map();
	for (const e of list) { const k = dayKey(e.date); if (!days.has(k)) days.set(k, []); days.get(k).push(e); }
	return [...days.values()].map((l) => `<section class="day" aria-labelledby="d-${l[0].page}"><h2 id="d-${l[0].page}"><time datetime="${dayKey(l[0].date).split('/').reverse().join('-')}">${dayLabel(l[0].date)}</time></h2>${l.map((e) => entryHTML(e, ctx)).join('')}</section>`).join('');
}
function pager(n, pages, base) {
	const href = (i) => (i === 1 ? `${base}.html` : `${base}-${i}.html`);
	return `<nav class="pager" aria-label="Pages">${n > 1 ? `<a href="${href(n - 1)}" rel="prev">← Newer</a>` : '<span></span>'}<span>Page ${n} of ${pages}</span>${n < pages ? `<a href="${href(n + 1)}" rel="next">Older →</a>` : '<span></span>'}</nav>`;
}
const dated = (ctx) => (e) => `<div class="dated"><p class="date"><time datetime="${e.data.pubDate}">${dayLabel(e.date)}</time></p>${entryHTML(e, ctx)}</div>`;

/* ---------- build ---------- */
async function build() {
	const es = load();
	for (const e of es) for (const m of e.body.matchAll(/```(\w+)/g)) fenceLangs.add(m[1]);
	hl = await createHighlighter({ themes: ['github-light', 'github-dark'], langs: [...fenceLangs].filter((l) => !['text', 'txt'].includes(l)).map((l) => (l === 'js' ? 'javascript' : l)).concat(['javascript']) }).catch(async () => createHighlighter({ themes: ['github-light', 'github-dark'], langs: ['css', 'html', 'javascript', 'astro', 'json', 'shell'] }));
	rmSync(OUT, { recursive: true, force: true });
	mkdirSync(join(OUT, 'img'), { recursive: true });
	copyFileSync(join(HERE, 'site.css'), join(OUT, 'site.css'));
	copyFileSync(join(HERE, 'search.js'), join(OUT, 'search.js'));
	copyFileSync(join(ROOT, 'src/images/arpit-96w.png'), join(OUT, 'arpit.png'));
	copyFileSync(join(ROOT, 'src/fonts/Figtree-VariableFont_wght-subset.woff2'), join(OUT, 'figtree.woff2'));
	const ctx = { byUrl: new Map(es.map((e) => [e.url, e])) };
	ctx.tags = {};
	for (const e of es) for (const t of e.tags) (ctx.tags[t] ||= []).push(e);
	const { people, pubs } = linkSources(es, ctx.tags);
	ctx.people = people; ctx.pubs = pubs; ctx.personBy = new Map(people.map((p) => [p.slug, p])); ctx.pubBy = new Map(pubs.map((p) => [p.host, p]));
	PERSON_TAGS = new Set(Object.keys(ctx.tags).filter((t) => ctx.personBy.get(t)?.page));
	ctx.inCollection = new Map(); ctx.collEntries = new Map();
	for (const c of COLLECTIONS) {
		const mapEntry = es.find((x) => x.rel === c.map);
		const flat = [mapEntry]; ctx.inCollection.set(mapEntry, { c, stage: { name: 'Start here' } });
		for (const s of c.stages) for (const r of s.entries) { const e = es.find((x) => x.rel === r); if (!e) throw new Error(`Collection entry missing: ${r}`); flat.push(e); ctx.inCollection.set(e, { c, stage: s }); }
		ctx.collEntries.set(c, flat);
	}
	for (const e of es) e.backlinks = [];
	for (const e of es) for (const m of e.body.matchAll(/\]\(<?((?:https?:\/\/(?:www\.)?arpit\.blog)?\/(?:notes|links|articles)\/[^)\s>#?]+)/g)) {
		const t = ctx.byUrl.get(m[1].replace(/^https?:\/\/(www\.)?arpit\.blog/, '').replace(/\/?$/, '/'));
		if (t && t !== e && !t.backlinks.includes(e)) t.backlinks.push(e);
	}
	const write = (f, title, body, current, head) => writeFileSync(join(OUT, f), layout({ title, body, current, ctx, head }));

	// home and the three feeds
	for (const [base, title, list] of [['index', "Arpit's Blog", es], ['notes', 'Notes', es.filter((e) => e.collection === 'notes')], ['links', 'Links', es.filter((e) => e.collection === 'links')], ['articles', 'Articles', es.filter((e) => e.collection === 'articles')]]) {
		const pages = Math.ceil(list.length / PAGE_SIZE);
		for (let n = 1; n <= pages; n++) {
			const head = base === 'index' ? `<h1 class="vh">Latest notes, links and articles${n > 1 ? `, page ${n}` : ''}</h1>` : `<header class="pagehead"><h1>${title}</h1><p>${list.length} ${title.toLowerCase()}${n > 1 ? `, page ${n}` : ''}.</p></header>`;
			write(`${n === 1 ? base : `${base}-${n}`}.html`, title, `${head}${log(list.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE), ctx)}${pager(n, pages, base)}`, `${base}.html`);
		}
	}
	// topic tags. A person's tag is not a topic: its old URL forwards to their page in Sources.
	for (const [t, list] of Object.entries(ctx.tags)) {
		const p = ctx.personBy.get(t);
		if (p?.page) { writeFileSync(join(OUT, `tag-${t}.html`), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(p.name)}</title><meta http-equiv="refresh" content="0; url=${p.page}"><link rel="canonical" href="${p.page}"></head><body><p>This page has moved to <a href="${p.page}">${esc(p.name)}</a> in Sources.</p></body></html>`); continue; }
		write(`tag-${t}.html`, t === 'til' ? 'Today I learned' : `Topic: ${t}`, `<header class="pagehead"><p class="crumb"><a href="topics.html">Topics</a></p><h1>${t === 'til' ? 'Today I learned' : esc(t)}</h1><p>${list.length} ${list.length === 1 ? 'entry' : 'entries'}${t === 'til' ? ', notes, links and articles tagged til' : ''}.</p></header>${log(list, ctx)}`);
	}

	// sources
	const sources = [...people, ...pubs];
	const MAX = Math.max(...sources.map((s) => s.total));
	const KIND = { notes: 'Note', links: 'Link', articles: 'Article' };
	const summary = (s) => RANK.filter((r) => s.counts[r]).map((r) => `${WORD[r]} ${s.counts[r]}`).join(' · ');
	const bar = (s, scale) => `<span class="seg" aria-hidden="true">${RANK.filter((r) => s.counts[r]).map((r) => `<span class="s-${r}" style="width:${((s.counts[r] / scale) * 100).toFixed(2)}%"></span>`).join('')}</span>`;
	const row = (s) => `<li><a href="${s.page}">${esc(s.name)}</a>${bar(s, MAX)}<span class="n">${s.total}<span class="vh"> ${s.total === 1 ? 'entry' : 'entries'}:</span></span><span class="why">${summary(s)}</span></li>`;
	const LABEL = {
		person: { linked: 'I linked to their work', via: 'They sent me there', mentioned: 'I mention them' },
		pub: { linked: 'I linked to it', via: 'It sent me there', cited: 'I cite it' },
	};
	const onceList = (list, type, rels) => `<dl class="once">${rels.map((r) => [r, list.filter((s) => s.rank(s.list[0]) === r)]).filter(([, l]) => l.length).map(([r, l]) => `<div><dt><i class="key s-${r}" aria-hidden="true"></i>${LABEL[type][r]} <span class="n">${l.length}</span></dt><dd>${l.map((s) => `<a href="${s.list[0].page}">${esc(s.name)}<span class="vh">, in ${esc(nameOf(s.list[0]))}</span></a>`).join(', ')}</dd></div>`).join('')}</dl>`;
	const involved = new Set(sources.flatMap((s) => s.list)).size;
	const peopleMany = people.filter((p) => p.total > 1), peopleOnce = people.filter((p) => p.total === 1);
	const pubsMany = pubs.filter((p) => p.total > 1), pubsOnce = pubs.filter((p) => p.total === 1);
	const pubsOnceListed = pubsOnce.filter((p) => p.rank(p.list[0]) !== 'cited'), pubsOnceCited = pubsOnce.filter((p) => p.rank(p.list[0]) === 'cited');
	write('sources.html', 'Sources', `<header class="pagehead"><h1>Sources</h1><p>The people and publications behind the things I link to, the people who sent me there, and the ones I mention or cite in my own writing. ${involved} of ${es.length} entries involve at least one.</p>
<p>Each entry counts once per source, under its closest relationship. For what I write <em>about</em>, see <a href="topics.html">Topics</a>.</p>
<ul class="legend" aria-label="Key"><li><i class="s-linked" aria-hidden="true"></i><b>linked</b>: I linked to their work</li><li><i class="s-via" aria-hidden="true"></i><b>sent me</b>: they sent me there</li><li><i class="s-mentioned" aria-hidden="true"></i><b>mentioned</b> or <b>cited</b>: I mention or cite them in my own writing</li></ul>
<nav class="jump" aria-label="On this page"><a href="#people">People</a> · <a href="#pubs">Publications and organisations</a></nav></header>
<section aria-labelledby="people"><h2 id="people" class="sec">People <span class="n">${people.length}</span></h2>
<ol class="ppl">${peopleMany.map(row).join('')}</ol>
<h3 class="sub">Once each</h3>${onceList(peopleOnce, 'person', ['linked', 'via', 'mentioned'])}</section>
<section aria-labelledby="pubs"><h2 id="pubs" class="sec">Publications and organisations <span class="n">${pubsMany.length + pubsOnceListed.length}</span></h2>
<ol class="ppl">${pubsMany.map(row).join('')}</ol>
<h3 class="sub">Once each</h3>${onceList(pubsOnceListed, 'pub', ['linked', 'via'])}
<p class="small">Not listed: ${pubsOnceCited.length} more sites that I cite once in passing, such as specs, tools and demos. They're still linked from the posts that cite them.</p></section>
<p class="small how">Built from the <code>by</code>, <code>via</code> and <code>mentions</code> fields, the authors in my library, the links in each post and the names in its text. Nothing here is kept by hand.</p>`);
	const GROUPS = {
		person: { linked: ['Their work I linked to', 'Links to things they wrote or made.'], via: ['Things they sent me to', 'Links I found through them. Someone else made these.'], mentioned: ['Where I mention them', 'My own notes and articles, and my comments on other links, that name them, link to their site or are tagged with them.'] },
		pub: { linked: ['What I linked to', 'Links to pieces published here.'], via: ['Things it sent me to', 'Links I found through it.'], cited: ['Where I cite it', 'My own writing that links to it along the way.'] },
	};
	const how = (s, e) => { const h = s.how.get(e); return h?.q ? `<blockquote class="ctx"><p>${esc(h.q)}</p></blockquote>` : h?.note ? `<p class="ctx">${esc(h.note)}</p>` : ''; };
	for (const s of sources.filter((s) => s.page)) {
		const groups = RANK.filter((r) => s.counts[r]).map((r) => [r, s.list.filter((e) => s.rank(e) === r)]);
		const facts = [
			`<span class="sum">${bar(s, s.total)}<span>${s.total} ${s.total === 1 ? 'entry' : 'entries'}: ${summary(s)}</span></span>`,
			s.type === 'pub' ? `<a href="https://${s.host}/">${s.host}</a>` : s.homes.length ? `Their site: ${s.homes.map((h) => `<a href="https://${h}/">${h}</a>`).join(', ')}` : s.url ? `Found through <a href="${esc(s.url)}">${esc(host(s.url))}</a>` : '',
			s.books?.length ? `On my shelf: ${s.books.map((b) => `<i>${esc(b.title)}</i>${b.status === 'reading' ? ' (reading now)' : b.status === 'read' ? '' : ' (not yet read)'}`).join(', ')}` : '',
		].filter(Boolean);
		write(s.page, s.name, `<header class="pagehead"><p class="crumb"><a href="sources.html">Sources</a> / ${s.type === 'person' ? 'Person' : 'Publication'}</p><h1>${esc(s.name)}</h1><ul class="facts">${facts.map((f) => `<li>${f}</li>`).join('')}</ul></header>
${groups.map(([r, l], i) => { const [h, gloss] = GROUPS[s.type][r]; const compact = r === 'mentioned' || r === 'cited';
	return `<section class="group" aria-labelledby="g${i}"><h2 id="g${i}" class="sec"><i class="key s-${r}" aria-hidden="true"></i>${h} <span class="n">${l.length}</span></h2><p class="relgloss">${gloss}</p>${compact ? `<ul class="cites">${l.map((e) => `<li><a href="${e.page}">${esc(nameOf(e))}</a> <span class="m">${KIND[e.collection]} · <time datetime="${e.data.pubDate}">${shortDate(e.date)}</time></span>${how(s, e)}</li>`).join('')}</ul>` : l.map(dated(ctx)).join('')}</section>`; }).join('')}`);
	}

	// topics only; people are not topics
	const allTags = Object.entries(ctx.tags).filter(([t]) => !PERSON_TAGS.has(t)).sort((a, b) => a[0].localeCompare(b[0]));
	write('topics.html', 'Topics', `<header class="pagehead"><h1>Topics</h1><p>What I write about. For the people and publications whose work I share and cite, see <a href="sources.html">Sources</a>.</p></header>
<h2 class="sec">Featured</h2><ul class="topics big">${TOPICS.featured.map((t) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${ctx.tags[t].length}</span></li>`).join('')}</ul>
<h2 class="sec">All ${allTags.length}, A to Z</h2><ul class="az">${allTags.map(([t, l]) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${l.length}</span></li>`).join('')}</ul>`);

	// single entries, indexed by Pagefind
	for (const e of es) {
		const uid = e.page.replace(/\W/g, '').slice(0, 24);
		const coll = ctx.inCollection.get(e);
		let collNav = '';
		if (coll) {
			const flat = ctx.collEntries.get(coll.c), i = flat.indexOf(e), prev = flat[i - 1], next = flat[i + 1];
			collNav = `<nav class="collnav" aria-label="${esc(coll.c.title)}"><p>Part of <a href="collection-${coll.c.slug}.html">${esc(coll.c.title)}</a>, ${esc(coll.stage.name)}, ${i + 1} of ${flat.length}</p><ul>${prev ? `<li>Before: <a href="${prev.page}">${esc(nameOf(prev))}</a></li>` : ''}${next ? `<li>Next: <a href="${next.page}">${esc(nameOf(next))}</a></li>` : ''}</ul></nav>`;
		}
		const back = e.backlinks.length ? `<section class="back" aria-labelledby="bl"><h2 id="bl">Linked from</h2><ul>${e.backlinks.map((b) => `<li><a href="${b.page}">${esc(nameOf(b))}</a></li>`).join('')}</ul></section>` : '';
		const when = `<time datetime="${e.data.pubDate}">${dayLabel(e.date)}, ${timeLabel(e.date)}</time>`;
		const upd = e.data.updatedDate ? `updated <time datetime="${e.data.updatedDate}">${dayLabel(new Date(e.data.updatedDate))}</time>` : '';
		let head, foot;
		if (e.collection === 'articles') {
			head = `<h1 class="t">${esc(e.title)}</h1><p class="dateline" data-pagefind-ignore>${when}${upd ? ` · ${upd}` : ''}</p>`;
			foot = [...credits(e, ctx), e.tags.length ? `tagged ${tagLinks(e)}` : ''];
		} else {
			head = e.collection === 'links' ? linkHead(e, 'h1', ctx) : `<h1 class="vh" data-pagefind-ignore>${esc(firstSentence(e.body))}</h1><span hidden data-pagefind-meta="title[data-title]" data-title="${esc(firstSentence(e.body))}"></span>`;
			foot = [when, upd, ...credits(e, ctx), e.tags.length ? `tagged ${tagLinks(e)}` : ''];
		}
		const pf = `data-pagefind-body data-pagefind-meta="date:${esc(e.data.pubDate)}" data-pagefind-filter="collection:${e.collection}"`;
		write(e.page, nameOf(e), `<article class="entry single e-${e.collection}" ${pf}>${head}<div class="body">${render(e, ctx, uid)}</div><p class="foot" data-pagefind-ignore>${foot.filter(Boolean).join(' <span class="sep" aria-hidden="true">/</span> ')}</p></article>${collNav}${back}`, `${e.collection}.html`);
	}

	// collection, as an index
	for (const c of COLLECTIONS) {
		const map = es.find((e) => e.rel === c.map);
		const flat = ctx.collEntries.get(c);
		const item = (e) => {
			const kind = { notes: 'Note', links: 'Link', articles: 'Article' }[e.collection];
			const who = e.collection === 'links' ? ` · ${esc(prettyHost(e.site))}` : '';
			return `<li><a href="${e.page}">${esc(nameOf(e))}</a><span class="m">${kind}${who} · <time datetime="${e.data.pubDate}">${shortDate(e.date)}</time></span></li>`;
		};
		const stages = c.stages.filter((s) => s.entries.length);
		write(`collection-${c.slug}.html`, c.title, `<header class="pagehead coll"><p class="crumb">Collection</p><h1>${esc(c.title)}</h1><p class="lede">${esc(c.intro)}</p>
<p>${flat.length} pieces, ${fmt(flat.reduce((a, e) => (e.date < a ? e.date : a), new Date()), { month: 'long', year: 'numeric' })} to ${fmt(flat.reduce((a, e) => (e.date > a ? e.date : a), new Date(0)), { month: 'long', year: 'numeric' })}. ${c.stages.length - stages.length ? `Steps I haven't written about yet are left out.` : ''}</p></header>
<ol class="stages">
<li class="stage"><h2><span class="num" aria-hidden="true">→</span> Start here</h2><ul class="items">${item(map)}</ul></li>
${stages.map((s) => `<li class="stage"><h2><span class="num">${c.stages.indexOf(s) + 1}</span> ${esc(s.name)}</h2><p class="gloss">${esc(s.gloss)}</p><ul class="items">${s.entries.map((r) => item(es.find((x) => x.rel === r))).join('')}</ul></li>`).join('')}
</ol>`);
	}

	// search: the live site's Pagefind approach, in this layout
	write('search.html', 'Search', `<header class="pagehead"><h1>Search</h1><p>Across all ${es.length} notes, links and articles.</p></header>
<search class="find big"><form id="search-form" action="https://duckduckgo.com/" method="get"><label for="search-term" class="vh">Search this site</label><input id="search-term" type="search" name="q" placeholder="Type to search…" autocomplete="off"><input type="hidden" name="sites" value="arpit.blog"><button type="submit">Search</button></form></search>
<div id="search-results" hidden><h2 id="search-results-count" class="sec" aria-live="polite">Results</h2><ol id="search-results-list" class="results"></ol></div>
<script type="module" src="search.js"></script>`, 'search.html');

	const line = (s) => `${s.name}: ${s.total} = ${RANK.filter((r) => s.counts[r]).map((r) => `${WORD[r]} ${s.counts[r]}`).join(' + ')}${s.tagged ? ' [tagged]' : ''}${s.page ? '' : ' [no page]'}`;
	const stats = {
		entries: es.length,
		involved,
		people: { total: people.length, withPage: people.filter((p) => p.page).length, once: peopleOnce.length, rows: people.map(line) },
		pubs: { total: pubs.length, many: pubsMany.length, onceListed: pubsOnceListed.length, onceCitedHidden: pubsOnceCited.length, rows: pubs.map(line) },
		linksWithBy: es.filter((e) => e.by.length).length,
		postsWithMentions: es.filter((e) => e.mentions.length).length,
		multiRelation: sources.flatMap((s) => s.list.filter((e) => s.entries.get(e).size > 1).map((e) => `${s.name}: ${e.rel} [${[...s.entries.get(e)].join(' + ')}] counted as ${s.rank(e)}`)),
	};
	writeFileSync(join(HERE, 'stats.json'), JSON.stringify(stats, null, '\t'));
	console.log(JSON.stringify(stats, null, 1));
}
await build();
