import { getBooks } from './content';

export const PER_PAGE = 40;
/** The books page leaves out the children's books; they have their own page (Hunter Heart Kids). */
export const listedBooks = async () => (await getBooks()).filter((b) => !b.data.kids);
/** Pages 2 and up of a list. */
export const morePages = <T>(items: T[], size: number) =>
  Array.from({ length: Math.max(0, Math.ceil(items.length / size) - 1) }, (_, i) => ({ page: i + 2, items: items.slice((i + 1) * size, (i + 2) * size) }));
