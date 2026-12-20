// <demo-embed>, from src/components/Demo.astro: adds the Live / Recording
// switch (when the demo has a recording) and the Pop out button, both made
// here, so a page without JavaScript gets neither.
// Modelled on CSS Wrapped 2026's demos (chrome.dev/css-wrapped-2026).

import { icons } from './demo-icons.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// moveBefore keeps the iframe running as it moves into the dialog and
// back; without it, the move reloads the demo, which is fine.
function move(parent, node, before = null) {
	if (parent.moveBefore) parent.moveBefore(node, before);
	else parent.insertBefore(node, before);
}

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
		this.addPopOut();

		// A browser without what the demo needs starts on the recording.
		// Saying so is the demo's job, so CodePen shows it too.
		const needs = this.dataset.supports;
		if (this.video && needs && !CSS.supports(needs)) this.show('recording');
	}

	// Live / Recording: switching one switches every demo in the same post,
	// as a reader who wants one recording likely wants them all. Only the
	// post: a list page's other posts are other demos altogether.
	addSwitch() {
		const group = document.createElement('div');
		group.className = 'demo-modes';
		group.setAttribute('role', 'group');
		group.setAttribute('aria-label', `Show the demo: ${this.label}`);
		this.modeButtons = ['Live', 'Recording'].map((label) => {
			const mode = label.toLowerCase();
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
		this.querySelector('[data-demo-modes]').append(group);
	}

	showEverywhere(mode) {
		const post = this.closest('article') ?? document;
		const others = [...post.querySelectorAll('demo-embed')].filter(
			(demo) => demo !== this && demo.video && demo.dataset.mode !== mode,
		);
		// Demos above this one change height too: keep this one in place.
		const top = this.getBoundingClientRect().top;
		this.show(mode, true);
		for (const demo of others) demo.show(mode);
		const shift = this.getBoundingClientRect().top - top;
		if (Math.abs(shift) > 0.5)
			window.scrollBy({ top: shift, behavior: 'instant' });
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

	addPopOut() {
		const popOut = button('Pop out', 'popOut', { 'aria-haspopup': 'dialog' });
		popOut.addEventListener('click', () => this.popOut());
		this.querySelector('[data-demo-actions]').append(popOut);
		this.popOutButton = popOut;
	}

	// The iframe (and the recording) move into a dialog that fills the
	// window, and back when it closes. The stage they leave keeps its
	// height meanwhile, so the page behind the dialog doesn't move.
	popOut() {
		this.dialog ??= this.makeDialog();
		if (!this.stage.style.blockSize) {
			this.stage.style.blockSize = `${this.stage.offsetHeight}px`;
		}
		this.dialog.showModal();
		const holder = this.dialog.querySelector('[data-demo-dialog-stage]');
		for (const media of this.media) move(holder, media);
	}

	get media() {
		return [this.iframe, this.video].filter(Boolean);
	}

	// They go straight back when the dialog closes, which it does without
	// fading (demo.css): a fade would show the dialog or the page empty.
	popBackIn() {
		for (const media of this.media) move(this.stage, media);
		this.stage.style.blockSize = '';
		this.popOutButton.focus({ preventScroll: true });
	}

	makeDialog() {
		const dialog = document.createElement('dialog');
		dialog.className = 'demo-dialog';
		dialog.setAttribute('closedby', 'any');
		dialog.setAttribute('aria-label', this.label);

		const bar = document.createElement('div');
		bar.className = 'demo-toolbar repel';
		const heading = document.createElement('p');
		heading.textContent = this.label;
		const close = button('Pop back in', 'popIn');
		close.addEventListener('click', () => dialog.close());
		bar.append(heading, close);

		const holder = document.createElement('div');
		holder.className = 'demo-stage';
		holder.dataset.demoDialogStage = '';

		dialog.append(bar, holder);
		dialog.addEventListener('close', () => this.popBackIn());
		// In <body>, not in the post, so the post's styles don't reach it.
		document.body.append(dialog);
		return dialog;
	}
}

customElements.define('demo-embed', DemoEmbed);
