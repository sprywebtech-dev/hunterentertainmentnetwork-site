import dod from '../assets/images/bundles/dod-promo.webp';
import dodHard from '../assets/images/bundles/daughters-of-destiny-hc-bundle-facebook-post.webp';
import deborah from '../assets/images/bundles/books-by-deborah-g-hunter.webp';
import sop from '../assets/images/bundles/chris-book-ads4-e1757760941455.webp';
import sopHard from '../assets/images/bundles/sop-hardcover-book-bundle-e1757760896475.webp';
import both from '../assets/images/bundles/sop-dod-book-bundle-qr-code-e1757760923528.webp';

const pay = (id: string) => `https://www.paypal.com/ncp/payment/${id}`;
export const BUNDLES = [
  { title: 'Daughters of Destiny Bundle', image: dod, alt: 'Daughters of Destiny Bundle', buyUrl: pay('3E7CZTBBEFH3L') },
  { title: 'DoD Hard Cover Bundle', image: dodHard, alt: 'Daughters of Destiny Bundle Hard Cover', buyUrl: pay('UA4MTHRN6KGE8') },
  { title: 'Books by Deborah Hunter Bundle Deal', image: deborah, alt: 'Books by Deborah Bundle', buyUrl: pay('NPR4BYUBTW7XU') },
  { title: 'Sons of Purpose Bundle', image: sop, alt: 'Sons of Purpose Bundle of Books', buyUrl: pay('LK4A4UW5CQNFC') },
  { title: 'SoP Hard Cover Bundle', image: sopHard, alt: 'SoP Hardcover Bundle', buyUrl: pay('DE83MNBWWXPGN') },
  { title: 'SoP and DoD Book Bundle', image: both, alt: 'Sons of Purpose and Daughters of Destiny Book Bundle', buyUrl: pay('5Z5PZNSCYKMM6') },
];
