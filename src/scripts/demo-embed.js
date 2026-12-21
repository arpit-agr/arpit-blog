// <demo-embed>, from src/components/Demo.astro: swaps the toolbar's Live
// demo label for a Live demo / Recording switch when the demo has a
// recording, so a page without JavaScript gets the live demo alone. The
// toolbar's links are in the page itself.
// Modelled on CSS Wrapped 2026's demos (chrome.dev/css-wrapped-2026).

import { icons } from './demo-icons.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function button(label, icon, attributes = {}) {
	const element = document.createElement('button');
	element.type = 'button';
	element.dataset.variant = 'outline';
	element.innerHTML = icons[icon];
	element.append(label);
	for (const [name, value] of Object.entries(attributes)) {
		element.setAttribute(name, value);
	}
	return element;
}

class DemoEmbed extends HTMLElement {
	connectedCallback() {
		if (this.stage) return;
		this.label = this.dataset.title ?? 'Demo';
		this.stage = this.querySelector('[data-demo-stage]');
		this.iframe = this.stage.querySelector('iframe');
		this.video = this.stage.querySelector('video');

		if (this.video) this.addSwitch();

		// A browser without what the demo needs starts on the recording.
		// Saying so is the demo's job, so CodePen shows it too.
		const needs = this.dataset.supports;
		if (this.video && needs && !CSS.supports(needs)) this.show('recording');
	}

	// Live demo / Recording, in place of the page's Live demo label: switching
	// one switches every demo in the same post, as a reader who wants one
	// recording likely wants them all. Only the post: a list page's other
	// posts are other demos altogether.
	addSwitch() {
		const group = document.createElement('div');
		group.className = 'demo-modes';
		group.setAttribute('role', 'group');
		group.setAttribute('aria-label', `Show the demo: ${this.label}`);
		const labels = { live: 'Live demo', recording: 'Recording' };
		this.modeButtons = Object.entries(labels).map(([mode, label]) => {
			const option = button(label, mode, {
				'data-mode': mode,
				'aria-pressed': String(mode === 'live'),
			});
			option.addEventListener('click', () => this.showEverywhere(mode));
			return option;
		});
		// Says when the switch changed the post's other demos too, which a
		// screen reader wouldn't otherwise know.
		this.status = document.createElement('p');
		this.status.className = 'visually-hidden';
		this.status.setAttribute('role', 'status');
		group.append(...this.modeButtons, this.status);
		this.querySelector('[data-demo-modes]').replaceChildren(group);
	}

	showEverywhere(mode) {
		const post = this.closest('article') ?? document;
		const others = [...post.querySelectorAll('demo-embed')].filter(
			(demo) => demo !== this && demo.video && demo.dataset.mode !== mode,
		);
		// Demos above this one change height too: keep this one in place.
		// Measuring forces a layout mid-click, so only when one above changes:
		// with none (a post with one demo, say) this one can't move.
		const above = others.some(
			(demo) => demo.compareDocumentPosition(this) & Node.DOCUMENT_POSITION_FOLLOWING,
		);
		const top = above ? this.getBoundingClientRect().top : 0;
		this.show(mode, true);
		for (const demo of others) demo.show(mode);
		if (above) {
			const shift = this.getBoundingClientRect().top - top;
			if (Math.abs(shift) > 0.5)
				window.scrollBy({ top: shift, behavior: 'instant' });
		}
		const count = others.length;
		this.status.textContent = count
			? `The post’s other ${count === 1 ? 'demo shows its' : `${count} demos show their`} ${mode === 'live' ? 'live demo' : 'recording'} too.`
			: '';
	}

	show(mode, play = false) {
		if (!this.video) return;
		const recording = mode === 'recording';
		this.dataset.mode = mode;
		for (const option of this.modeButtons) {
			option.setAttribute('aria-pressed', String(option.dataset.mode === mode));
		}
		this.iframe.hidden = recording;
		this.video.hidden = !recording;
		// Not until it's shown: most readers never switch to the recording.
		if (recording && this.video.dataset.poster && !this.video.poster) {
			this.video.poster = this.video.dataset.poster;
		}
		if (recording && play && !reducedMotion.matches) {
			this.video.play().catch(() => {});
		} else {
			this.video.pause();
		}
	}
}

customElements.define('demo-embed', DemoEmbed);
