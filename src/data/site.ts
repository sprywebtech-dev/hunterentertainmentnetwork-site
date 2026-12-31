export const SITE = {
  name: 'Hunter Entertainment Network',
  url: 'https://hunterentertainmentnetwork.com',
  email: 'contact@hunter-entertainment.com',
  phone: '(253) 906.2160',
  phoneHref: 'tel:+12539062160',
  founded: 2009,
};

export const SOCIALS = [
  { name: 'Facebook', icon: 'facebook', href: 'https://www.facebook.com/hunterentnetwork/', inHeader: true },
  { name: 'Instagram', icon: 'instagram', href: 'https://www.instagram.com/hunter_entertainment_network/', inHeader: true },
  { name: 'LinkedIn', icon: 'linkedin', href: 'https://www.linkedin.com/in/deborah-hunter-7b9843229/', inHeader: false },
  { name: 'YouTube', icon: 'youtube', href: 'https://www.youtube.com/@kingdombooks7', inHeader: true },
] as const;

/** Empty on purpose: lightGallery is used as-is, without a commercial key (decision 2026-12-21). */
export const LIGHTGALLERY_LICENSE_KEY = '';
/** Cloudflare Turnstile site key (public); empty turns it off. Goes together with TURNSTILE_HOSTNAMES in wrangler.jsonc. */
export const TURNSTILE_SITEKEY = '0x4AAAAAAHLTE42NcIbw2IeQ';

/**
 * Christmas decorations in the header (Santa hat, lights, snow). They show only between these dates
 * (visitor's local time; the end date is the first day without them). Change both dates for next season.
 */
export const HOLIDAY = { start: '2026-12-01', end: '2027-01-03' };
