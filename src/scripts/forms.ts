/**
 * Form submission (import once from the layout: `<script>import '../scripts/forms.ts';</script>`).
 * Pairs with src/components/ui/Form.astro and worker/index.js.
 */
/* ---------------- Forms ----------------
 * Every form posts to /forms/submit/, the Cloudflare Worker in worker/index.js, which emails the lead
 * through Brevo and saves it to D1. Here the form is sent in the background and the result is shown
 * inline (or the visitor is sent to the form's data-redirect page). `started_at` lets the Worker
 * reject bots that submit instantly.
 * In `astro dev` there is no Worker, so submissions are simulated. Use `npm run preview:worker`
 * to test the real handler locally.
 *
 * Cloudflare Turnstile (only for forms with a [data-turnstile] slot, i.e. TURNSTILE_SITEKEY is set):
 * the script is NOT loaded with the page (forms are often in the footer of every page). It loads the
 * first time a visitor focuses or touches a form, then renders one invisible widget per form. The token
 * goes with the form as `cf-turnstile-response`; worker/index.js verifies it. Tokens are single-use, so
 * each form's widget is reset after every send. */

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  getResponse: (id: string) => string | undefined;
};
const tsWindow = window as Window & { turnstile?: TurnstileApi };
const widgets = new Map<HTMLFormElement, { id?: string; waiters: ((token: string) => void)[] }>();
let turnstileScript: Promise<void> | undefined;
const usesTurnstile = (form: HTMLFormElement) => !!form.querySelector('[data-turnstile]');
const turnstileForms = () =>
  [...document.querySelectorAll<HTMLFormElement>('form[data-form-name]')].filter(usesTurnstile);

function loadTurnstile(): Promise<void> {
  turnstileScript ??= new Promise<void>((resolve, reject) => {
    if (tsWindow.turnstile) return resolve();
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      turnstileScript = undefined; // allow a retry
      reject(new Error('Could not load the spam check.'));
    };
    document.head.appendChild(s);
  }).then(() => turnstileForms().forEach(renderWidget));
  return turnstileScript;
}

function renderWidget(form: HTMLFormElement) {
  const slot = form.querySelector<HTMLElement>('[data-turnstile]');
  const entry = widgets.get(form) ?? { waiters: [] };
  widgets.set(form, entry);
  if (!slot || entry.id !== undefined || !tsWindow.turnstile) return;
  entry.id = tsWindow.turnstile.render(slot, {
    sitekey: slot.dataset.sitekey,
    action: slot.dataset.action,
    appearance: 'interaction-only',
    size: 'flexible',
    callback: (token: string) => entry.waiters.splice(0).forEach((resolve) => resolve(token)),
  });
}

/** Resolve with a fresh Turnstile token for this form (waits for the check to finish). */
async function getToken(form: HTMLFormElement): Promise<string> {
  await loadTurnstile();
  const entry = widgets.get(form);
  if (!entry || entry.id === undefined) throw new Error('Could not load the spam check.');
  const now = tsWindow.turnstile?.getResponse(entry.id);
  if (now) return now;
  return new Promise<string>((resolve, reject) => {
    const done = (token: string) => {
      clearTimeout(timer);
      resolve(token);
    };
    const timer = setTimeout(() => {
      entry.waiters = entry.waiters.filter((w) => w !== done);
      reject(new Error('The spam check did not finish.'));
    }, 60_000);
    entry.waiters.push(done);
  });
}

function resetWidget(form: HTMLFormElement) {
  const id = widgets.get(form)?.id;
  if (id !== undefined) tsWindow.turnstile?.reset(id);
}
function showMessage(form: HTMLFormElement, text: string, type: 'success' | 'error') {
  form.querySelector('.form__message')?.remove();
  const node = document.createElement('div');
  node.className = `form__message form__message--${type}`;
  node.setAttribute('role', type === 'error' ? 'alert' : 'status');
  node.textContent = text;
  form.append(node);
}

function stampStart(form: HTMLFormElement) {
  const startedAt = form.querySelector<HTMLInputElement>('[data-started-at]');
  if (startedAt) startedAt.value = String(Math.floor(Date.now() / 1000));
}

const FILE_TYPES = /\.(pdf|docx?|zip)$/i; // keep in step with FILE_TYPES in worker/index.js
/** Keys of files already uploaded, so trying again after an error doesn't send them twice. */
const uploaded = new WeakMap<File, string>();

/** Send one file to /forms/upload/ (streamed to private storage); the form then only carries its key. */
async function uploadFile(file: File): Promise<string> {
  const known = uploaded.get(file);
  if (known) return known;
  let res: Response;
  try {
    res = await fetch('/forms/upload/', { method: 'POST', body: file, headers: { 'X-File-Name': encodeURIComponent(file.name) } });
  } catch {
    throw new Error('The file could not be uploaded.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.key) throw new Error(data.message || 'The file could not be uploaded.');
  uploaded.set(file, data.key);
  return data.key;
}

function initFileField(input: HTMLInputElement) {
  const label = input.parentElement?.querySelector('[data-file-name]');
  const update = () => {
    const file = input.files?.[0];
    if (label) label.textContent = file?.name ?? 'No file chosen';
    const tooBig = file && file.size > Number(input.dataset.maxMb) * 1024 * 1024;
    input.setCustomValidity(
      !file ? '' : !FILE_TYPES.test(file.name) ? 'Please choose a pdf, doc, docx or zip file.' : tooBig ? `The file can be up to ${input.dataset.maxMb} MB. For a larger file, add a Dropbox link to your message.` : '',
    );
    if (file) input.reportValidity();
  };
  input.addEventListener('change', update);
  input.form?.addEventListener('reset', () => setTimeout(update));
}

async function submit(form: HTMLFormElement) {
  if (import.meta.env.DEV) {
    console.warn('[forms] Dev server: no Worker here, simulating success.', Object.fromEntries(new FormData(form)));
    return;
  }
  const body = new FormData(form);
  for (const input of form.querySelectorAll<HTMLInputElement>('input[type="file"]')) {
    body.delete(input.name);
    const file = input.files?.[0];
    if (file) body.set('file_key', await uploadFile(file));
  }
  if (usesTurnstile(form)) body.set('cf-turnstile-response', await getToken(form));
  let res: Response;
  try {
    res = await fetch(form.action, { method: 'POST', body, headers: { Accept: 'application/json' } });
  } catch {
    throw new Error('Network error.');
  } finally {
    resetWidget(form); // a token can only be used once
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.message || 'Something went wrong.');
}

function initForms() {
  document.querySelectorAll<HTMLFormElement>('form[data-form-name]').forEach((form) => {
    form.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach(initFileField);
    stampStart(form);
    const pageUrl = form.querySelector<HTMLInputElement>('[data-page-url]');
    if (pageUrl) pageUrl.value = location.pathname;
    if (usesTurnstile(form) && !import.meta.env.DEV) {
      const start = () => loadTurnstile().catch(() => {});
      form.addEventListener('focusin', start, { once: true });
      form.addEventListener('pointerdown', start, { once: true });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      form.querySelector('.form__message')?.remove();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      button?.setAttribute('disabled', '');
      form.setAttribute('aria-busy', 'true');
      try {
        await submit(form);
        (window as any).zaraz?.track('generate_lead', { form_name: form.dataset.formName }); // GA4 via Cloudflare Zaraz
        if (form.dataset.redirect) {
          window.location.href = form.dataset.redirect;
          return;
        }
        form.reset();
        stampStart(form);
        showMessage(form, form.dataset.success || 'Your message has been received!', 'success');
      } catch (err) {
        showMessage(form, `${(err as Error).message} Please try again, email contact@hunter-entertainment.com or call (253) 906.2160.`, 'error');
      } finally {
        button?.removeAttribute('disabled');
        form.removeAttribute('aria-busy');
      }
    });
  });
}

initForms();
