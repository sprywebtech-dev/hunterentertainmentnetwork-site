# hunterentertainmentnetwork.com

Website of Hunter Entertainment Network (Christian publishing, music and movies), built with Astro and hosted on
Cloudflare Workers. Converted from WordPress (Breakdance) in December 2026.

## Everyday changes

| To do this | Edit |
| --- | --- |
| Add a book | New file in `src/content/books/` (copy one). The file name becomes the address `/hunter-book/<file name>/`. Put the cover in `src/assets/images/books/`. |
| Show a book as "Coming Soon" | `comingSoon: true` in the book's file. When it is released, delete that line and add `buyUrl`. |
| Facts about a book for Google | The ISBN is read from the Amazon link when it contains one; otherwise add `isbn: "978..."`. Optional: `language: es`, `format: Hardcover`, `series: { name: "...", number: 2 }`, `translationOf: <file name>`. |
| Put a book on the homepage / children's page | `featured: true` (the 10 newest are shown) / `kids: true` (children's books are left out of the main Books page). |
| Add an author | New file in `src/content/authors/`; photo in `src/assets/images/authors/` (leave `photo` out for the "coming soon" picture). |
| Add a music artist or album | `src/content/artists/` |
| Write a blog post | `src/content/blog/`; the file name is the address |
| Change Authors of the Month or the Author Spotlight | `src/data/home.ts` |
| Change the book bundles | `src/data/bundles.ts` |
| Change testimonials / partners on the About page | `src/data/testimonials.json` / `src/data/partners.json` |
| Change phone, email, social links | `src/data/site.ts` |
| Move the Christmas decorations to next season | `HOLIDAY` in `src/data/site.ts` |

Every push to `main` publishes the site.

## Commands

- `npm run dev`: local preview (forms are only simulated)
- `npm run build`: build into `dist/`
- `npm run preview:worker`: build and run with the real form handler at http://localhost:8788 (first time: `npm run db:migrate:local`)
- `npm run leads`: the 20 newest form messages

## Forms

Footer Contact Form, Manuscript Form, Book Review Form and Blog Comment Form (`src/data/forms.ts`) go to `worker/index.js`,
which emails them through Brevo and saves them in the D1 database `hunterentertainmentnetwork-leads`. Manuscripts (pdf, doc, docx,
zip, up to 20 MB) are kept in the private R2 bucket `hunterentertainmentnetwork-manuscripts`; the email holds the download link.
Reviews and comments are emailed only; they do not appear on the site.
