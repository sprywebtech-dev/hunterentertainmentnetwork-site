import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import fallbackPhoto from '../assets/images/site/author-image-coming-soon-fallback.webp';

export type Book = CollectionEntry<'books'>;
export type AuthorEntry = CollectionEntry<'authors'>;
export type Post = CollectionEntry<'blog'>;

const newest = (a: { data: { added: Date } }, b: { data: { added: Date } }) => +b.data.added - +a.data.added;
export const getBooks = async () => (await getCollection('books')).sort(newest);
export const getArtists = async () => (await getCollection('artists')).sort(newest);
export const getPosts = async () => (await getCollection('blog')).sort((a, b) => +b.data.date - +a.data.date);
/** A to Z by first name, as on the original site. */
export const getAuthors = async () =>
  (await getCollection('authors')).sort((a, b) => (a.data.name.toLowerCase() < b.data.name.toLowerCase() ? -1 : 1));

export const bookUrl = (book: { id: string }) => `/hunter-book/${book.id}/`;
export const authorUrl = (id: string) => `/cat-author/${id}/`;
export const postUrl = (post: { id: string }) => `/${post.id}/`;

export const authorPhoto = (a: AuthorEntry) =>
  a.data.photo ? { src: a.data.photo, alt: a.data.photoAlt || a.data.name } : { src: fallbackPhoto, alt: 'Author Image Coming Soon' };

export const bookAuthors = async (book: Book) => (await Promise.all(book.data.authors.map((a) => getEntry(a)))).filter((a) => !!a);

/** Set by hand with `comingSoon: true` in the book's file; there are no release dates. */
export const isComingSoon = ({ data }: Book) => data.comingSoon;

/** Markdown as plain text. */
export const plainText = (md = '') =>
  md
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:#+|>|-)\s+/gm, '')
    .replace(/[*\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
/** The first 30 words, for lists of posts. */
export const excerpt = (md?: string, words = 30) => {
  const all = plainText(md).split(' ');
  return all.slice(0, words).join(' ') + (all.length > words ? '…' : '');
};
/** Search engine description: a whole-word cut of the text. */
export const describe = (text: string, max = 155) => (text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`);

export const CATEGORIES: Record<string, string> = {
  'christian-publishing': 'Christian Publishing',
  publishing: 'Publishing',
  writing: 'Writing',
  music: 'Music',
  church: 'Church',
  'book-rankings-best-selling-status': 'Book Rankings & Best Selling Status',
};

export const breadcrumbs = (site: string, items: [name: string, path: string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['Home', '/'], ...items].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: site + path })),
});
