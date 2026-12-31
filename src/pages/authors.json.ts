/** Names for the author search boxes. */
import { authorUrl, getAuthors } from '../lib/content';
export const GET = async () =>
  new Response(JSON.stringify((await getAuthors()).map((a) => ({ name: a.data.name, url: authorUrl(a.id) }))), { headers: { 'Content-Type': 'application/json' } });
