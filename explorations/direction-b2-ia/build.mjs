// Direction B2, information-architecture variant. Same look as direction-b2; different source model, sidebar and search.
// Sources come only from frontmatter (by, via, link, tags). No list of people or publications is maintained.
// Reads src/ read-only; writes only to explorations/direction-b2-ia/out/. Run from the repo root:
//   node explorations/direction-b2-ia/build.mjs && node_modules/.bin/pagefind --site explorations/direction-b2-ia/out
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
// Hosts that carry many unrelated authors. A code constant, not content data: it changes when the web does, not when you post.
const PLATFORMS = new Set(['youtube.com', 'github.com', 'x.com', 'twitter.com', 'mastodon.social', 'bsky.app', 'codepen.io', 'medium.com', 'en.wikipedia.org', 'front-end.social']);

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
const plain = (s) => s.replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]*)`/g, '$1').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, ' ').replace(/[*_]/g, '');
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

/* ---------- sources, from frontmatter only ---------- */
// People: every name in a by or via field. A tag whose slug equals a person's name is that person's tag ("about").
// A person gets a page if you already tag them, or if they appear in two or more entries. Their page lives at their tag's URL.
// Sites: the link's domain. A domain gets a page if it isn't a platform, has two or more links, and isn't one person's site.
function linkSources(es, tags) {
	const people = new Map();
	const person = (name, url) => { const s = slugify(name); if (!people.has(s)) people.set(s, { slug: s, name, url: null, entries: new Map() }); const p = people.get(s); if (url && !p.url) p.url = url; return p; };
	const add = (p, e, r) => { if (!p.entries.has(e)) p.entries.set(e, new Set()); p.entries.get(e).add(r); };
	for (const e of es) {
		for (const n of e.by) add(person(n), e, 'by');
		if (e.data.via) { const v = e.data.via; add(person(v.label, `https://${host(v.url)}/`), e, 'via'); }
	}
	for (const e of es) for (const t of e.tags) if (people.has(t)) add(people.get(t), e, 'about');
	const rank = (r) => (r.has('by') ? 'by' : r.has('via') ? 'via' : 'about');
	for (const p of people.values()) {
		p.list = [...p.entries.keys()].sort((a, b) => b.date - a.date);
		p.rank = (e) => rank(p.entries.get(e));
		for (const k of ['by', 'via', 'about']) p[k] = p.list.filter((e) => p.rank(e) === k).length;
		p.tagged = !!tags[p.slug];
		p.tagCount = tags[p.slug]?.length || 0;
		p.page = p.tagged || p.list.length >= 2 ? `tag-${p.slug}.html` : null;
		p.homes = [];
	}
	const sites = new Map();
	const site = (h) => { if (!sites.has(h)) sites.set(h, { host: h, linked: [], cited: [] }); return sites.get(h); };
	for (const e of es) {
		if (e.site) site(e.site).linked.push(e);
		for (const h of new Set([...e.body.matchAll(/https?:\/\/([^/\s)>"']+)/g)].map((m) => m[1].replace(/^www\./, '')))) if (h !== e.site && !/arpit\.(blog|codes)$/.test(h)) site(h).cited.push(e);
	}
	for (const s of sites.values()) {
		const bys = new Set(s.linked.map((e) => e.by.join('+')));
		s.personal = s.linked.length >= 1 && bys.size === 1 && !bys.has('');
		s.page = !PLATFORMS.has(s.host) && s.linked.length >= 2 && !s.personal ? `site-${s.host.replace(/[^a-z0-9]+/g, '-')}.html` : null;
	}
	for (const p of people.values()) p.homes = [...sites.values()].filter((s) => s.personal && s.linked.length >= 2 && s.linked[0].by[0] === p.name && !PLATFORMS.has(s.host)).map((s) => s.host);
	return { people: [...people.values()].sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name)), sites };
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
<p class="proto">Direction B2, information-architecture variant: the same design as B2 with sources taken only from frontmatter, a shorter sidebar and working Pagefind search. Built from arpit.blog's published content by <code>explorations/direction-b2-ia/build.mjs</code>.</p></div></footer></body></html>`;
}
// The sidebar is for exploring. Each link appears here and nowhere else in the page chrome.
function sidebar(ctx) {
	return `<aside class="side" aria-label="Explore">
<section aria-labelledby="sb-topics"><h2 id="sb-topics">Topics</h2><ul class="topics">${TOPICS.featured.map((t) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${ctx.tags[t].length}</span></li>`).join('')}</ul><p class="more"><a href="topics.html">All topics and people</a></p></section>
<section aria-labelledby="sb-coll"><h2 id="sb-coll">Collections</h2><ul class="plainlist">${COLLECTIONS.map((c) => `<li><a href="collection-${c.slug}.html">${esc(c.title)}</a> <span class="n">${ctx.collEntries.get(c).length}</span></li>`).join('')}</ul></section>
<section aria-labelledby="sb-about"><h2 id="sb-about">About</h2><div class="me"><img src="arpit.png" alt="" width="56" height="56"><p><a href="https://arpit.codes/">Arpit Agrawal</a><br><a href="mailto:hello@arpit.codes">hello@arpit.codes</a></p></div></section>
<section aria-labelledby="sb-else"><h2 id="sb-else">Elsewhere</h2><ul class="inline">${SOCIAL.elsewhere.map(([l, h]) => `<li><a href="${h}" rel="me">${l}</a></li>`).join('')}</ul></section>
<section aria-labelledby="sb-sub"><h2 id="sb-sub">Subscribe</h2><ul class="inline">${SOCIAL.feeds.map(([l, h]) => `<li><a href="${h}" type="application/rss+xml">${l}<span class="vh"> RSS feed</span></a></li>`).join('')}</ul></section>
</aside>`;
}
function personLink(ctx, name) {
	const p = ctx.personBy.get(slugify(name));
	if (p?.page) return `<a href="${p.page}">${esc(name)}</a>`;
	if (p?.url) return `<a href="${esc(p.url)}">${esc(name)}</a>`;
	return esc(name);
}
function credits(e, ctx) {
	const out = [];
	if (e.by.length) out.push(`by ${e.by.map((n) => personLink(ctx, n)).join(', ')}`);
	if (e.data.via) { const p = ctx.personBy.get(slugify(e.data.via.label)); out.push(`via ${p?.page ? `<a href="${p.page}">${esc(e.data.via.label)}</a>` : `<a href="${esc(e.data.via.url)}">${esc(e.data.via.label)}</a>`}`); }
	return out;
}
const tagLinks = (e) => e.tags.map((t) => `<a href="tag-${t}.html"><span class="vh">Topic: </span>${esc(t)}</a>`).join(', ');
function siteLabel(ctx, e) { const s = ctx.sites.get(e.site); return s?.page ? `<a href="${s.page}">${esc(prettyHost(e.site))}</a>` : esc(prettyHost(e.site)); }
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
	const { people, sites } = linkSources(es, ctx.tags);
	ctx.people = people; ctx.sites = sites; ctx.personBy = new Map(people.map((p) => [p.slug, p]));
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
	// tag pages; a person's tag page is their page
	const personPages = people.filter((p) => p.page);
	for (const [t, list] of Object.entries(ctx.tags)) {
		if (ctx.personBy.get(t)?.page) continue;
		write(`tag-${t}.html`, t === 'til' ? 'Today I learned' : `Topic: ${t}`, `<header class="pagehead"><p class="crumb"><a href="topics.html">Topics</a></p><h1>${t === 'til' ? 'Today I learned' : esc(t)}</h1><p>${list.length} ${list.length === 1 ? 'entry' : 'entries'}${t === 'til' ? ', notes, links and articles tagged til' : ''}.</p></header>${log(list, ctx)}`);
	}
	const GROUP = { by: 'Their writing I linked to', via: 'Things they sent me to', about: 'Posts about them' };
	for (const p of personPages) {
		const groups = ['by', 'via', 'about'].map((k) => [GROUP[k], p.list.filter((e) => p.rank(e) === k)]).filter(([, l]) => l.length);
		const facts = [
			`${p.list.length} ${p.list.length === 1 ? 'entry' : 'entries'}: ${[p.by && `${p.by} by them`, p.via && `${p.via} via them`, p.about && `${p.about} about them`].filter(Boolean).join(', ')}`,
			p.tagged ? `Tagged <code>${p.slug}</code> on ${p.tagCount}` : 'Not tagged; this page exists because they appear in two or more entries',
			p.homes.length ? `Their site: ${p.homes.map((h) => `<a href="https://${h}/">${h}</a>`).join(', ')}` : '',
		].filter(Boolean);
		write(p.page, p.name, `<header class="pagehead"><p class="crumb"><a href="topics.html#people">People</a></p><h1>${esc(p.name)}</h1><ul class="facts">${facts.map((f) => `<li>${f}</li>`).join('')}</ul></header>
${groups.map(([h, l], i) => `<section class="group" aria-labelledby="g${i}"><h2 id="g${i}" class="sec">${h} <span class="n">${l.length}</span></h2>${l.map(dated(ctx)).join('')}</section>`).join('')}`);
	}
	const sitePages = [...sites.values()].filter((s) => s.page).sort((a, b) => b.linked.length - a.linked.length);
	for (const s of sitePages) {
		const cited = s.cited.filter((e) => !s.linked.includes(e));
		write(s.page, s.host, `<header class="pagehead"><p class="crumb"><a href="topics.html#sites">Sites</a></p><h1>${esc(s.host)}</h1><ul class="facts"><li>${s.linked.length} links to it; cited in ${cited.length} other ${cited.length === 1 ? 'entry' : 'entries'}</li></ul></header>
<section class="group" aria-labelledby="g0"><h2 id="g0" class="sec">Links <span class="n">${s.linked.length}</span></h2>${s.linked.map(dated(ctx)).join('')}</section>
${cited.length ? `<section class="group" aria-labelledby="g1"><h2 id="g1" class="sec">Cited in <span class="n">${cited.length}</span></h2><ul class="cites">${cited.map((e) => `<li><a href="${e.page}">${esc(nameOf(e))}</a> <span class="n">${shortDate(e.date)}</span></li>`).join('')}</ul></section>` : ''}`);
	}
	// topics, people and sites on one page
	const personTagSet = new Set(personPages.map((p) => p.slug));
	const allTags = Object.entries(ctx.tags).filter(([t]) => !personTagSet.has(t)).sort((a, b) => a[0].localeCompare(b[0]));
	write('topics.html', 'Topics and people', `<header class="pagehead"><h1>Topics and people</h1><p>What I write about, and the people whose work keeps turning up.</p><nav class="jump" aria-label="On this page"><a href="#topics">Topics</a> · <a href="#people">People</a> · <a href="#sites">Sites</a></nav></header>
<h2 id="topics" class="sec">Topics</h2><ul class="topics big">${TOPICS.featured.map((t) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${ctx.tags[t].length}</span></li>`).join('')}</ul>
<h3 class="sub">All ${allTags.length}, A to Z</h3><ul class="az">${allTags.map(([t, l]) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${l.length}</span></li>`).join('')}</ul>
<h2 id="people" class="sec">People</h2><p class="small">From the <code>by</code> and <code>via</code> fields and the tags I already use. A page appears when I tag someone or they turn up twice.</p>
<ul class="az">${personPages.map((p) => `<li><a href="${p.page}">${esc(p.name)}</a> <span class="n">${p.list.length}</span></li>`).join('')}</ul>
<h2 id="sites" class="sec">Sites</h2><p class="small">Publications I've linked to more than once, by domain.</p>
<ul class="az">${sitePages.map((s) => `<li><a href="${s.page}">${esc(s.host)}</a> <span class="n">${s.linked.length}</span></li>`).join('')}</ul>`);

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

	const stats = {
		entries: es.length,
		people: { named: people.length, withPage: personPages.length, pages: personPages.map((p) => `${p.name}: ${p.list.length} (by ${p.by}, via ${p.via}, about ${p.about})${p.tagged ? ` tag ${p.tagCount}` : ' untagged'}`) },
		sites: { withPage: sitePages.map((s) => `${s.host}: linked ${s.linked.length}, cited ${s.cited.filter((e) => !s.linked.includes(e)).length}`) },
		linksWithBy: es.filter((e) => e.by.length).length,
	};
	writeFileSync(join(HERE, 'stats.json'), JSON.stringify(stats, null, '\t'));
	console.log(JSON.stringify(stats, null, 1));
}
await build();
