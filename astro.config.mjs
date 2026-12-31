// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

// Old WordPress addresses are redirected by public/_redirects (301s on Cloudflare).
const NOINDEX = ['/thank-you/', '/search/', '/404', '/tag/', '/book-category/'];

export default defineConfig({
  site: 'https://hunterentertainmentnetwork.com',
  // 'ignore' so `astro dev` serves /blog as well as /blog/ (Cloudflare redirects to the slash URL in production).
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  vite: { build: { cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4'] } },
  integrations: [mdx(), sitemap({ filter: (page) => !NOINDEX.some((p) => page.includes(p)) })],
});
