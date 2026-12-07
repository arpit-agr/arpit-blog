// Paste-able audit run in the browser on each prototype page. Returns plain data; no network.
(() => {
	const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
	const name = (el) => (el.getAttribute('aria-label') || el.innerText || el.querySelector('img')?.alt || '').replace(/\s+/g, ' ').trim();
	const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => +h.tagName[1]);
	const skips = headings.filter((l, i) => i && l > headings[i - 1] + 1).length;
	const landmarks = [...document.querySelectorAll('header,nav,main,aside,footer,[role]')].filter((e) => !e.closest('article') || e.tagName === 'ASIDE').map((e) => e.tagName.toLowerCase() + (e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : ''));
	const links = [...document.querySelectorAll('a[href]')];
	const byName = {};
	for (const a of links) (byName[name(a).toLowerCase()] ||= new Set()).add(a.getAttribute('href'));
	const ambiguous = Object.entries(byName).filter(([n, s]) => s.size > 1).map(([n, s]) => `${n} (${s.size} targets)`);
	const emptyLinks = links.filter((a) => !name(a)).length;
	const vague = links.filter((a) => /^(here|read more|link|more|#)$/i.test(name(a))).length;
	const imgsNoAlt = [...document.images].filter((i) => !i.hasAttribute('alt')).length;
	const overflowX = document.documentElement.scrollWidth - innerWidth;
	const wide = [...document.querySelectorAll('pre,table')].filter((p) => p.scrollWidth > p.clientWidth + 1).length;
	const scrollNotFocusable = [...document.querySelectorAll('pre,table')].filter((p) => p.scrollWidth > p.clientWidth + 1 && p.tabIndex < 0).length;
	const aside = document.querySelector('.margin');
	let asideOverlap = 0;
	if (aside && vis(aside)) { const a = aside.getBoundingClientRect(); for (const el of document.querySelectorAll('.body > *')) { const r = el.getBoundingClientRect(); if (r.right > a.left + 1 && r.left < a.right - 1 && r.bottom > a.top && r.top < a.bottom) asideOverlap++; } }
	const asideCol = aside && vis(aside) ? (aside.getBoundingClientRect().left > document.querySelector('.body').getBoundingClientRect().right ? 'beside' : 'below') : 'none';
	const measure = document.querySelector('.body p') ? Math.round(document.querySelector('.body p').getBoundingClientRect().width / (parseFloat(getComputedStyle(document.querySelector('.body p')).fontSize) * 0.5)) : null;
	const focusOrder = [...document.querySelectorAll('a[href],button,input,[tabindex]:not([tabindex="-1"])')].filter(vis).slice(0, 12).map((e) => name(e).slice(0, 40));
	return { w: innerWidth, headings: headings.join(' '), headingSkips: skips, h1s: headings.filter((h) => h === 1).length, landmarks, links: links.length, ambiguous, emptyLinks, vague, imgsNoAlt, overflowX, wideBlocks: wide, scrollNotFocusable, asideCol, asideOverlap, approxCharsPerLine: measure, focusOrder };
})();
