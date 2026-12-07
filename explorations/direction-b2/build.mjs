// Direction B, second iteration: a full-content log, sources (people and publications), one collection as an index.
// Reads src/ read-only; writes only to explorations/direction-b2/out/.
// Run from the repo root: node explorations/direction-b2/build.mjs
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
const { people: PEOPLE } = J('people.json');
const { publications: PUBS, unconfirmed: UNCONFIRMED } = J('publications.json');
const { collections: COLLECTIONS } = J('collections.json');
const TOPICS = J('topics.json');
const SOCIAL = J('social.json');
const BOOKS = (() => { const b = JSON.parse(readFileSync(join(DATA, 'books.json'), 'utf8')); return Array.isArray(b) ? b : Object.values(b)[0]; })();
const PAGE_SIZE = 20;

// One list of sources, two kinds. People and publications share matching rules but are never mixed on the page.
const SOURCES = [
	...PEOPLE.map((p) => ({ ...p, type: 'person', via: p.via || [], strip: [p.name, ...(p.siteNames || [])] })),
	...PUBS.map((p) => ({ ...p, type: 'pub', via: p.via || [], strip: [p.name, ...(p.titleNames || []), ...p.names] })),
];
const SRC = Object.fromEntries(SOURCES.map((s) => [s.slug, s]));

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
		const ts = String(e.data.pubDate);
		e.date = new Date(ts);
		e.url = `/${e.collection}/${ts.slice(0, 4)}/${ts.slice(5, 7)}/${e.id}/`;
		e.page = `${e.collection}-${e.id.replace(/\//g, '-')}.html`;
		e.tags = e.data.tags || [];
	}
	return es.sort((a, b) => b.date - a.date);
}

/* ---------- helpers ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fmt = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...o }).format(d);
const dayKey = (d) => fmt(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
const dayLabel = (d) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = (d) => fmt(d, { day: 'numeric', month: 'short', year: 'numeric' });
const timeLabel = (d) => fmt(d, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', ' ');
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const plain = (s) => s.replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]*)`/g, '$1').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, ' ').replace(/[*_]/g, '');
const words = (s) => plain(s).split(/\s+/).filter(Boolean).length;
function firstSentence(body) {
	const p = body.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !/^(```|<|>|!\[|\||import )/.test(s)) || '';
	const t = plain(p).replace(/\s+/g, ' ').trim();
	const s = (t.match(/^.+?[.?!:](?=\s|$)/) || [t])[0];
	return s.length > 90 ? s.slice(0, s.lastIndexOf(' ', 87)) + '…' : s;
}
const ownFirstPara = (body) => (body.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !s.startsWith('>') && !s.startsWith('```')) || '');
const nameOf = (e) => (e.collection === 'notes' ? firstSentence(e.body) : e.title);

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

/* ---------- sources ---------- */
// Relationships per entry: wrote (a link to their work), via (they sent me), mentioned (named, linked from the body, or tagged).
function linkSources(es) {
	const rx = (n) => new RegExp(`(^|[^\\p{L}])${reEsc(n)}(?![\\p{L}])`, 'u');
	for (const e of es) {
		e.rels = new Map();
		const add = (s, r) => { if (!e.rels.has(s.slug)) e.rels.set(s.slug, new Set()); e.rels.get(s.slug).add(r); };
		const text = plain(e.body);
		const bodyHosts = [...e.body.matchAll(/https?:\/\/([^/\s)>"']+)/g)].map((m) => m[1].replace(/^www\./, ''));
		const first = plain(ownFirstPara(e.body));
		const h = e.data.link ? host(e.data.link) : '';
		for (const s of SOURCES) {
			if (e.collection === 'links') {
				const byHost = s.domains.includes(h);
				const byTitle = s.type === 'person' ? s.names.some((n) => n.includes(' ') && rx(n).test(e.data.title)) : s.kind === 'channel' && s.names.some((n) => rx(n).test(e.data.title));
				const byLead = s.type === 'person' && s.names.some((n) => n.includes(' ') && (new RegExp(`^(In this (article|talk|video|post|episode), )?${reEsc(n)}\\b`).test(first) || new RegExp(`\\b(from|by) ${reEsc(n)}\\b`).test(first)));
				if (byHost || byTitle || byLead) add(s, 'wrote');
			}
			if (e.data.via && s.via.includes(e.data.via.label)) add(s, 'via');
			const wrote = e.rels.get(s.slug)?.has('wrote');
			const named = s.names.some((n) => rx(n).test(text));
			if (!wrote && (named || bodyHosts.some((b) => s.domains.includes(b)) || (s.tag && e.tags.includes(s.tag)))) add(s, 'mentioned');
		}
		// the source shown in brackets after a link title: whoever's site it is, else the channel, else the domain
		if (e.collection === 'links') {
			e.home = SOURCES.find((s) => s.domains.includes(h)) || SOURCES.find((s) => s.kind === 'channel' && e.rels.get(s.slug)?.has('wrote')) || null;
			e.authors = PEOPLE.filter((p) => e.rels.get(p.slug)?.has('wrote') && p.slug !== e.home?.slug).map((p) => SRC[p.slug]);
			e.title = cleanTitle(e);
		} else e.title = e.data.title;
	}
	const rank = (e, s) => { const r = e.rels.get(s.slug); return r.has('wrote') ? 'wrote' : r.has('via') ? 'via' : 'mentioned'; };
	return SOURCES.map((s) => {
		const list = es.filter((e) => e.rels.has(s.slug));
		const n = (r) => list.filter((e) => rank(e, s) === r).length;
		const books = s.type === 'person' ? BOOKS.filter((b) => s.names.includes(b.author)) : [];
		return Object.assign(s, { entries: list, wrote: n('wrote'), via: n('via'), mentioned: n('mentioned'), books, rank: (e) => rank(e, s) });
	}).filter((s) => s.entries.length);
}
const prettyHost = (h) => (h === 'youtube.com' ? 'YouTube' : h);
// Page titles copied from the browser carry the site's name. Strip it only where it matches a known source, the domain or YouTube.
function cleanTitle(e) {
	const h = host(e.data.link);
	const names = [h, 'YouTube', ...(e.home ? e.home.strip : []), ...e.authors.map((a) => a.name), ...PUBS.filter((p) => p.kind === 'channel').flatMap((p) => p.names)];
	let t = e.data.title.trim(), prev;
	do {
		prev = t;
		for (const n of names) {
			t = t.replace(new RegExp(`\\s+[-|–—·~]\\s+${reEsc(n)}\\s*$`, 'i'), '');
			t = t.replace(new RegExp(`^${reEsc(n)}\\s*(?::|—|~|\\s[-|–])\\s*`, 'i'), '');
		}
		t = t.trim();
	} while (t !== prev);
	return t;
}

/* ---------- page parts ---------- */
const BANNER = readFileSync(join(ROOT, 'src/images/banner.svg'), 'utf8')
	.replace(/<svg[\s\S]*?>/, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 958 131" class="banner" aria-hidden="true" focusable="false">')
	.replace(/\sfill="#ffb800"/g, '');
const NAV = [['index.html', 'Home'], ['notes.html', 'Notes'], ['links.html', 'Links'], ['articles.html', 'Articles']];
function layout({ title, body, current, ctx }) {
	return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}${title === "Arpit's Blog" ? '' : " · Arpit's Blog"}</title><link rel="stylesheet" href="site.css"></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="masthead"><div class="frame">
<a class="brand" href="index.html" aria-label="Arpit's Blog, home">${BANNER}</a>
<p class="tagline">The online home of <a href="https://arpit.codes/">Arpit Agrawal</a>, a web designer-developer from India.</p>
<div class="bar"><nav aria-label="Main"><ul>${NAV.map(([h, l]) => `<li><a href="${h}"${current === h ? ' aria-current="page"' : ''}>${l}</a></li>`).join('')}</ul></nav>
<search class="find"><form action="https://arpit.blog/search/" method="get"><label for="q" class="vh">Search this site</label><input id="q" type="search" name="q" placeholder="Search" autocomplete="off"><button type="submit">Search</button></form></search></div>
</div></header>
<div class="frame cols"><main id="main">${body}</main>${sidebar(ctx)}</div>
<footer class="site"><div class="frame"><p><a href="https://arpit.blog/archive/">Archive</a> · <a href="topics.html">Topics</a> · <a href="sources.html">Sources</a> · <a href="https://arpit.blog/library/">Library</a> · <a href="https://arpit.blog/rss.xml">RSS</a> · <a href="mailto:hello@arpit.codes">hello@arpit.codes</a></p>
<p class="proto">Direction B, second iteration. A prototype built from arpit.blog's published content by <code>explorations/direction-b2/build.mjs</code>. Search, archive, library and feeds go to the live site.</p></div></footer></body></html>`;
}
function sidebar(ctx) {
	const c = COLLECTIONS[0];
	const reading = BOOKS.filter((b) => b.status === 'reading');
	const people = ctx.sources.filter((s) => s.type === 'person'), pubs = ctx.sources.filter((s) => s.type === 'pub');
	return `<aside class="side" aria-label="About and discovery">
<section aria-labelledby="sb-about"><h2 id="sb-about">About</h2><div class="me"><img src="arpit.png" alt="" width="56" height="56"><p><a href="https://arpit.codes/">Arpit Agrawal</a><br><a href="mailto:hello@arpit.codes">hello@arpit.codes</a></p></div></section>
<section aria-labelledby="sb-topics"><h2 id="sb-topics">Topics</h2><ul class="topics">${TOPICS.featured.map((t) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${ctx.tags[t].length}</span></li>`).join('')}</ul><p class="more"><a href="topics.html">All ${Object.keys(ctx.tags).length} topics</a></p></section>
<section aria-labelledby="sb-coll"><h2 id="sb-coll">Collection</h2><p><a href="collection-${c.slug}.html">${esc(c.title)}</a>: ${ctx.collEntries.get(c).length} pieces arranged by the steps CSS takes to settle a value.</p></section>
<section aria-labelledby="sb-src"><h2 id="sb-src">Sources</h2><p>Who I learn from: <a href="sources.html">${people.length} people and ${pubs.length} publications</a>, most often ${people.slice(0, 3).map((p) => `<a href="source-${p.slug}.html">${esc(p.name)}</a>`).join(', ')}.</p></section>
${reading.length ? `<section aria-labelledby="sb-read"><h2 id="sb-read">Currently reading</h2><ul class="plainlist">${reading.map((b) => `<li><i>${esc(b.title)}</i> by ${SRC[PEOPLE.find((p) => p.names.includes(b.author))?.slug] ? `<a href="source-${PEOPLE.find((p) => p.names.includes(b.author)).slug}.html">${esc(b.author)}</a>` : esc(b.author)}</li>`).join('')}</ul><p class="more"><a href="https://arpit.blog/library/">Library</a> · <a href="https://arpit.blog/antilibrary/">Antilibrary</a></p></section>` : ''}
<section aria-labelledby="sb-sub"><h2 id="sb-sub">Subscribe</h2><ul class="inline">${SOCIAL.feeds.map(([l, h]) => `<li><a href="${h}" type="application/rss+xml">${l}<span class="vh"> RSS feed</span></a></li>`).join('')}</ul></section>
<section aria-labelledby="sb-else"><h2 id="sb-else">Elsewhere</h2><ul class="inline">${SOCIAL.elsewhere.map(([l, h]) => `<li><a href="${h}" rel="me">${l}</a></li>`).join('')}</ul></section>
</aside>`;
}
const srcLink = (s) => `<a href="source-${s.slug}.html">${esc(s.name)}</a>`;
function credits(e, { mentions = false } = {}) {
	const out = [];
	for (const a of e.authors || []) out.push(`by ${srcLink(a)}`);
	const via = [...e.rels].filter(([, r]) => r.has('via')).map(([s]) => SRC[s]);
	if (via.length) out.push(`via ${via.map(srcLink).join(', ')}`);
	else if (e.data.via) out.push(`via <a href="${esc(e.data.via.url)}">${esc(e.data.via.label)}</a>`);
	if (mentions) {
		const m = [...e.rels].filter(([s, r]) => r.has('mentioned') && !r.has('via') && !r.has('wrote') && s !== e.home?.slug).map(([s]) => SRC[s]);
		const ppl = m.filter((s) => s.type === 'person'), pub = m.filter((s) => s.type === 'pub');
		if (ppl.length) out.push(`mentions ${ppl.map(srcLink).join(', ')}`);
		if (pub.length) out.push(`cites ${pub.map(srcLink).join(', ')}`);
	}
	return out;
}
const tagLinks = (e) => e.tags.map((t) => `<a href="tag-${t}.html"><span class="vh">Topic: </span>${esc(t)}</a>`).join(', ');
function linkHead(e, H, cls = 't') {
	const src = e.home ? srcLink(e.home) : esc(prettyHost(host(e.data.link)));
	return `<${H} class="${cls}"><a href="${esc(e.data.link)}">${esc(e.title)}</a> <span class="src">(${src})</span></${H}>`;
}
function entryHTML(e, ctx, { level = 3 } = {}) {
	const uid = e.page.replace(/\W/g, '').slice(0, 24);
	const H = `h${level}`;
	let head;
	if (e.collection === 'links') head = linkHead(e, H);
	else if (e.collection === 'articles') head = `<${H} class="t"><a href="${e.page}">${esc(e.title)}</a></${H}>`;
	else head = `<${H} class="vh">${esc(firstSentence(e.body))}</${H}>`;
	const coll = ctx.inCollection.get(e);
	const meta = [
		`<a class="perma" href="${e.page}"><time datetime="${e.data.pubDate}">${timeLabel(e.date)}</time><span class="vh">, ${esc(dayLabel(e.date))}, permalink to ${esc(nameOf(e))}</span></a>`,
		...credits(e),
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
function bar(s, max) {
	const w = (n) => ((n / max) * 100).toFixed(1);
	return `<span class="seg" aria-hidden="true"><span class="s-wrote" style="width:${w(s.wrote)}%"></span><span class="s-via" style="width:${w(s.via)}%"></span><span class="s-men" style="width:${w(s.mentioned)}%"></span></span>`;
}
const REL = {
	person: { wrote: 'Their work I linked to', via: 'Things they sent me to', mentioned: 'Where I mention them' },
	pub: { wrote: 'Linked', via: 'Things it sent me to', mentioned: 'Where I cite or mention it' },
};
const relSummary = (s) => [s.wrote && `linked ${s.wrote}`, s.via && `sent me ${s.via}`, s.mentioned && `${s.type === 'pub' ? 'cited' : 'mentioned'} ${s.mentioned}`].filter(Boolean).join(' · ');

/* ---------- build ---------- */
async function build() {
	const es = load();
	for (const e of es) for (const m of e.body.matchAll(/```(\w+)/g)) fenceLangs.add(m[1]);
	hl = await createHighlighter({ themes: ['github-light', 'github-dark'], langs: [...fenceLangs].filter((l) => !['text', 'txt'].includes(l)).map((l) => (l === 'js' ? 'javascript' : l)).concat(['javascript']) }).catch(async () => createHighlighter({ themes: ['github-light', 'github-dark'], langs: ['css', 'html', 'javascript', 'astro', 'json', 'shell'] }));
	rmSync(OUT, { recursive: true, force: true });
	mkdirSync(join(OUT, 'img'), { recursive: true });
	copyFileSync(join(HERE, 'site.css'), join(OUT, 'site.css'));
	copyFileSync(join(ROOT, 'src/images/arpit-96w.png'), join(OUT, 'arpit.png'));
	copyFileSync(join(ROOT, 'src/fonts/Figtree-VariableFont_wght-subset.woff2'), join(OUT, 'figtree.woff2'));
	const ctx = { byUrl: new Map(es.map((e) => [e.url, e])), oldest: es.at(-1).date };
	ctx.sources = linkSources(es).sort((a, b) => b.entries.length - a.entries.length || a.name.localeCompare(b.name));
	ctx.tags = {};
	for (const e of es) for (const t of e.tags) (ctx.tags[t] ||= []).push(e);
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
	const write = (f, title, body, current) => writeFileSync(join(OUT, f), layout({ title, body, current, ctx }));

	// home and the three feeds
	for (const [base, title, list] of [['index', "Arpit's Blog", es], ['notes', 'Notes', es.filter((e) => e.collection === 'notes')], ['links', 'Links', es.filter((e) => e.collection === 'links')], ['articles', 'Articles', es.filter((e) => e.collection === 'articles')]]) {
		const pages = Math.ceil(list.length / PAGE_SIZE);
		for (let n = 1; n <= pages; n++) {
			const head = base === 'index' ? `<h1 class="vh">Latest notes, links and articles${n > 1 ? `, page ${n}` : ''}</h1>` : `<header class="pagehead"><h1>${title}</h1><p>${list.length} ${title.toLowerCase()}${n > 1 ? `, page ${n}` : ''}.</p></header>`;
			write(`${n === 1 ? base : `${base}-${n}`}.html`, title, `${head}${log(list.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE), ctx)}${pager(n, pages, base)}`, `${base}.html`);
		}
	}
	// tag pages and the topics index
	for (const [t, list] of Object.entries(ctx.tags)) write(`tag-${t}.html`, t === 'til' ? 'Today I learned' : `Topic: ${t}`, `<header class="pagehead"><p class="crumb"><a href="topics.html">Topics</a></p><h1>${t === 'til' ? 'Today I learned' : esc(t)}</h1><p>${list.length} ${list.length === 1 ? 'entry' : 'entries'}${t === 'til' ? ', notes, links and articles tagged til' : ''}.</p></header>${log(list, ctx)}`);
	const allTags = Object.entries(ctx.tags).sort((a, b) => a[0].localeCompare(b[0]));
	write('topics.html', 'Topics', `<header class="pagehead"><h1>Topics</h1><p>${allTags.length} tags across ${es.length} entries. The ones I write about most come first.</p></header>
<ul class="topics big">${TOPICS.featured.map((t) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${ctx.tags[t].length}</span></li>`).join('')}</ul>
<h2 class="sub">Everything, A to Z</h2><ul class="az">${allTags.map(([t, l]) => `<li><a href="tag-${t}.html">${esc(t)}</a> <span class="n">${l.length}</span></li>`).join('')}</ul>`);

	// single entries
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
			head = `<h1 class="t">${esc(e.title)}</h1><p class="dateline">${when}${upd ? ` · ${upd}` : ''}</p>`;
			foot = [...credits(e, { mentions: true }), e.tags.length ? `tagged ${tagLinks(e)}` : ''];
		} else {
			head = e.collection === 'links' ? linkHead(e, 'h1') : `<h1 class="vh">${esc(firstSentence(e.body))}</h1>`;
			foot = [when, upd, ...credits(e, { mentions: true }), e.tags.length ? `tagged ${tagLinks(e)}` : ''];
		}
		const title = e.collection === 'notes' ? firstSentence(e.body) : e.title;
		write(e.page, title, `<article class="entry single e-${e.collection}">${head}<div class="body">${render(e, ctx, uid)}</div><p class="foot">${foot.filter(Boolean).join(' <span class="sep" aria-hidden="true">/</span> ')}</p></article>${collNav}${back}`, `${e.collection}.html`);
	}

	// sources
	const people = ctx.sources.filter((s) => s.type === 'person'), pubs = ctx.sources.filter((s) => s.type === 'pub');
	const max = ctx.sources[0].entries.length;
	const row = (s) => `<li><a href="source-${s.slug}.html">${esc(s.name)}</a>${bar(s, max)}<span class="n">${s.entries.length}</span><span class="why">${relSummary(s)}</span></li>`;
	const linkHosts = new Set(es.filter((e) => e.collection === 'links' && !e.home).map((e) => prettyHost(host(e.data.link))));
	const pubKinds = [['publication', 'Publications'], ['organisation', 'Organisations and projects'], ['channel', 'Video channels and events']];
	write('sources.html', 'Sources', `<header class="pagehead"><h1>Sources</h1><p>The people and publications behind the things I link to, the people who sent me there, and the ones I mention. Counted by entry: ${new Set(ctx.sources.flatMap((s) => s.entries)).size} of ${es.length} entries involve at least one.</p>
<p class="legend" aria-hidden="true"><span><i class="s-wrote"></i>I linked to their work</span><span><i class="s-via"></i>they sent me there</span><span><i class="s-men"></i>I mention or cite them</span></p>
<nav class="jump" aria-label="On this page"><a href="#people">People</a> · <a href="#pubs">Publications and organisations</a></nav></header>
<section aria-labelledby="people"><h2 id="people" class="sec">People <span class="n">${people.length}</span></h2>
<ol class="ppl">${people.filter((p) => p.entries.length > 1).map(row).join('')}</ol>
<p class="once"><span class="lbl">Once each:</span> ${people.filter((p) => p.entries.length === 1).map((p) => `<a href="source-${p.slug}.html">${esc(p.name)}</a>`).join(', ')}.</p></section>
<section aria-labelledby="pubs"><h2 id="pubs" class="sec">Publications and organisations <span class="n">${pubs.length}</span></h2>
${pubKinds.map(([k, h]) => { const l = pubs.filter((p) => p.kind === k); return l.length ? `<h3 class="sub">${h}</h3><ol class="ppl">${l.map(row).join('')}</ol>` : ''; }).join('')}</section>
<section aria-labelledby="unk" class="small"><h2 id="unk" class="sub">Not identified</h2><p>Links whose source isn't in the data yet: ${[...linkHosts].sort().join(', ') || 'none'}. Not counted: ${Object.entries(UNCONFIRMED).map(([k, v]) => `${esc(k)} (${esc(v)})`).join('; ')}.</p></section>`);
	for (const s of ctx.sources) {
		const groups = ['wrote', 'via', 'mentioned'].map((k) => [REL[s.type][k], s.entries.filter((e) => s.rank(e) === k)]).filter(([, l]) => l.length);
		const sites = s.domains.filter((d) => s.entries.some((e) => (e.data.link && host(e.data.link) === d) || e.body.includes(d)));
		const kindWord = s.type === 'person' ? 'Person' : { publication: 'Publication', organisation: 'Organisation', channel: 'Video channel or event' }[s.kind];
		const facts = [
			`${s.entries.length} ${s.entries.length === 1 ? 'entry' : 'entries'}: ${relSummary(s)}`,
			sites.length ? `${sites.map((d) => `<a href="https://${d}/">${d}</a>`).join(', ')}` : '',
			s.books.length ? `On my shelf: ${s.books.map((b) => `<i>${esc(b.title)}</i> (${b.status === 'reading' ? 'reading now' : b.status === 'read' ? 'read' : 'not yet read'})`).join(', ')}` : '',
		].filter(Boolean);
		write(`source-${s.slug}.html`, s.name, `<header class="pagehead"><p class="crumb"><a href="sources.html">Sources</a> / ${kindWord}</p><h1>${esc(s.name)}</h1><ul class="facts">${facts.map((f) => `<li>${f}</li>`).join('')}</ul></header>
${groups.map(([h, l], i) => `<section class="group" aria-labelledby="g${i}"><h2 id="g${i}" class="sec">${h} <span class="n">${l.length}</span></h2>${l.map((e) => `<div class="dated"><p class="date"><time datetime="${e.data.pubDate}">${dayLabel(e.date)}</time></p>${entryHTML(e, ctx)}</div>`).join('')}</section>`).join('')}`);
	}

	// collection, as an index
	for (const c of COLLECTIONS) {
		const map = es.find((e) => e.rel === c.map);
		const flat = ctx.collEntries.get(c);
		const item = (e) => {
			const kind = { notes: 'Note', links: 'Link', articles: 'Article' }[e.collection];
			const who = e.collection === 'links' ? ` · ${e.home ? esc(e.home.name) : esc(prettyHost(host(e.data.link)))}` : '';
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

	const stats = {
		entries: es.length,
		sources: { people: people.length, peopleMany: people.filter((p) => p.entries.length > 1).length, pubs: pubs.length, pubsMany: pubs.filter((p) => p.entries.length > 1).length },
		topPubs: pubs.slice(0, 10).map((p) => `${p.name}: ${p.entries.length} (${relSummary(p)})`),
		linksWithHome: es.filter((e) => e.collection === 'links' && e.home).length,
		linksTotal: es.filter((e) => e.collection === 'links').length,
		titlesCleaned: es.filter((e) => e.collection === 'links' && e.title !== e.data.title.trim()).map((e) => `${e.data.title}  →  ${e.title}  (${e.home ? e.home.name : prettyHost(host(e.data.link))})`),
		unidentifiedHosts: [...linkHosts],
		authorsDifferentFromHome: es.filter((e) => e.authors?.length).map((e) => `${e.title}: by ${e.authors.map((a) => a.name).join(', ')} (${e.home ? e.home.name : prettyHost(host(e.data.link))})`),
		tilNotOpening: ctx.tags.til.filter((e) => !/^\s*Today I learned/i.test(e.body)).map((e) => e.page),
		booksByPeople: ctx.sources.filter((s) => s.books.length).map((s) => `${s.name}: ${s.books.map((b) => b.title).join(', ')}`),
	};
	writeFileSync(join(HERE, 'stats.json'), JSON.stringify(stats, null, '\t'));
	// per-entry record for the source-model analysis (read by analyse.py)
	writeFileSync(join(HERE, 'entries.json'), JSON.stringify(es.map((e) => ({
		page: e.page, rel: e.rel, collection: e.collection, date: e.data.pubDate, title: e.data.title || null, clean: e.title || null,
		host: e.data.link ? host(e.data.link) : null, tags: e.tags, via: e.data.via || null,
		home: e.home ? e.home.slug : null, authors: (e.authors || []).map((a) => a.slug),
		rels: Object.fromEntries([...e.rels].map(([k, v]) => [k, [...v]])),
		first: plain(ownFirstPara(e.body)).slice(0, 160), bodyHosts: [...new Set([...e.body.matchAll(/https?:\/\/([^/\s)>"']+)/g)].map((m) => m[1].replace(/^www\./, '')))],
	})), null, '\t'));
	console.log(JSON.stringify(stats, null, 1));
}
await build();
