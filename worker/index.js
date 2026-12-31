/**
 * worker/index.js
 * ---------------------------------------------------------------------------
 * Cloudflare Worker for hunterentertainmentnetwork.com.
 *
 * Every page, image and file is served straight from the static build (dist/) by Cloudflare. This Worker
 * only runs for the paths listed in `assets.run_worker_first` in wrangler.jsonc:
 *
 *   /forms/submit/   the form handler
 *   /forms/upload/   receives a manuscript and streams it to R2 (pending/...); the form then sends the file's key
 *   /manuscripts/*   downloads a manuscript from the private R2 bucket. The link is only in the email and
 *                    contains a random id, so it cannot be guessed.
 *
 * FORM HANDLER (POST /forms/submit/)
 *   1. Spam checks: honeypot field, minimum fill time, Cloudflare Turnstile (once TURNSTILE_HOSTNAMES is set),
 *      per-IP rate limit.
 *   2. Validates the email address and the form's required fields.
 *   3. Moves an uploaded manuscript (PDF, DOC, DOCX or ZIP, 20 MB) from pending/ to its own folder.
 *   4. Emails the lead through Brevo's API (FORM_RECIPIENTS secret).
 *   5. Saves every lead to the D1 database "hunterentertainmentnetwork-leads" (table `leads`), so a lead is
 *      never lost even if the email fails.
 *   6. Replies with JSON (JavaScript forms) or redirects to /thank-you/ (no-JS fallback).
 *
 * SETTINGS
 *   Secrets (`npx wrangler secret put NAME`, or the dashboard): BREVO_API_KEY, FORM_RECIPIENTS
 *     (comma-separated addresses), TURNSTILE_SECRET (at go-live).
 *   Plain variables (wrangler.jsonc -> vars): FROM_EMAIL, FROM_NAME, SUBJECT, TURNSTILE_HOSTNAMES
 *     (hostnames the forms may be sent from; empty = Turnstile off; set = on, and it fails closed).
 * ---------------------------------------------------------------------------
 */

/** Fields allowed in the email (and the D1 columns), in display order, with friendly labels.
 *  Keep in sync with migrations/0001_create_leads.sql and the INSERT below. */
const FIELD_LABELS = {
  form_name: 'Form',
  name: 'Name',
  email: 'Email',
  message: 'Message',
  page_url: 'Submitted From Page',
};
const LEAD_COLUMNS = Object.keys(FIELD_LABELS);

/** Fields that must not be empty, per form (formName on each <Form>). */
const REQUIRED = {
  'Footer Contact Form': ['name', 'email', 'message'],
  'Manuscript Form': ['name', 'email'],
  'Book Review Form': ['name', 'email', 'message'],
  'Blog Comment Form': ['name', 'email', 'message'],
};

const MAX_FILE_MB = 20; // keep in step with src/data/forms.ts
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
// Without JavaScript the file arrives inside the form and must fit in the Worker's memory (128 MB).
const MAX_INLINE_BYTES = MAX_FILE_BYTES + 1024 * 1024;
const PENDING_KEY = /^pending\/[0-9a-f-]{36}\.(pdf|doc|docx|zip)$/;
const FILE_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  zip: 'application/zip',
};
const BAD_TYPE = 'The file must be a pdf, doc, docx or zip.';
const TOO_BIG = `The file can be up to ${MAX_FILE_MB} MB. For a larger file, add a Dropbox link to your message.`;
const MIN_SECONDS = 3; // reject forms completed faster than this
const RATE_LIMIT = 5; // max leads per IP...
const RATE_WINDOW = 600; // ...within this many seconds (10 minutes)
const THANK_YOU = '/thank-you/';
const TURNSTILE_ACTION = 'contact'; // data-action on every Form.astro widget

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/forms/submit/' || url.pathname === '/forms/submit') {
      return handleForm(request, env);
    }
    if (url.pathname === '/forms/upload/') return handleUpload(request, env, url);
    const match = url.pathname.match(/^\/manuscripts\/([0-9a-f-]{36}\/manuscript\.(pdf|doc|docx|zip))$/);
    if (match && (request.method === 'GET' || request.method === 'HEAD')) {
      const object = await env.MANUSCRIPTS.get(match[1]);
      if (object) {
        return new Response(object.body, {
          headers: {
            'Content-Type': FILE_TYPES[match[2]],
            'Content-Length': String(object.size),
            // Always a download, under the author's own file name: these files come from strangers.
            'Content-Disposition': `attachment; filename="${object.customMetadata?.name || `manuscript.${match[2]}`}"`,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            'X-Robots-Tag': 'noindex, nofollow',
            'Referrer-Policy': 'no-referrer',
          },
        });
      }
    }
    // Anything else under these paths does not exist: the static assets answer with the 404 page.
    return env.ASSETS.fetch(request);
  },
};

// ---------------------------------------------------------------------------

async function handleForm(request, env) {
  const wantsJson = (request.headers.get('Accept') || '').includes('application/json');
  let successUrl = THANK_YOU;
  const respond = (ok, message, status = 200) => {
    if (wantsJson) {
      return new Response(JSON.stringify({ ok, message }), {
        status,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    if (ok) return new Response(null, { status: 303, headers: { Location: successUrl } });
    return new Response(
      '<!doctype html><meta charset="utf-8"><title>Form error</title>' +
        '<p style="font-family:sans-serif;max-width:40rem;margin:4rem auto">' +
        escapeHtml(message) +
        ' <a href="javascript:history.back()">Go back</a>.</p>',
      { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  };

  if (request.method !== 'POST') {
    return new Response('Method not allowed.', { status: 405, headers: { Allow: 'POST' } });
  }

  if (Number(request.headers.get('Content-Length')) > MAX_INLINE_BYTES) {
    return respond(false, TOO_BIG, 413);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return respond(false, 'Invalid form submission.', 400);
  }
  const field = (k) => {
    const v = form.get(k);
    return typeof v === 'string' ? v : '';
  };

  // Where a no-JS visitor goes after success: same-site paths only.
  const redirectTo = field('redirect_to');
  if (/^\/[a-z0-9\-/]*$/i.test(redirectTo) && !redirectTo.startsWith('//')) successUrl = redirectTo;

  // --- Spam checks ----------------------------------------------------------
  // 1. Honeypot: bots fill every field. Pretend success so they don't retry.
  if (field('swt_hp')) return respond(true, 'Thank you!');

  // 2. Minimum time on form.
  const now = Math.floor(Date.now() / 1000);
  const started = parseInt(field('started_at'), 10) || 0;
  if (started > 0 && now - started < MIN_SECONDS) return respond(true, 'Thank you!');

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

  // 3. Cloudflare Turnstile (only once TURNSTILE_HOSTNAMES is set).
  if ((env.TURNSTILE_HOSTNAMES || '').trim() && !(await verifyTurnstile(env, field('cf-turnstile-response'), ip))) {
    return respond(false, 'We could not confirm you are not a robot. Please reload the page and try again.', 403);
  }

  // 4. Rate limit per IP, counted from the leads already saved in D1.
  if (env.DB) {
    try {
      const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM leads WHERE ip = ? AND created_at > ?')
        .bind(ip, now - RATE_WINDOW)
        .first();
      if (row && row.n >= RATE_LIMIT) {
        return respond(false, 'Too many submissions. Please wait a few minutes.', 429);
      }
    } catch (err) {
      console.error('[forms] Rate-limit check failed:', err);
    }
  }

  // --- Collect & validate ---------------------------------------------------
  const data = {};
  for (const key of Object.keys(FIELD_LABELS)) {
    // Checkbox groups send the same name several times.
    const values = form.getAll(key).filter((v) => typeof v === 'string').map((v) => clean(v)).filter(Boolean);
    if (values.length) data[key] = values.join(', ');
  }

  const formName = data.form_name || 'Website Form';
  for (const req of REQUIRED[formName] || ['email']) {
    if (!data[req]) return respond(false, 'Please fill in all required fields.', 422);
  }
  if (!isEmail(data.email || '')) {
    return respond(false, 'Please enter a valid email address.', 422);
  }

  // --- Manuscript -> R2 -----------------------------------------------------
  const inline = form.get('manuscript');
  const pendingKey = PENDING_KEY.test(field('file_key')) ? field('file_key') : '';
  let fileKey = null;
  let fileLink = null;
  let fileFailed = false;
  if (formName === 'Manuscript Form' && (pendingKey || (inline && typeof inline !== 'string' && inline.size > 0))) {
    let ext = pendingKey.split('.').pop();
    let name;
    if (!pendingKey) {
      if (inline.size > MAX_FILE_BYTES) return respond(false, TOO_BIG, 422);
      ext = fileType(new Uint8Array(await inline.slice(0, 8).arrayBuffer()), inline.name);
      if (!ext) return respond(false, BAD_TYPE, 422);
      name = safeFileName(inline.name, ext);
    }
    const key = `${crypto.randomUUID()}/manuscript.${ext}`;
    try {
      const pending = pendingKey ? await env.MANUSCRIPTS.get(pendingKey) : null;
      if (pendingKey && !pending) throw new Error(`${pendingKey} not found`);
      name ||= pending.customMetadata?.name || `manuscript.${ext}`;
      await env.MANUSCRIPTS.put(key, pending ? pending.body : inline, {
        httpMetadata: { contentType: FILE_TYPES[ext] },
        customMetadata: { name },
      });
      fileKey = key;
      fileLink = { name, href: `${new URL(request.url).origin}/manuscripts/${key}` };
    } catch (err) {
      fileFailed = true; // the message still goes through; the email says the file is missing
      console.error('[forms] Could not save manuscript to R2:', err);
    }
  }

  // --- Email through Brevo --------------------------------------------------
  // Standard opening line (all sites): "The below information was submitted through the <form name>, at <page link>."
  // The page is a same-site path only, shown as "Homepage" for "/" and linked to the full address on the domain the
  // form was submitted on (workers.dev while in review, the real domain when live).
  const origin = new URL(request.url).origin;
  const pagePath = /^\/(?!\/)[^\s]*$/.test(data.page_url || '') ? data.page_url : '/';
  const pageLabel = pagePath === '/' ? 'Homepage' : pagePath;
  const pageHref = origin + pagePath;
  const submitted = new Date().toLocaleString('en-US', { timeZone: 'America/Denver', timeZoneName: 'short' });

  const rows = Object.entries(FIELD_LABELS)
    .filter(([key]) => key !== 'page_url' && data[key])
    .map(([key, label]) => ({ label, text: data[key] }));

  const fileNote = fileFailed ? 'The file could not be saved. Please ask the sender to email it.' : '';

  const textBody = [
    `The below information was submitted through the ${formName}, at ${pageLabel} (${pageHref}).`,
    '',
    ...rows.map((r) => `${r.label}:\n${r.text}\n`),
    ...(fileLink ? [`Manuscript (${fileLink.name}):\nDownload: ${fileLink.href}\n`] : []),
    ...(fileNote ? [`Manuscript:\n${fileNote}\n`] : []),
    `Submitted From Page:\n${pageLabel} (${pageHref})\n`,
    `Submitted: ${submitted}`,
    `IP Address: ${ip}`,
  ].join('\n');

  const link = `<a href="${escapeHtml(pageHref)}">${escapeHtml(pageLabel)}</a>`;
  const htmlRow = (label, valueHtml) =>
    `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;"><strong>${escapeHtml(label)}:</strong><br>${valueHtml}</td></tr>`;
  const htmlBody =
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#333;">` +
    `<p>The below information was submitted through the ${escapeHtml(formName)}, at ${link}.</p>` +
    `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse;">` +
    rows.map((r) => htmlRow(r.label, escapeHtml(r.text).replace(/\n/g, '<br>'))).join('') +
    (fileLink ? htmlRow('Manuscript', `<a href="${escapeHtml(fileLink.href)}">Download ${escapeHtml(fileLink.name)}</a>`) : '') +
    (fileNote ? htmlRow('Manuscript', escapeHtml(fileNote)) : '') +
    htmlRow('Submitted From Page', link) +
    `</table>` +
    `<p style="font-size:13px;color:#777;">Submitted: ${escapeHtml(submitted)}<br>IP Address: ${escapeHtml(ip)}</p>` +
    `</div>`;

  const recipients = (env.FORM_RECIPIENTS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(isEmail);
  const replyName = data.name;

  let sent = false;
  if (!recipients.length) {
    console.error('[forms] FORM_RECIPIENTS is not set; lead saved to D1 only.');
  } else if (!env.BREVO_API_KEY) {
    console.error('[forms] BREVO_API_KEY is not set; lead saved to D1 only.');
  } else {
    sent = await sendViaBrevo(env, {
      recipients,
      subject: `${env.SUBJECT || 'New Message - Hunter Entertainment Network'} (${formName})`,
      textBody,
      htmlBody,
      replyTo: data.email,
      replyName,
    });
  }

  // --- Save to D1 -----------------------------------------------------------
  let stored = false;
  if (env.DB) {
    try {
      const values = { ...data, form_name: formName };
      const columns = ['created_at', ...LEAD_COLUMNS, 'manuscript', 'ip', 'email_sent'];
      await env.DB.prepare(`INSERT INTO leads (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
        .bind(
          now,
          ...LEAD_COLUMNS.map((key) => values[key] || null),
          fileKey,
          ip,
          sent ? 1 : 0,
        )
        .run();
      stored = true;
    } catch (err) {
      console.error('[forms] Could not save lead to D1:', err);
    }
  }

  if (!sent && !stored) {
    console.error('[forms] Could not email or store a submission from', ip);
    return respond(false, 'Sorry, your message could not be sent.', 500);
  }
  if (pendingKey && fileKey) {
    // Copied above. Files whose form was never sent stay in pending/ until the bucket rule deletes them after 1 day.
    await env.MANUSCRIPTS.delete(pendingKey).catch((err) => console.error('[forms] Could not delete pending file:', err));
  }
  return respond(true, 'Thank you! Your message has been received.');
}

/**
 * POST /forms/upload/: one file as the raw request body, its name in X-File-Name (URI-encoded).
 * Checks size and real file type, then streams it to R2. Replies { ok, key }.
 */
async function handleUpload(request, env, url) {
  const reply = (status, body) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  if (request.method !== 'POST') return new Response('Method not allowed.', { status: 405, headers: { Allow: 'POST' } });
  if (request.headers.get('Origin') !== url.origin) return reply(403, { ok: false, message: 'Not allowed.' });

  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (env.UPLOAD_LIMIT && !(await env.UPLOAD_LIMIT.limit({ key: ip })).success) {
    return reply(429, { ok: false, message: 'Too many uploads. Please wait a minute.' });
  }
  const size = Number(request.headers.get('Content-Length'));
  if (!size || !request.body) return reply(411, { ok: false, message: 'The file could not be read.' });
  if (size > MAX_FILE_BYTES) return reply(413, { ok: false, message: TOO_BIG });

  // Read just enough to recognise the file type, then stream everything on to R2.
  const reader = request.body.getReader();
  const first = [];
  let have = 0;
  while (have < Math.min(64, size)) {
    const { done, value } = await reader.read();
    if (done) break;
    first.push(value);
    have += value.length;
  }
  const head = new Uint8Array(64);
  let at = 0;
  for (const chunk of first) {
    const part = chunk.subarray(0, 64 - at);
    head.set(part, at);
    at += part.length;
  }
  let rawName = '';
  try {
    rawName = decodeURIComponent(request.headers.get('X-File-Name') || '');
  } catch {
    // keep the default name
  }
  const ext = fileType(head, rawName);
  if (!ext) {
    await reader.cancel();
    return reply(422, { ok: false, message: BAD_TYPE });
  }
  const key = `pending/${crypto.randomUUID()}.${ext}`;
  const { readable, writable } = new FixedLengthStream(size);
  const pump = async () => {
    const writer = writable.getWriter();
    try {
      for (const chunk of first) await writer.write(chunk);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        await writer.write(value);
      }
      await writer.close();
    } catch (err) {
      await writer.abort(err).catch(() => {});
      throw err;
    }
  };
  try {
    await Promise.all([
      env.MANUSCRIPTS.put(key, readable, {
        httpMetadata: { contentType: FILE_TYPES[ext] },
        customMetadata: { name: safeFileName(rawName, ext) },
      }),
      pump(),
    ]);
  } catch (err) {
    console.error('[forms] Upload failed:', err);
    return reply(500, { ok: false, message: 'The file could not be uploaded.' });
  }
  return reply(200, { ok: true, key });
}

/** Send the lead email (HTML + plain-text copy) with Brevo's transactional API. */
async function sendViaBrevo(env, { recipients, subject, textBody, htmlBody, replyTo, replyName }) {
  const replyToObj = { email: replyTo };
  if (replyName) replyToObj.name = replyName;
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': env.BREVO_API_KEY,
      },
      body: JSON.stringify({
        sender: {
          name: env.FROM_NAME || 'Hunter Entertainment Network Website',
          email: env.FROM_EMAIL || 'noreply@hunterentertainmentnetwork.com',
        },
        to: recipients.map((email) => ({ email })),
        replyTo: replyToObj,
        subject,
        htmlContent: htmlBody,
        textContent: textBody,
      }),
    });
    if (res.ok) return true;
    console.error('[forms] Brevo send failed:', res.status, await res.text());
  } catch (err) {
    console.error('[forms] Brevo request error:', err);
  }
  return false;
}

/** Remove control characters (keep newlines/tabs), trim, cap length. */
function clean(value, max = 5000) {
  return value.replace(/[^\P{Cc}\n\t]/gu, '').trim().slice(0, max);
}

/** The sender's file name, limited to safe characters, with the extension that matches the real file type. */
function safeFileName(name, ext) {
  const dot = name.lastIndexOf('.');
  const base = (dot > 0 ? name.slice(0, dot) : name).replace(/[^A-Za-z0-9 _()-]+/g, '-').replace(/^[-\s]+|[-\s]+$/g, '').slice(0, 80);
  return `${base || 'manuscript'}.${ext}`;
}

/** File extension from the first bytes of the file, or '' if it is not an accepted type.
 *  A .docx is a zip inside, so the name decides between those two. */
function fileType(b, name = '') {
  if (String.fromCharCode(...b.slice(0, 5)) === '%PDF-') return 'pdf';
  if ([0xd0, 0xcf, 0x11, 0xe0].every((v, i) => b[i] === v) && /\.doc$/i.test(name)) return 'doc';
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4) return /\.docx$/i.test(name) ? 'docx' : /\.zip$/i.test(name) ? 'zip' : '';
  return '';
}

function isEmail(s) {
  return /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/.test(s) && s.length <= 254;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/**
 * Check a Turnstile token with Cloudflare's siteverify API. True only when the token is valid, came from a
 * Form.astro widget (action) and from one of TURNSTILE_HOSTNAMES. Any error counts as a failure.
 */
async function verifyTurnstile(env, token, ip) {
  const hostnames = new Set(
    (env.TURNSTILE_HOSTNAMES || '')
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean),
  );
  if (!env.TURNSTILE_SECRET) {
    console.error('[forms] TURNSTILE_HOSTNAMES is set but TURNSTILE_SECRET is missing or empty; rejecting submission.');
    return false;
  }
  if (!token || token.length > 2048) return false;

  let result;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
    });
    if (!res.ok) throw new Error(`siteverify HTTP ${res.status}`);
    result = await res.json();
  } catch (err) {
    console.error('[forms] Turnstile siteverify failed:', err);
    return false;
  }
  // Cloudflare's always-pass test keys (local testing only) return no action and hostname "example.com".
  const actionOk = result.action === TURNSTILE_ACTION || result.metadata?.result_with_testing_key === true;
  if (result.success === true && actionOk && hostnames.has(result.hostname)) return true;
  console.warn(
    '[forms] Turnstile rejected:',
    JSON.stringify({ success: result.success, errors: result['error-codes'], action: result.action, hostname: result.hostname }),
  );
  return false;
}
