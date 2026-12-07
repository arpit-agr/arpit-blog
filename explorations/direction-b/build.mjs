// Direction B prototype: a full-content log with people, kinds and one collection.
// Reads src/data read-only; writes only to explorations/direction-b/out/.
// Run from the repo root: node explorations/direction-b/build.mjs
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
const { people: PEOPLE, notPeople, unconfirmed } = J('people.json');
const { collections: COLLECTIONS } = J('collections.json');
const { made: MADE } = J('made.json');
const PAGE_SIZE = 20;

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
		e.made = MADE.find((m) => m.announcedIn === e.rel);
		e.kind = e.made ? 'made' : e.collection === 'articles' ? 'article' : e.collection === 'links' ? 'link' : e.tags.includes('til') ? 'til' : 'note';
	}
	return es.sort((a, b) => b.date - a.date);
}
const KIND = { note: 'Note', til: 'TIL', link: 'Link', article: 'Article', made: 'Made' };
const KIND_LONG = { note: 'Note', til: 'Today I learned', link: 'Link', article: 'Article', made: 'Something I made' };

/* ---------- helpers ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...o }).format(d);
const dayKey = (d) => fmt(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
const dayLabel = (d) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const timeLabel = (d) => fmt(d, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', ' ');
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

/* ---------- markdown ---------- */
const fenceLangs = new Set();
function scanLangs(es) { for (const e of es) for (const m of e.body.matchAll(/```(\w+)/g)) fenceLangs.add(m[1]); }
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
	// footnotes: [^x]: text, continuation lines indented
	const notes = [];
	body = body.replace(/^\[\^(\w+)\]:[ \t]*((?:.*)(?:\n(?:[ \t]{2,}|\t).*)*)/gm, (all, k, text) => { notes.push([k, text.replace(/\n\s+/g, ' ').trim()]); return ''; });
	const order = notes.map((n) => n[0]);
	body = body.replace(/\[\^(\w+)\]/g, (all, k) => { const n = order.indexOf(k) + 1; return n ? `<sup><a href="#fn-${uid}-${k}" id="ref-${uid}-${k}" aria-label="Footnote ${n}">${n}</a></sup>` : all; });
	// markdown links inside raw HTML blocks (MDX renders these; markdown-it would not)
	body = body.replace(/^(\s*<.*|\t+.*)$/gm, (line) => line.replace(/\[([^\]]+)\]\(<?([^)>\s]+)>?\)/g, '<a href="$2">$1</a>').replace(/(^|[\s(])_([^_]+)_(?=[\s).,]|$)/g, '$1<em>$2</em>'));
	// images next to the post
	body = body.replace(/!\[([^\]]*)\]\(\.\/([^)]+)\)/g, (all, alt, f) => { const src = join(e.dir, f); const name = `${e.id.replace(/\//g, '-')}-${f}`; if (existsSync(src)) copyFileSync(src, join(OUT, 'img', name)); return `![${alt}](img/${name})`; });
	let html = md.render(body);
	if (notes.length) html += `<section class="footnotes" aria-label="Footnotes"><ol>${notes.map(([k, t]) => `<li id="fn-${uid}-${k}">${md.renderInline(t)} <a href="#ref-${uid}-${k}" aria-label="Back to reference ${order.indexOf(k) + 1}">↩</a></li>`).join('')}</ol></section>`;
	return html.replace(/href="([^"]+)"/g, (all, href) => {
		const p = href.replace(/^https?:\/\/(www\.)?arpit\.blog/, '').replace(/[?#].*$/, '').replace(/\/?$/, '/');
		const t = href.match(/^(https?:\/\/(www\.)?arpit\.blog)?\//) && ctx.byUrl.get(p);
		return t ? `href="${t.page}"` : all;
	});
}

/* ---------- people ---------- */
function linkPeople(es) {
	const rx = (n) => new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u');
	for (const e of es) {
		e.people = new Map();
		const add = (p, r) => { if (!e.people.has(p.slug)) e.people.set(p.slug, new Set()); e.people.get(p.slug).add(r); };
		const text = plain(e.body);
		const bodyHosts = [...e.body.matchAll(/https?:\/\/([^/\s)>"']+)/g)].map((m) => m[1].replace(/^www\./, ''));
		const first = plain(ownFirstPara(e.body));
		for (const p of PEOPLE) {
			const named = p.names.some((n) => rx(n).test(text));
			if (e.collection === 'links') {
				const h = host(e.data.link);
				const byHost = p.domains.includes(h);
				const byTitle = p.names.some((n) => n.includes(' ') && rx(n).test(e.data.title));
				const byLead = p.names.some((n) => n.includes(' ') && (new RegExp(`^(In this (article|talk|video|post|episode), )?${n}\\b`).test(first) || new RegExp(`\\b(from|by) ${n}\\b`).test(first)));
				if (byHost || byTitle || byLead) add(p, 'wrote');
			}
			if (e.data.via && p.via.includes(e.data.via.label)) add(p, 'via');
			const wrote = e.people.get(p.slug)?.has('wrote');
			if (!wrote && (named || bodyHosts.some((h) => p.domains.includes(h)) || (p.tag && e.tags.includes(p.tag)))) add(p, 'mentioned');
		}
	}
	const idx = PEOPLE.map((p) => {
		const list = es.filter((e) => e.people.has(p.slug));
		// each entry counted once, under its strongest relationship
		const rank = (e) => { const r = e.people.get(p.slug); return r.has('wrote') ? 'wrote' : r.has('via') ? 'via' : 'mentioned'; };
		const n = (r) => list.filter((e) => rank(e) === r).length;
		return { ...p, entries: list, wrote: n('wrote'), via: n('via'), mentioned: n('mentioned') };
	}).filter((p) => p.entries.length).sort((a, b) => b.entries.length - a.entries.length || a.name.localeCompare(b.name));
	return idx;
}

/* ---------- page parts ---------- */
const NAV = [['index.html', 'Everything'], ['notes.html', 'Notes'], ['links.html', 'Links'], ['articles.html', 'Articles'], ['til.html', 'TIL'], ['people.html', 'People']];
function layout({ title, body, current, wide = false }) {
	return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}${title === "Arpit's Blog" ? '' : " · Arpit's Blog"}</title><link rel="stylesheet" href="site.css"></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="site"><div class="mast"><a class="brand" href="index.html"><img src="banner.svg" alt="Arpit's Blog" width="220" height="23"></a><p class="tagline">The online home of Arpit Agrawal, a web designer-developer from India.</p></div>
<nav aria-label="Main"><ul>${NAV.map(([h, l]) => `<li><a href="${h}"${current === h ? ' aria-current="page"' : ''}>${l}</a></li>`).join('')}</ul></nav></header>
<main id="main" class="${wide ? 'wide' : ''}">${body}</main>
<footer class="site"><p><a href="https://arpit.blog/search/">Search</a> · <a href="https://arpit.blog/archive/">Archive</a> · <a href="https://arpit.blog/tags/">Tags</a> · Feeds: <a href="https://arpit.blog/notes/rss.xml">notes feed</a>, <a href="https://arpit.blog/links/rss.xml">links feed</a>, <a href="https://arpit.blog/articles/rss.xml">articles feed</a> · <a href="mailto:hello@arpit.codes">hello@arpit.codes</a></p>
<p class="proto">Direction B prototype. Content from arpit.blog, rendered by a test script in <code>explorations/direction-b</code>. Footer links go to the live site.</p></footer></body></html>`;
}
function peopleLine(e, ctx, { mentions = false } = {}) {
	const out = [];
	for (const want of ['wrote', 'via']) for (const [slug, rels] of e.people) {
		const p = ctx.personBy[slug];
		if (want === 'wrote' && rels.has('wrote') && e.collection === 'links') out.push(`by <a class="person" href="person-${slug}.html">${esc(p.name)}</a>`);
		if (want === 'via' && rels.has('via')) out.push(`via <a class="person" href="person-${slug}.html">${esc(p.name)}</a>`);
	}
	if (e.data.via && ![...e.people.values()].some((r) => r.has('via'))) out.push(`via <a href="${esc(e.data.via.url)}">${esc(e.data.via.label)}</a>`);
	if (mentions) {
		const m = [...e.people].filter(([s, r]) => r.has('mentioned') && !r.has('via')).map(([s]) => `<a class="person" href="person-${s}.html">${esc(ctx.personBy[s].name)}</a>`);
		if (m.length) out.push(`mentions ${m.join(', ')}`);
	}
	return out;
}
function entryHTML(e, ctx, { level = 3, page = false, mentions = false } = {}) {
	const uid = e.page.replace(/\W/g, '').slice(0, 24);
	const H = `h${level}`;
	let head;
	if (e.kind === 'link') head = `<${H} class="t"><a href="${esc(e.data.link)}">${esc(e.data.title)}</a> <span class="src">${esc(host(e.data.link))}</span></${H}>`;
	else if (e.kind === 'article') head = `<${H} class="t">${page ? esc(e.data.title) : `<a href="${e.page}">${esc(e.data.title)}</a>`}</${H}>`;
	else head = `<${H} class="vh">${esc(KIND[e.kind])}: ${esc(firstSentence(e.body))}</${H}>`;
	const coll = ctx.inCollection.get(e);
	const meta = [
		...peopleLine(e, ctx, { mentions }),
		...(coll ? [`part of <a href="collection-${coll.c.slug}.html">${esc(coll.c.title)}</a>`] : []),
		...(page ? [] : [e.tags.filter((t) => t !== 'til').map((t) => `<a class="tag" href="tag-${t}.html">${esc(t)}</a>`).join(' ')]),
	].filter(Boolean);
	const len = e.kind === 'article' ? `<span class="len">${words(e.body)} words</span>` : '';
	return `<article class="entry k-${e.kind}">
<div class="gut"><span class="kind" title="${esc(KIND_LONG[e.kind])}">${esc(KIND[e.kind])}</span>${page ? '' : `<a class="time" href="${e.page}" aria-label="Permalink, ${esc(dayLabel(e.date))} ${esc(timeLabel(e.date))}"><time datetime="${e.data.pubDate}">${timeLabel(e.date)}</time></a>`}${len}</div>
<div class="txt">${head}<div class="body">${render(e, ctx, uid)}</div>${meta.length ? `<p class="foot">${meta.join(' <span aria-hidden="true">·</span> ')}</p>` : ''}</div>
</article>`;
}
function log(list, ctx, opts = {}) {
	const days = new Map();
	for (const e of list) { const k = dayKey(e.date); if (!days.has(k)) days.set(k, []); days.get(k).push(e); }
	return [...days.values()].map((l) => `<section class="day" aria-labelledby="d-${l[0].page}"><h2 id="d-${l[0].page}"><time datetime="${dayKey(l[0].date).split('/').reverse().join('-')}">${dayLabel(l[0].date)}</time></h2>${l.map((e) => entryHTML(e, ctx, opts)).join('')}</section>`).join('');
}
function bar(p, max) {
	const w = (n) => ((n / max) * 100).toFixed(1);
	return `<span class="seg" aria-hidden="true"><span class="s-wrote" style="width:${w(p.wrote)}%"></span><span class="s-via" style="width:${w(p.via)}%"></span><span class="s-men" style="width:${w(p.mentioned)}%"></span></span>`;
}
function rail(ctx) {
	const top = ctx.people.slice(0, 12), max = top[0].entries.length;
	const c = COLLECTIONS[0];
	return `<aside class="rail" aria-labelledby="rail-people">
<section><h2 id="rail-people">People I learn from</h2><ol class="ppl">${top.map((p) => `<li><a href="person-${p.slug}.html">${esc(p.name)}</a>${bar(p, max)}<span class="n">${p.entries.length}<span class="vh"> entries</span></span></li>`).join('')}</ol>
<p class="small"><a href="people.html">All ${ctx.people.length} people</a>. Counts are entries, not mentions.</p></section>
<section aria-labelledby="rail-coll"><h2 id="rail-coll">Collection</h2><p><a href="collection-${c.slug}.html">${esc(c.title)}</a></p><p class="small">${ctx.collEntries.get(c).length} notes, links and articles, placed along the steps CSS takes to settle a value.</p></section>
<section aria-labelledby="rail-made"><h2 id="rail-made">Made</h2><p><a href="${esc(MADE[0].url)}">${esc(MADE[0].title)}</a></p></section>
</aside>`;
}
function pager(n, pages, base) {
	const href = (i) => (i === 1 ? `${base}.html` : `${base}-${i}.html`);
	return `<nav class="pager" aria-label="Pages">${n > 1 ? `<a href="${href(n - 1)}" rel="prev">← Newer</a>` : '<span></span>'}<span>Page ${n} of ${pages}</span>${n < pages ? `<a href="${href(n + 1)}" rel="next">Older →</a>` : '<span></span>'}</nav>`;
}

/* ---------- build ---------- */
async function build() {
	const es = load();
	scanLangs(es);
	hl = await createHighlighter({ themes: ['github-light', 'github-dark'], langs: [...fenceLangs].filter((l) => !['text', 'txt'].includes(l)).map((l) => (l === 'js' ? 'javascript' : l)).concat(['javascript']) }).catch(async () => createHighlighter({ themes: ['github-light', 'github-dark'], langs: ['css', 'html', 'javascript', 'astro', 'json', 'shell'] }));
	rmSync(OUT, { recursive: true, force: true });
	mkdirSync(join(OUT, 'img'), { recursive: true });
	copyFileSync(join(HERE, 'site.css'), join(OUT, 'site.css'));
	copyFileSync(join(ROOT, 'src/images/banner.svg'), join(OUT, 'banner.svg'));
	copyFileSync(join(ROOT, 'src/fonts/Figtree-VariableFont_wght-subset.woff2'), join(OUT, 'figtree.woff2'));
	const ctx = { byUrl: new Map(es.map((e) => [e.url, e])) };
	ctx.people = linkPeople(es);
	ctx.personBy = Object.fromEntries(ctx.people.map((p) => [p.slug, p]));
	ctx.inCollection = new Map(); ctx.collEntries = new Map();
	for (const c of COLLECTIONS) {
		const flat = [];
		const mapEntry = es.find((x) => x.rel === c.map);
		flat.push(mapEntry); ctx.inCollection.set(mapEntry, { c, stage: { name: 'Start here' } });
		for (const s of c.stages) for (const r of s.entries) { const e = es.find((x) => x.rel === r); if (!e) throw new Error(`Collection entry missing: ${r}`); flat.push(e); ctx.inCollection.set(e, { c, stage: s }); }
		ctx.collEntries.set(c, flat);
	}
	// backlinks
	for (const e of es) e.backlinks = [];
	for (const e of es) for (const m of e.body.matchAll(/\]\(<?((?:https?:\/\/(?:www\.)?arpit\.blog)?\/(?:notes|links|articles)\/[^)\s>#?]+)/g)) {
		const t = ctx.byUrl.get(m[1].replace(/^https?:\/\/(www\.)?arpit\.blog/, '').replace(/\/?$/, '/'));
		if (t && t !== e && !t.backlinks.includes(e)) t.backlinks.push(e);
	}
	const write = (f, html) => writeFileSync(join(OUT, f), html);

	// home and type feeds, paginated
	const feeds = [
		['index', 'Everything', es, true, "Arpit's Blog"],
		['notes', 'Notes', es.filter((e) => e.collection === 'notes'), false, 'Notes'],
		['links', 'Links', es.filter((e) => e.collection === 'links'), false, 'Links'],
		['articles', 'Articles', es.filter((e) => e.collection === 'articles'), false, 'Articles'],
		['til', 'TIL', es.filter((e) => e.tags.includes('til')), false, 'Today I learned'],
	];
	for (const [base, label, list, withRail, title] of feeds) {
		const pages = Math.ceil(list.length / PAGE_SIZE);
		for (let n = 1; n <= pages; n++) {
			const slice = list.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE);
			const intro = base === 'index' ? '' : `<div class="intro"><h1>${esc(title)}</h1><p class="small">${list.length} entries${base === 'til' ? ', tagged til across notes, links and articles' : ''}.</p></div>`;
			const h1 = base === 'index' ? `<h1 class="vh">Everything, newest first${n > 1 ? `, page ${n}` : ''}</h1>` : '';
			write(`${n === 1 ? base : `${base}-${n}`}.html`, layout({ title, current: `${base}.html`, wide: withRail && n === 1, body: `${withRail && n === 1 ? '<div class="withrail">' : ''}<div class="logcol">${h1}${intro}${log(slice, ctx)}${pager(n, pages, base)}</div>${withRail && n === 1 ? rail(ctx) + '</div>' : ''}` }));
		}
	}
	// tag pages
	const tags = {};
	for (const e of es) for (const t of e.tags) (tags[t] ||= []).push(e);
	for (const [t, list] of Object.entries(tags)) write(`tag-${t}.html`, layout({ title: `Tagged ${t}`, body: `<div class="logcol"><div class="intro"><h1>Tagged <em>${esc(t)}</em></h1><p class="small">${list.length} ${list.length === 1 ? 'entry' : 'entries'}</p></div>${log(list, ctx)}</div>` }));

	// entry pages
	for (const e of es) {
		const coll = ctx.inCollection.get(e);
		let collNav = '';
		if (coll) {
			const flat = ctx.collEntries.get(coll.c), i = flat.indexOf(e), prev = flat[i - 1], next = flat[i + 1];
			const name = (x) => (x.data.title && x.kind !== 'link' ? x.data.title : x.kind === 'link' ? x.data.title : firstSentence(x.body));
			collNav = `<nav class="collnav" aria-label="${esc(coll.c.title)}"><p><span class="lbl">Part of</span> <a href="collection-${coll.c.slug}.html">${esc(coll.c.title)}</a> · ${esc(coll.stage.name)} · ${i + 1} of ${flat.length}</p><ul>${prev ? `<li><span class="lbl">Before</span> <a href="${prev.page}">${esc(name(prev))}</a></li>` : ''}${next ? `<li><span class="lbl">Next</span> <a href="${next.page}">${esc(name(next))}</a></li>` : ''}</ul></nav>`;
		}
		const back = e.backlinks.length ? `<section class="back" aria-labelledby="bl"><h2 id="bl">Linked from</h2><ul>${e.backlinks.map((b) => `<li><a href="${b.page}">${esc(b.data.title || firstSentence(b.body))}</a></li>`).join('')}</ul></section>` : '';
		const date = `<p class="when"><time datetime="${e.data.pubDate}">${dayLabel(e.date)}, ${timeLabel(e.date)}</time>${e.data.updatedDate ? ` · updated <time datetime="${e.data.updatedDate}">${dayLabel(new Date(e.data.updatedDate))}</time>` : ''}</p>`;
		const tagline = `<p class="tags">Tagged ${e.tags.map((t) => `<a class="tag" href="${t === 'til' ? 'til.html' : `tag-${t}.html`}">${esc(t)}</a>`).join(' ')}</p>`;
		write(e.page, layout({ title: e.data.title || `${KIND[e.kind]}: ${firstSentence(e.body)}`, current: `${e.collection}.html`, body: `<div class="single">${date}${entryHTML(e, ctx, { level: 1, page: true, mentions: true })}${collNav}${back}${tagline}</div>` }));
	}

	// people
	const max = ctx.people[0].entries.length;
	const many = ctx.people.filter((p) => p.entries.length > 1), once = ctx.people.filter((p) => p.entries.length === 1);
	const row = (p) => `<li><a href="person-${p.slug}.html">${esc(p.name)}</a>${bar(p, max)}<span class="n">${p.entries.length}</span><span class="why">${[p.wrote && `linked ${p.wrote}`, p.via && `sent me ${p.via}`, p.mentioned && `mentioned ${p.mentioned}`].filter(Boolean).join(' · ')}</span></li>`;
	write('people.html', layout({ title: 'People I learn from', current: 'people.html', body: `<div class="logcol ppage"><div class="intro"><h1>People I learn from</h1>
<p>Everyone whose work I've linked to, who sent me something, or whom I mention, counted by entry. ${ctx.people.length} people across ${new Set(ctx.people.flatMap((p) => p.entries)).size} of ${es.length} entries.</p>
<p class="legend small" aria-hidden="true"><span><i class="s-wrote"></i>I linked to their work</span><span><i class="s-via"></i>they sent me there</span><span><i class="s-men"></i>I mention them</span></p></div>
<ol class="ppl big">${many.map(row).join('')}</ol>
<h2 class="sub">Once</h2><p class="once">${once.map((p) => `<a href="person-${p.slug}.html">${esc(p.name)}</a>`).join(', ')}.</p>
<h2 class="sub">Not counted as people</h2><p class="small">Publications and organisations: ${notPeople.join(', ')}. Not confirmed: ${Object.entries(unconfirmed).map(([k, v]) => `${esc(k)} (${esc(v)})`).join('; ')}.</p></div>` }));
	for (const p of ctx.people) {
		const rank = (e) => { const r = e.people.get(p.slug); return r.has('wrote') ? 'wrote' : r.has('via') ? 'via' : 'mentioned'; };
		const groups = [['wrote', 'Their work I linked to'], ['via', 'Things they sent me to'], ['mentioned', 'Where I mention them']].map(([k, h]) => [h, p.entries.filter((e) => rank(e) === k)]).filter(([, l]) => l.length);
		const sites = p.domains.filter((d) => p.entries.some((e) => (e.data.link && host(e.data.link) === d) || e.body.includes(d)));
		write(`person-${p.slug}.html`, layout({ title: p.name, current: 'people.html', body: `<div class="logcol"><div class="intro"><p class="crumb"><a href="people.html">People</a></p><h1>${esc(p.name)}</h1>
<p>${p.entries.length} ${p.entries.length === 1 ? 'entry' : 'entries'}: ${[p.wrote && `${p.wrote} linking to their work`, p.via && `${p.via} they sent me to`, p.mentioned && `${p.mentioned} mentioning them`].filter(Boolean).join(', ')}.${sites.length ? ` Their site${sites.length > 1 ? 's' : ''}: ${sites.map((d) => `<a href="https://${d}/">${d}</a>`).join(', ')}.` : ''}</p></div>
${groups.map(([h, l], i) => `<section class="pgroup" aria-labelledby="g${i}"><h2 id="g${i}" class="sub">${h} <span class="n">${l.length}</span></h2>${l.map((e) => `<div class="pentry"><p class="pdate"><a href="${e.page}"><time datetime="${e.data.pubDate}">${dayLabel(e.date)}</time></a></p>${entryHTML(e, ctx)}</div>`).join('')}</section>`).join('')}</div>` }));
	}

	// collection
	for (const c of COLLECTIONS) {
		const map = es.find((e) => e.rel === c.map);
		const flat = ctx.collEntries.get(c);
		const ppl = ctx.people.filter((p) => flat.some((e) => e.people.has(p.slug)));
		const stages = c.stages.filter((s) => s.entries.length);
		let n = 0;
		write(`collection-${c.slug}.html`, layout({ title: c.title, body: `<div class="coll">
<header class="chead"><p class="crumb">Collection</p><h1>${esc(c.title)}</h1>
${c.intro ? `<p class="lede">${esc(c.intro)}</p>` : `<p class="slot">An introduction in your words goes here: why these pieces belong together.</p>`}
<p class="small">${flat.length} pieces, ${fmt(flat.reduce((a, e) => (e.date < a ? e.date : a), new Date()), { month: 'short', year: 'numeric' })} to ${fmt(flat.reduce((a, e) => (e.date > a ? e.date : a), new Date(0)), { month: 'short', year: 'numeric' })}. Arranged by the steps in <a href="${map.page}">${esc(map.data.title)}</a>, not by date.</p></header>
<nav class="cmap" aria-label="Contents"><ol><li><p class="stage"><b>Start here</b></p><ol><li><span class="kind">${KIND[map.kind]}</span> <a href="#p-${map.page}">${esc(map.data.title)}</a></li></ol></li>${stages.map((s) => `<li><p class="stage"><b>${esc(s.name)}</b> <span>${esc(s.gloss)}</span></p><ol>${s.entries.map((r) => { const e = es.find((x) => x.rel === r); n++; return `<li><span class="kind">${KIND[e.kind]}</span> <a href="#p-${e.page}">${esc(e.kind === 'link' || e.kind === 'article' ? e.data.title : firstSentence(e.body))}</a></li>`; }).join('')}</ol></li>`).join('')}</ol>
<p class="small">People in this collection: ${ppl.map((p) => `<a href="person-${p.slug}.html">${esc(p.name)}</a>`).join(', ')}.</p></nav>
<section class="cstage" aria-labelledby="s-map"><h2 id="s-map"><span class="step">0</span> Start here</h2><p class="gloss">The article the rest of the collection hangs on.</p><div class="cpiece" id="p-${map.page}"><p class="pdate"><a href="${map.page}"><time datetime="${map.data.pubDate}">${dayLabel(map.date)}</time></a></p>${entryHTML(map, ctx)}</div></section>
${stages.map((s, i) => `<section class="cstage" aria-labelledby="s${i}"><h2 id="s${i}"><span class="step">${c.stages.indexOf(s) + 1}</span> ${esc(s.name)}</h2><p class="gloss">${esc(s.gloss)}</p>${s.entries.map((r) => { const e = es.find((x) => x.rel === r); return `<div class="cpiece" id="p-${e.page}"><p class="pdate"><a href="${e.page}"><time datetime="${e.data.pubDate}">${dayLabel(e.date)}</time></a></p>${entryHTML(e, ctx)}</div>`; }).join('')}</section>`).join('')}
</div>` }));
	}
	// report numbers for the evaluation page
	const stats = {
		entries: es.length,
		kinds: Object.fromEntries(Object.keys(KIND).map((k) => [k, es.filter((e) => e.kind === k).length])),
		peopleTotal: ctx.people.length, peopleMany: many.length, peopleOnce: once.length,
		entriesWithPeople: new Set(ctx.people.flatMap((p) => p.entries)).size,
		top: ctx.people.slice(0, 15).map((p) => `${p.name}: ${p.entries.length} (linked ${p.wrote}, sent ${p.via}, mentioned ${p.mentioned})`),
		tagOnly: PEOPLE.filter((p) => p.tag).map((p) => { const q = ctx.personBy[p.slug]; return `${p.name}: tag ${es.filter((e) => e.tags.includes(p.tag)).length}, derived ${q ? q.entries.length : 0}`; }),
		viaUnmatched: [...new Set(es.filter((e) => e.data.via && ![...e.people.values()].some((r) => r.has('via'))).map((e) => e.data.via.label))],
		homeWords: es.slice(0, PAGE_SIZE).reduce((a, e) => a + words(e.body), 0),
		pageWords: Array.from({ length: Math.ceil(es.length / PAGE_SIZE) }, (_, i) => es.slice(i * PAGE_SIZE, (i + 1) * PAGE_SIZE).reduce((a, e) => a + words(e.body), 0)),
		codeBlocksOnHome: es.slice(0, PAGE_SIZE).reduce((a, e) => a + (e.body.match(/```/g) || []).length / 2, 0),
		linkPeopleCoverage: `${es.filter((e) => e.collection === 'links' && [...e.people.values()].some((r) => r.has('wrote'))).length} of ${es.filter((e) => e.collection === 'links').length} links have an identified author`,
	};
	writeFileSync(join(HERE, 'stats.json'), JSON.stringify(stats, null, '\t'));
	console.log(JSON.stringify(stats, null, 1));
}
await build();
