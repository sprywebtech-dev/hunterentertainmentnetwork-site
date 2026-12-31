import { getBooks, type Book } from './content';
export const BOOKS_PER_PAGE = 10;
const LISTS: [slug: string, name: string, test: (b: Book) => boolean][] = [
  ['adult-books', 'Adult Books', (b) => !b.data.kids],
  ['hunter-heart-kids', 'Hunter Heart Kids', (b) => b.data.kids],
  ['featured-release', 'Featured Release', (b) => b.data.featured],
];
export const bookCategories = async () => {
  const books = await getBooks();
  return LISTS.map(([slug, name, test]) => ({ slug, name, books: books.filter(test) }));
};
