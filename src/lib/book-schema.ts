import { SITE } from '../data/site';
import { authorUrl, bookUrl, describe, isComingSoon, type AuthorEntry, type Book } from './content';

const bookId = (book: { id: string }) => `${SITE.url}${bookUrl(book)}#book`;

/** Amazon uses a printed book's ISBN-10 as its product number. Returns it as an ISBN-13, or nothing if it is not a valid ISBN. */
export const isbnFromAmazon = (url = '') => {
  const isbn10 = url.match(/amazon\.com\/.*?dp\/(\d{9}[\dX])(?![\dA-Z])/)?.[1];
  if (!isbn10) return;
  const sum10 = [...isbn10].reduce((sum, c, i) => sum + (10 - i) * (c === 'X' ? 10 : +c), 0);
  if (sum10 % 11) return;
  const first12 = `978${isbn10.slice(0, 9)}`;
  const sum13 = [...first12].reduce((sum, c, i) => sum + +c * (i % 2 ? 3 : 1), 0);
  return first12 + ((10 - (sum13 % 10)) % 10);
};

/** schema.org Book. Only facts we have: no prices, ratings or publication dates. `text` is the plain-text description. */
export const bookSchema = (book: Book, authors: AuthorEntry[], image: string, text: string) => {
  const { data } = book;
  // An unreleased book has no Buy Now button, so its shop link and ISBN stay out too.
  const shop = isComingSoon(book) ? undefined : data.buyUrl;
  const isbn = data.isbn ?? isbnFromAmazon(shop);
  return {
    '@type': 'Book',
    '@id': bookId(book),
    name: data.title,
    url: SITE.url + bookUrl(book),
    image,
    author: authors.map((a) => ({ '@type': 'Person', '@id': `${SITE.url}${authorUrl(a.id)}#person`, name: a.data.name, url: SITE.url + authorUrl(a.id) })),
    publisher: { '@id': `${SITE.url}/#organization` },
    inLanguage: data.language,
    ...(text && { description: describe(text, 500) }),
    ...(isbn && { isbn }),
    ...(data.format && { bookFormat: `https://schema.org/${data.format}` }),
    ...(data.kids && { genre: "Children's books" }),
    ...(data.series && { isPartOf: { '@type': 'BookSeries', name: data.series.name }, position: data.series.number }),
    ...(data.translationOf && { translationOfWork: { '@id': bookId(data.translationOf) } }),
    // Only a page about this book, not a shop's homepage.
    ...(shop && new URL(shop).pathname.length > 1 && { sameAs: shop }),
  };
};
