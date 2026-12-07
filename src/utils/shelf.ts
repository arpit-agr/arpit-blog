// "On my shelf" on a person's Sources page: the books in books.json whose
// author is that person. A lookup by full name, case-insensitive; a book
// with several authors ("Steven Levitsky, Daniel Ziblatt") matches each,
// and a note in brackets ("(Tr. Asaduddin)") is ignored.

export interface ShelfBook {
	title: string;
	author: string;
	status: 'read' | 'unread' | 'reading';
}

const normalise = (name: string) =>
	name.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');

export function authorsOf(author: string): string[] {
	return author
		.replace(/\([^)]*\)/g, '')
		.split(/,|&|\band\b/)
		.map(normalise)
		.filter(Boolean);
}

export function booksBy<T extends ShelfBook>(name: string, books: T[]): T[] {
	const wanted = normalise(name);
	return books
		.filter((book) => authorsOf(book.author).includes(wanted))
		.sort((a, b) => a.title.localeCompare(b.title));
}
