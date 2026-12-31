# hunterentertainmentnetwork.com: site notes

Shared rules: `../../CLAUDE.md` and `../CLAUDE.md`. How to edit content: `README.md`.

- Worker `hunterentertainmentnetwork`, repo `sprywebtech-dev/hunterentertainmentnetwork-site`, D1 `hunterentertainmentnetwork-leads`,
  private R2 bucket `hunterentertainmentnetwork-manuscripts` (binding `MANUSCRIPTS`). The bucket needs a lifecycle rule that deletes `pending/` after 1 day
  (files uploaded but never sent).
- GA4 `G-04EDNJQGDF` goes into Zaraz at go-live. Search Console tag is in `Analytics.astro`; the domain is also verified by DNS.
- Turnstile: on since 2026-12-31 (`TURNSTILE_SITEKEY` in `src/data/site.ts`, `TURNSTILE_HOSTNAMES` in `wrangler.jsonc`); forms work only on the real domain, not on workers.dev.
- Search is client-side: `/search/?s=` reads `/search-index.json`; author boxes read `/authors.json`. The search page builds the same markup as
  `BookCard.astro` (styles in `src/styles/book-card.css`): change both together.
- `/books-from-hunter-entertainment/` leaves out `kids: true` books, 40 per page, as the original did.
- "Coming Soon" is a manual switch (`comingSoon: true`). Never add release dates: Doug updates a book as released when the client sends the details.
- Typos in the client's text were kept on purpose ("Sefl-Care", "Chirs", "Website:.").
- `exports/` is git-ignored and holds a database dump with personal data and credentials: never open, copy or commit it.
- Dev server: `astro dev --background` (`astro dev stop`, `status`, `logs`).
