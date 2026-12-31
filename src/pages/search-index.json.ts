/** Everything the search page needs, one short record per book. */
import { getImage } from 'astro:assets';
import { bookAuthors, bookUrl, getBooks, isComingSoon, plainText } from '../lib/content';
export async function GET() {
  const books = await Promise.all((await getBooks()).map(async (b) => {
    const img = await getImage({ src: b.data.cover, width: Math.min(420, b.data.cover.width) });
    return {
      t: b.data.title, u: bookUrl(b), i: img.src, w: img.attributes.width, h: img.attributes.height,
      a: (await bookAuthors(b)).map((a) => a.data.name).join(', '), x: plainText(b.body),
      ...(b.data.buyUrl && { b: b.data.buyUrl }), ...(isComingSoon(b) && { s: 1 }),
    };
  }));
  return new Response(JSON.stringify(books), { headers: { 'Content-Type': 'application/json' } });
}
