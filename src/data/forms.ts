import type { Field } from '../components/ui/Form.astro';

const name: Field = { name: 'name', label: 'Name', placeholder: 'Name', required: true, autocomplete: 'name' };
const email: Field = { name: 'email', label: 'Email', type: 'email', placeholder: 'Email', required: true, autocomplete: 'email' };

export const footerForm: Field[] = [
  { ...name, half: true },
  { ...email, half: true },
  { name: 'message', label: 'Message', type: 'textarea', placeholder: 'Your Message', required: true },
];

/** Keep the size and file types in step with worker/index.js. */
export const manuscriptForm: Field[] = [
  { ...name, half: true },
  { ...email, half: true },
  { name: 'message', label: 'Message', type: 'textarea', placeholder: 'Add a message (optional)' },
  {
    name: 'manuscript',
    label: 'Upload Your Manuscript',
    labelNote: '(20mb max file size. Only pdf, doc, docx, zip). If your manuscript is larger than 20mb, please upload your manuscript to dropbox and add a link in the message field above.',
    type: 'file',
    accept: '.pdf,.doc,.docx,.zip',
    maxMb: 20,
  },
];

export const reviewForm: Field[] = [
  { name: 'message', label: 'Your Review', type: 'textarea', required: true },
  { ...name, placeholder: undefined },
  { ...email, placeholder: undefined },
];

export const commentForm: Field[] = [
  { name: 'message', label: 'Comment', type: 'textarea', required: true },
  { ...name, placeholder: undefined },
  { ...email, placeholder: undefined },
];
