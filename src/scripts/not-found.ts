// "It's here, it's not here": plucks the petals of the 404 page's zero, one a
// click (src/pages/404.astro). After the last one, they grow back for another
// go. The answer is a live region, so screen readers get to play too.

const HERE = 'It’s here…';
const NOT_HERE = 'It’s not here…';
// What the last petal says, and then what regrowing them does. The last of each
// is for every go after that.
const VERDICTS = [
	'It’s not here. Flowers never lie.',
	'Still not here.',
	'Not here. It’s always six petals.',
];
const REMATCHES = ['Best of three, then?', 'Best of five?', 'If you insist.'];

function start(zero: HTMLElement, answer: HTMLElement) {
	const svg = zero.querySelector('svg')!;
	const groups = [...svg.querySelectorAll('.zero-petals, .zero-fallen')];
	const count = svg.querySelector('.zero-fallen')!.children.length;
	let plucked = 0;
	let go = 0;

	const label = document.createElement('span');
	label.className = 'visually-hidden';
	const button = document.createElement('button');
	button.type = 'button';
	button.append(svg, label);
	zero.append(button);

	const nth = <T>(list: T[]) => list[Math.min(go, list.length - 1)];

	function update() {
		label.textContent =
			plucked === count ? 'Grow the petals back' : 'Pluck a petal';
		zero.toggleAttribute('data-disturbed', plucked > 0);
		for (const group of groups) {
			for (let i = 0; i < count; i++) {
				group.children[i].toggleAttribute('data-plucked', i < plucked);
			}
		}
	}

	button.addEventListener('click', () => {
		if (plucked === count) {
			plucked = 0;
			answer.textContent = nth(REMATCHES);
			go++;
		} else {
			plucked++;
			answer.textContent =
				plucked === count ? nth(VERDICTS) : plucked % 2 ? HERE : NOT_HERE;
		}
		update();
	});
	update();
}

const zero = document.querySelector<HTMLElement>('.zero');
const answer = document.querySelector<HTMLElement>('.not-found-answer');
if (zero && answer) start(zero, answer);
