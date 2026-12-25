const WORDS = [
	'no',
	'a',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
];

/** How many books, to go in a sentence: "a book", "three books", "12 books". */
export const bookCount = (count: number) =>
	`${WORDS[count] ?? count} ${count === 1 ? 'book' : 'books'}`;
