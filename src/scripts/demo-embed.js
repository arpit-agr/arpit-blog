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

		if (!this.video) return;
		this.addSwitch();

		// A browser without what the demo needs starts on the recording.
		// Saying so is the demo's job, so CodePen shows it too.
		const needs = this.dataset.supports;
		this.show(needs && !CSS.supports(needs) ? 'recording' : 'live');
	}

	// Live demo / Recording, in place of the page's Live demo label. Each
	// demo has its own: why a reader switches (their browser lacks what
	// this demo needs, or they want to compare its two) is about the one
	// demo, and a switch that changed others off-screen would put a demo
	// its browser can't run back on its live version.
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
			// The pressed one is already showing: pressing it again does nothing.
			option.addEventListener('click', () => {
				if (this.dataset.mode !== mode) this.show(mode, true);
			});
			return option;
		});
		group.append(...this.modeButtons);
		this.querySelector('[data-demo-modes]').replaceChildren(group);
	}

	show(mode, play = false) {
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
