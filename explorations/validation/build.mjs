// Prototype builder and content-model tests for the revised Margins direction.
// Reads src/data read-only. Writes only to explorations/validation/.
// Run from the repo root: node explorations/validation/build.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, existsSync } from 'node:fs';
import { join, relative, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import MarkdownIt from 'markdown-it';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const DATA = join(ROOT, 'src', 'data');
const OUT = join(HERE, 'out');
const model = JSON.parse(readFileSync(join(HERE, 'model.json'), 'utf8'));
const md = new MarkdownIt({ html: true, linkify: false, typographer: false });

/* ---------- load ---------- */
function walk(dir) {
	return readdirSync(dir).flatMap((f) => {
		const p = join(dir, f);
		return statSync(p).isDirectory() ? walk(p) : /\.mdx?$/.test(f) ? [p] : [];
	});
}
function parse(file) {
	const raw = readFileSync(file, 'utf8');
	const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
	const data = YAML.parse(m[1]);
	const rel = relative(DATA, file);
	const collection = rel.split('/')[0];
	let id = rel.slice(collection.length + 1).replace(/\.mdx?$/, '');
	if (id.endsWith('/index')) id = id.slice(0, -'/index'.length);
	return { file: rel, collection, id, data, body: m[2] };
}
export function load(mutate) {
	let entries = ['notes', 'articles', 'links'].flatMap((c) => walk(join(DATA, c)).map(parse));
	for (const e of entries) {
		const extra = model.tagAdditions[e.file] || [];
		e.data.tags = [...new Set([...(e.data.tags || []), ...extra])];
	}
	if (mutate) entries = mutate(entries);
	entries = entries.filter((e) => e.data.draft !== true);
	for (const e of entries) {
		const ts = String(e.data.pubDate);
		if (!ts.endsWith('+05:30')) throw new Error(`Unexpected offset in ${e.file}`);
		e.date = new Date(ts);
		e.url = `/${e.collection}/${ts.slice(0, 4)}/${ts.slice(5, 7)}/${e.id}/`;
		e.page = `${e.collection}-${e.id.replace(/\//g, '-')}.html`;
	}
	return entries.sort((a, b) => b.date - a.date);
}

/* ---------- analysis ---------- */
const SITE = /^https?:\/\/(www\.)?arpit\.blog/;
export function linksIn(body) {
	const out = [];
	for (const m of body.matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)|href="([^"]+)"/g)) out.push(m[1] || m[2]);
	return out;
}
function normalise(href) {
	let p = href.replace(SITE, '');
	if (!p.startsWith('/')) return null; // external or relative asset
	p = p.split('#')[0].split('?')[0];
	if (!p.endsWith('/') && !/\.\w+$/.test(p)) p += '/';
	return p;
}
const words = (s) => (s.match(/[\p{L}\p{N}’'-]+/gu) || []).length;
export function ownWords(body) {
	let code = false;
	return words(
		body
			.split('\n')
			.filter((l) => {
				if (/^```/.test(l)) return (code = !code), false;
				return !code && !/^>/.test(l);
			})
			.join(' ')
			.replace(/<[^>]+>/g, ' ')
			.replace(/\]\([^)]*\)/g, ']'),
	);
}
export function kind(e) {
	if (e.collection === 'articles') return 'article';
	if (e.collection === 'notes') return 'note';
	// A link post whose first block is a quotation leads with the kept passage (author-controlled, no metadata)
	const first = e.body.split('\n').find((l) => l.trim());
	return first && first.startsWith('>') ? 'kept' : 'link';
}
export function cleanTitle(t) {
	// Strip one trailing site name: " - Site", " | Site", " – Site", " — Site" (site part ≤ 6 words, title part ≥ 2 words)
	const m = t.match(/^(.*\S)\s+[|–—-]\s+([^|–—]{2,60})$/);
	if (m && words(m[2]) <= 6 && words(m[1]) >= 2) return { title: m[1], site: m[2] };
	return { title: t, site: null };
}
export function analyse(entries) {
	const byUrl = new Map(entries.map((e) => [e.url, e]));
	const back = new Map(entries.map((e) => [e.url, []]));
	const broken = [];
	const made = model.made.map((m) => ({ ...m, mentions: [] }));
	const books = Object.entries(model.bookUrls).map(([id, url]) => ({ id, url, mentions: [] }));
	for (const e of entries) {
		e.outbound = [];
		for (const href of linksIn(e.body)) {
			for (const m of made) if (href.startsWith(m.url) && !m.mentions.includes(e)) m.mentions.push(e);
			for (const b of books) if (href.startsWith(b.url) && !b.mentions.includes(e)) b.mentions.push(e);
			const p = normalise(href);
			if (!p) continue;
			const target = byUrl.get(p);
			if (target && target !== e) {
				e.outbound.push(target);
				back.get(target.url).push(e);
			} else if (!target && /^\/(notes|articles|links|blog)\//.test(p)) broken.push({ from: e.file, href });
		}
	}
	for (const e of entries) e.backlinks = [...new Set(back.get(e.url))];
	const tagCount = {};
	for (const e of entries) for (const t of e.data.tags) tagCount[t] = (tagCount[t] || 0) + 1;
	const threads = Object.entries(model.threads).map(([tag, t]) => ({ tag, ...t, entries: entries.filter((e) => e.data.tags.includes(tag)).reverse() }));
	const lonelyTags = Object.entries(tagCount).filter(([, n]) => n === 1).map(([t]) => t);
	const near = (a, b) => a !== b && lev(a, b) <= 2 && Math.min(a.length, b.length) > 3;
	const suspects = lonelyTags.flatMap((t) => Object.keys(tagCount).filter((u) => tagCount[u] > 1 && near(t, u)).map((u) => `${t} → ${u}?`));
	return { byUrl, broken, made, books, threads, tagCount, suspects };
}
function lev(a, b) {
	const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
	for (let j = 1; j <= b.length; j++) d[0][j] = j;
	for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
	return d[a.length][b.length];
}

/* ---------- render ---------- */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', ...o }).format(d);
const longDate = (d) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = (d) => fmt(d, { day: 'numeric', month: 'short' });
const domain = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
function label(e) {
	const k = kind(e);
	if (k === 'article') return e.data.title;
	if (k === 'note') return firstSentence(e.body);
	return e.data.title;
}
// Notes have no title: name them by their opening words so links say what they lead to.
function firstSentence(body) {
	const p = body.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !/^(```|<|import |!\[|\||>)/.test(s)) || '';
	const text = md.renderInline(p).replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
	const s = (text.match(/^.+?[.?!:](?=\s|$)/) || [text])[0];
	return s.length > 80 ? s.slice(0, s.lastIndexOf(' ', 77)) + '…' : s;
}
function firstPara(body) {
	const p = body.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !/^(```|<|import |!\[|\|)/.test(s));
	return p ? md.renderInline(p.replace(/^>\s?/gm, '').replace(/^[-*]\s+/gm, '')) : '';
}
function firstQuote(body) {
	const q = body.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s.startsWith('>'));
	return q ? md.renderInline(q.split('\n').map((l) => l.replace(/^>\s?/, '')).join(' ').replace(/^[-*]\s+/, '')) : '';
}
function rewrite(html, ctx) {
	return html.replace(/href="([^"]+)"/g, (all, href) => {
		const p = normalise(href.replace(/&amp;/g, '&'));
		const t = p && ctx.byUrl.get(p);
		return t ? `href="${t.page}"` : all;
	});
}
function layout({ title, body, current }) {
	const nav = [['index.html', 'Writing'], ['topics.html', 'Topics'], ['library.html', 'Library'], ['people.html', 'People']];
	return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Arpit's Blog (prototype)</title><link rel="stylesheet" href="site.css"></head><body>
<a class="skip" href="#main">Skip to content</a>
<header class="site"><a class="brand" href="index.html"><img src="banner.svg" alt="Arpit's Blog" width="240" height="25"></a>
<nav aria-label="Main"><ul>${nav.map(([h, l]) => `<li><a href="${h}"${current === h ? ' aria-current="page"' : ''}>${l}</a></li>`).join('')}</ul></nav></header>
<main id="main">${body}</main>
<footer class="site"><p>Prototype for validation. Content from arpit.blog, rendered by a test script; some MDX features are not reproduced.</p></footer></body></html>`;
}
function indexRow(e) {
	const k = kind(e);
	const time = `<time datetime="${e.data.pubDate}">${shortDate(e.date)}</time>`;
	if (k === 'kept') {
		return `<li class="row kept"><blockquote class="clamp">${firstQuote(e.body)}</blockquote><p class="meta">${time} · <a href="${e.page}">${esc(e.data.title)}</a></p></li>`;
	}
	if (k === 'article') return `<li class="row article"><h3><a href="${e.page}">${esc(e.data.title)}</a></h3><p class="clamp">${e.data.summary ? esc(e.data.summary) : firstPara(e.body)}</p><p class="meta">${time} · article · ${words(e.body)} words</p></li>`;
	if (k === 'note') return `<li class="row note"><p class="clamp">${firstPara(e.body)}</p><p class="meta"><a href="${e.page}">${time}<span class="vh">, note: ${esc(firstSentence(e.body))}</span></a></p></li>`;
	return `<li class="row link"><p><a href="${e.page}">${esc(e.data.title)}</a> <span class="meta">${esc(domain(e.data.link))}</span></p><p class="clamp">${firstPara(e.body)}</p><p class="meta">${time}${e.data.via ? ` · via ${esc(e.data.via.label)}` : ''}</p></li>`;
}
function entryPage(e, ctx) {
	const k = kind(e);
	const html = rewrite(md.render(e.body.replace(/^import .*$/gm, '')), ctx).replace(/<pre>/g, '<pre tabindex="0">');
	let head;
	if (k === 'article') head = `<h1>${esc(e.data.title)}</h1>`;
	else if (k === 'note') head = `<h1 class="vh">Note, ${esc(longDate(e.date))}</h1>`;
	else head = `<h1 class="linkhead"><a href="${esc(e.data.link)}">${esc(e.data.title)}</a> <span class="meta">${esc(domain(e.data.link))}</span></h1>`;
	const prov = [];
	if (e.data.via) prov.push(`<p><span class="lbl">Found via</span> <a href="${esc(e.data.via.url)}">${esc(e.data.via.label)}</a></p>`);
	for (const t of ctx.threads.filter((t) => e.data.tags.includes(t.tag))) {
		const i = t.entries.indexOf(e);
		const prev = t.entries[i - 1], next = t.entries[i + 1];
		prov.push(`<div class="thread"><p><span class="lbl">Topic</span> <a href="topic-${t.tag}.html">${esc(t.title)}</a>, ${i + 1} of ${t.entries.length}</p><ul>${prev ? `<li>Earlier: <a href="${prev.page}">${esc(label(prev))}</a></li>` : ''}${next ? `<li>Later: <a href="${next.page}">${esc(label(next))}</a></li>` : ''}</ul></div>`);
	}
	if (e.backlinks.length) prov.push(`<div><p class="lbl">Linked from</p><ul>${e.backlinks.map((b) => `<li><a href="${b.page}">${esc(label(b))}</a></li>`).join('')}</ul></div>`);
	for (const m of ctx.made) if (m.mentions.includes(e)) prov.push(`<p><span class="lbl">About something I made</span> <a href="made-${m.id}.html">${esc(m.title)}</a></p>`);
	for (const b of ctx.books) if (b.mentions.includes(e)) prov.push(`<p><span class="lbl">From a book on my shelf</span> <a href="book-${b.id}.html">${esc(ctx.bookTitle(b.id))}</a></p>`);
	const dates = e.data.updatedDate
		? `<del><time datetime="${e.data.pubDate}">${longDate(e.date)}</time></del> <ins>Revised <time datetime="${e.data.updatedDate}">${longDate(new Date(e.data.updatedDate))}</time></ins>`
		: `<time datetime="${e.data.pubDate}">${longDate(e.date)}</time>`;
	const tags = e.data.tags.map((t) => `<a href="topics.html#t-${encodeURIComponent(t)}">${esc(t)}</a>`).join(', ');
	return layout({
		title: label(e),
		body: `<article class="entry${prov.length ? ' has-margin' : ''}">
<header class="ehead">${head}<p class="meta">${dates}</p></header>
<div class="body flow">${html}</div>
${prov.length ? `<aside class="margin" aria-label="About this entry">${prov.join('')}</aside>` : ''}
<footer class="efoot meta">Tagged ${tags}</footer></article>`,
	});
}
function timeline(list, from, to) {
	const span = to - from;
	return `<div class="tl" aria-hidden="true">${list.map((e, i) => `<span class="mk ${kind(e)}" style="left:${(((e.date - from) / span) * 100).toFixed(1)}%">${i + 1}</span>`).join('')}</div>`;
}

function build() {
	const entries = load();
	const ctx = analyse(entries);
	const books = JSON.parse(readFileSync(join(DATA, 'books.json'), 'utf8'));
	ctx.bookTitle = (id) => books.find((b) => b.id === id)?.title || id;
	mkdirSync(OUT, { recursive: true });
	for (const f of ['site.css', 'banner.svg']) copyFileSync(join(HERE, f), join(OUT, f));
	copyFileSync(join(ROOT, 'src/images/book-covers/eloquent-java-script.jpg'), join(OUT, 'eloquent-java-script.jpg'));
	copyFileSync(join(ROOT, 'src/fonts/Figtree-VariableFont_wght-subset.woff2'), join(OUT, 'figtree.woff2'));
	// index, grouped by month
	const months = new Map();
	for (const e of entries) {
		const key = fmt(e.date, { month: 'long', year: 'numeric' });
		if (!months.has(key)) months.set(key, []);
		months.get(key).push(e);
	}
	writeFileSync(join(OUT, 'index.html'), layout({ title: 'Writing', current: 'index.html', body: `<div class="intro"><h1>Writing</h1><p>Notes, links and articles by Arpit Agrawal, a web designer-developer from India. Newest first.</p></div>
${[...months].map(([m, list]) => `<section class="month" aria-labelledby="m-${list[0].page}"><h2 id="m-${list[0].page}">${m}</h2><ul class="rows" role="list">${list.map(indexRow).join('')}</ul></section>`).join('')}` }));
	for (const e of entries) writeFileSync(join(OUT, e.page), entryPage(e, ctx));
	// topics
	const tags = Object.entries(ctx.tagCount).sort((a, b) => b[1] - a[1]);
	writeFileSync(join(OUT, 'topics.html'), layout({ title: 'Topics', current: 'topics.html', body: `<div class="intro"><h1>Topics</h1></div>
<section aria-labelledby="th"><h2 id="th">Followed over time</h2><ul class="topics">${ctx.threads.map((t) => `<li><a href="topic-${t.tag}.html">${esc(t.title)}</a> <span class="meta">${t.entries.length} entries, ${fmt(t.entries[0].date, { month: 'short', year: 'numeric' })} – ${fmt(t.entries.at(-1).date, { month: 'short', year: 'numeric' })}</span></li>`).join('')}</ul></section>
<section aria-labelledby="all"><h2 id="all">All tags</h2><ul class="tags">${tags.map(([t, n]) => `<li id="t-${esc(t)}">${esc(t)} <span class="meta">${n}</span></li>`).join('')}</ul></section>` }));
	for (const t of ctx.threads) {
		const from = t.entries[0].date, to = t.entries.at(-1).date;
		writeFileSync(join(OUT, `topic-${t.tag}.html`), layout({ title: t.title, current: 'topics.html', body: `<div class="intro"><h1>${esc(t.title)}</h1>${t.description ? `<p>${esc(t.description)}</p>` : ''}<p class="meta">${t.entries.length} entries, oldest first</p></div>
${timeline(t.entries, from, to)}<h2 class="vh">Entries</h2><ol class="rows numbered">${t.entries.map(indexRow).join('')}</ol>` }));
	}
	for (const m of ctx.made) writeFileSync(join(OUT, `made-${m.id}.html`), layout({ title: m.title, body: `<div class="intro"><h1>${esc(m.title)}</h1><p><a class="go" href="${esc(m.url)}">Open ${esc(domain(m.url))}</a></p><p class="meta">Made by Arpit, ${longDate(new Date(m.date))}</p></div>
<section aria-labelledby="w"><h2 id="w">Written about it</h2><ol class="rows">${[...m.mentions].reverse().map(indexRow).join('')}</ol></section>` }));
	for (const b of ctx.books) {
		const book = books.find((x) => x.id === b.id);
		writeFileSync(join(OUT, `book-${b.id}.html`), layout({ title: book.title, current: 'library.html', body: `<div class="intro bookhead"><img src="eloquent-java-script.jpg" alt="" width="120"><div><h1>${esc(book.title)}</h1><p>${esc(book.author)} · ${esc(book.status)}</p></div></div>
<section aria-labelledby="w"><h2 id="w">Notes that came from it</h2><ol class="rows">${b.mentions.map(indexRow).join('')}</ol></section>` }));
	}
	writeFileSync(join(OUT, 'library.html'), layout({ title: 'Library', current: 'library.html', body: `<div class="intro"><h1>Library</h1><p>In this prototype only one book links to notes: <a href="book-eloquent-java-script.html">Eloquent JavaScript</a>. The real library page is unchanged.</p></div>` }));
	const people = {};
	for (const e of entries) if (e.data.via) (people[e.data.via.label] ||= []).push(e);
	writeFileSync(join(OUT, 'people.html'), layout({ title: 'People', current: 'people.html', body: `<div class="intro"><h1>People</h1><p>Who sent me to the things I linked, from each link's “via”.</p></div>
${Object.entries(people).sort((a, b) => b[1].length - a[1].length).map(([p, l], i) => `<section aria-labelledby="p${i}"><h2 id="p${i}">${esc(p)} <span class="meta">${l.length}</span></h2><ul class="rows">${l.map(indexRow).join('')}</ul></section>`).join('')}` }));
	return { entries, ctx, people };
}

/* ---------- content-model tests ---------- */
function tests() {
	const R = {};
	const base = load();
	const a = analyse(base);
	R.published = base.length;
	R.kinds = base.reduce((o, e) => ((o[kind(e)] = (o[kind(e)] || 0) + 1), o), {});
	R.internalLinks = base.reduce((n, e) => n + e.outbound.length, 0);
	R.entriesWithBacklinks = base.filter((e) => e.backlinks.length).map((e) => `${e.file} ← ${e.backlinks.map((b) => b.file).join(', ')}`);
	R.brokenInternal = a.broken;
	R.madeMentions = a.made.map((m) => `${m.title}: ${m.mentions.map((e) => e.file).join(', ')}`);
	R.bookMentions = a.books.map((b) => `${b.id}: ${b.mentions.map((e) => e.file).join(', ') || 'none'}`);
	R.threads = a.threads.map((t) => `${t.tag}: ${t.entries.length} entries`);
	R.multiThread = base.filter((e) => a.threads.filter((t) => e.data.tags.includes(t.tag)).length > 1).map((e) => e.file);
	R.tagsTotal = Object.keys(a.tagCount).length;
	R.tagsUsedOnce = Object.values(a.tagCount).filter((n) => n === 1).length;
	R.tagTypoSuspects = a.suspects;
	R.titleCleaning = base.filter((e) => e.collection === 'links').map((e) => [e.data.title, cleanTitle(e.data.title).title]).filter(([x, y]) => x !== y);
	R.titlesUnchanged = base.filter((e) => e.collection === 'links' && cleanTitle(e.data.title).title === e.data.title).map((e) => e.data.title);
	// Scenario: rename a file that others link to
	const rename = load((es) => es.map((e) => (e.file === 'notes/rollback-css.md' ? { ...e, id: 'css-rollback-values' } : e)));
	R.scenarioRename = analyse(rename).broken;
	// Scenario: change pubDate month of a linked note
	const redate = load((es) => es.map((e) => (e.file === 'notes/undefined-custom-property.md' ? { ...e, data: { ...e.data, pubDate: '2026-04-02T10:00:00+05:30' } } : e)));
	R.scenarioRedate = analyse(redate).broken;
	// Scenario: un-publish a linked note
	const remove = load((es) => es.map((e) => (e.file === 'notes/rollback-css.md' ? { ...e, data: { ...e.data, draft: true } } : e)));
	R.scenarioDraft = analyse(remove).broken;
	// Scenario: typo in a tag
	const typo = load((es) => es.map((e) => (e.file === 'notes/tabindex--1.md' ? { ...e, data: { ...e.data, tags: [...e.data.tags.filter((t) => t !== 'tabindex'), 'tabindx'] } } : e)));
	const at = analyse(typo);
	R.scenarioTypo = { suspects: at.suspects, threadSize: at.threads.find((t) => t.tag === 'tabindex').entries.length };
	// Scenario: rename a thread's tag
	R.scenarioThreadRename = 'Renaming tag "cascade" means editing every file that carries it (10) plus model.json; the build cannot detect the half-done state except as a shrunken topic.';
	// Kind classification against the manual read in review.html (28 kept)
	R.keptAuto = base.filter((e) => kind(e) === 'kept').length;
	R.zeroOwnWordLinks = base.filter((e) => e.collection === 'links' && ownWords(e.body) === 0).length;
	// own-words distribution for links, to see whether 'kept' vs 'link' is a real gap
	R.linkOwnWords = base.filter((e) => e.collection === 'links').map((e) => ownWords(e.body)).sort((x, y) => x - y);
	R.articleWords = base.filter((e) => e.collection === 'articles').map((e) => [e.id, words(e.body)]);
	R.noteWords = base.filter((e) => e.collection === 'notes').map((e) => words(e.body)).sort((x, y) => x - y);
	return R;
}

const built = build();
const results = tests();
writeFileSync(join(HERE, 'results.json'), JSON.stringify(results, null, 2));
console.log(`Built ${built.entries.length} entry pages. Results in results.json`);
