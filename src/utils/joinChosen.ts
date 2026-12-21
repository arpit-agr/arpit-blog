// A group of toggle buttons, with the pressed ones first and the word
// that says how they combine between them: "css and layout" (search's
// topics narrow), "Fiction or Essays" (the library's tags widen). Two
// groups that look alike then read differently once used.
//
// The word is for sight only: each button says it's pressed, and the
// status line ("tagged css and layout") says the same in words.
export function joinChosen(
	chosen: Element[],
	rest: Element[],
	word: 'and' | 'or',
): Node[] {
	const nodes: Node[] = [];
	chosen.forEach((button, i) => {
		if (i > 0) {
			const join = document.createElement('span');
			join.className = 'join-word';
			join.setAttribute('aria-hidden', 'true');
			join.textContent = word;
			nodes.push(join);
		}
		nodes.push(button);
	});
	return [...nodes, ...rest];
}
