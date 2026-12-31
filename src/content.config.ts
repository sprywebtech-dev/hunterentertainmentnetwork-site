import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const md = (dir: string) => glob({ pattern: '**/*.md', base: `./src/content/${dir}` });

/** One file per author; the file name is the web address (/cat-author/<file>/). The text is the biography. */
const authors = defineCollection({
  loader: md('authors'),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      /** Leave out to show the "Author image coming soon" picture. */
      photo: image().optional(),
      photoAlt: z.string().optional(),
      description: z.string().optional(),
    }),
});

/** One file per book (/hunter-book/<file>/). */
const books = defineCollection({
  loader: md('books'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      /** File names from src/content/authors/ */
      authors: z.array(reference('authors')).min(1),
      cover: image(),
      coverAlt: z.string().default(''),
      /** When it was added to the site; newest books are listed first. */
      added: z.coerce.date(),
      /** Shows "Coming Soon" instead of Buy Now. Delete this line (and fill in buyUrl) when the book is released. */
      comingSoon: z.boolean().default(false),
      buyUrl: z.url().optional(),
      /** Shown under "Featured Books" on the homepage. */
      featured: z.boolean().default(false),
      /** Shown on the Hunter Heart Kids page. */
      kids: z.boolean().default(false),
      description: z.string().optional(),
      // Facts for search engines (structured data); none of these show on the page.
      /** Only needed when the Amazon link does not contain the ISBN. */
      isbn: z.string().regex(/^97[89]\d{10}$/, 'Write the 13-digit ISBN without dashes').optional(),
      language: z.enum(['en', 'es', 'sw']).default('en'),
      format: z.enum(['Paperback', 'Hardcover']).optional(),
      series: z.object({ name: z.string(), number: z.number().int().positive() }).optional(),
      /** File name of the original book, on a translated edition. */
      translationOf: reference('books').optional(),
    }),
});

const artists = defineCollection({
  loader: md('artists'),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      photo: image(),
      photoAlt: z.string().default(''),
      added: z.coerce.date(),
      description: z.string().optional(),
      albums: z.array(z.object({ title: z.string(), cover: image(), coverAlt: z.string().default(''), buyUrl: z.url().optional() })),
    }),
});

const blog = defineCollection({
  loader: md('blog'),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      categories: z.array(z.string()),
      tags: z.array(z.string()).default([]),
      image: image(),
      imageAlt: z.string().default(''),
      description: z.string().optional(),
    }),
});

export const collections = { authors, books, artists, blog };
