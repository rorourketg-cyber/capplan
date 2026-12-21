/**
 * CapPlan — Email Scheduler Worker
 *
 * NOTE: index.js is GENERATED from this file plus the 8 HTML email templates.
 * Edit this file (or the templates), then run:  python3 build.py
 *
 * Routes (capplan.online/api/email/*):
 *   POST /api/email/welcome      Start a free trial for the signed-in user and send the Day 0 email.
 *                                Requires an Auth0 ID token (Authorization: Bearer ...). The user id and
 *                                email come from the verified token, never from the request body.
 *   GET  /api/subscriptions      The signed-in user's own subscription rows (safe fields only). Browsers can no
 *                                longer read Supabase directly (row level security), so account pages use this.
 *   GET  /api/email/unsubscribe  Shows a confirm page (so mail scanners that pre-fetch links don't unsubscribe anyone).
 *   POST /api/email/unsubscribe  Performs the unsubscribe (also used by the one-click List-Unsubscribe header).
 *
 * Cron (daily 08:00 UTC): sends the Day 7, 12 and 14 emails to trials that started that many days ago.
 *
 * Worker secrets:  RESEND_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY
 * Worker vars:     FROM_EMAIL, REPLY_TO  (optional: AUTH0_DOMAIN, AUTH0_CLIENT_ID)
 */

const DEFAULT_AUTH0_DOMAIN    = 'dev-yb8xjb6sdu2b1d4p.us.auth0.com';
const DEFAULT_AUTH0_CLIENT_ID = 'DgM11QuXfGqRVBLMeBdiw6iRVvZrDBAv';
const SITE = 'https://capplan.online';

const EMAIL_DAYS = [7, 12, 14];
const TRIAL_DAYS = 14;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The sign-up pages pass an edition id; the subscriptions table stores 'business' or 'personal'.
const SUITES = {
  business: 'business', business_us: 'business', business_intl: 'business',
  personal: 'personal',
};

// Edition carried by the sign-up id, where there is one.
const EDITIONS = { business_us: 'us', business_intl: 'intl' };

const TEMPLATES = {
  'Biz_Email_1_Day0_Welcome.html':       BIZ_EMAIL_1,
  'Biz_Email_2_Day7_MidTrial.html':      BIZ_EMAIL_2,
  'Biz_Email_3_Day12_Urgency.html':      BIZ_EMAIL_3,
  'Biz_Email_4_Day14_Expiry.html':       BIZ_EMAIL_4,
  'Personal_Email_1_Day0_Welcome.html':  PER_EMAIL_1,
  'Personal_Email_2_Day7_MidTrial.html': PER_EMAIL_2,
  'Personal_Email_3_Day12_Urgency.html': PER_EMAIL_3,
  'Personal_Email_4_Day14_Expiry.html':  PER_EMAIL_4,
};

const SUBJECTS = {
  0:  "Your CapPlan trial has started — here's what you have access to",
  7:  '7 days in — and a subscriber offer worth knowing about',
  12: '2 days left on your CapPlan trial — and your discount',
  14: 'Your CapPlan trial has ended',
};

function templateFor(suite, day) {
  const prefix = suite === 'personal' ? 'Personal_Email' : 'Biz_Email';
  const names = {
    0:  'Day0_Welcome',
    7:  'Day7_MidTrial',
    12: 'Day12_Urgency',
    14: 'Day14_Expiry',
  };
  const n = { 0: 1, 7: 2, 12: 3, 14: 4 }[day];
  return `${prefix}_${n}_${names[day]}.html`;
}

export default {

  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/email/welcome' && request.method === 'POST') {
      return handleWelcome(request, env);
    }
    if (url.pathname === '/api/subscriptions' && request.method === 'GET') {
      return handleListSubscriptions(request, env);
    }
    if (url.pathname === '/api/email/unsubscribe' &&
        (request.method === 'GET' || request.method === 'POST')) {
      return handleUnsubscribe(request, env, url);
    }
    return json({ error: 'Not found' }, 404);
  },

  async scheduled(event, env) {
    for (const day of EMAIL_DAYS) {
      let rows = [];
      try {
        rows = await findTrialsAtDay(env, day);
      } catch (err) {
        console.error(`Day ${day}: lookup failed:`, err.message);
        continue;
      }
      console.log(`Day ${day}: found ${rows.length} trial(s)`);

      for (const row of rows) {
        try {
          await sendTrialEmail(env, row, day);
          await markEmailSent(env, row.user_id, row.suite, day);
          console.log(`Sent day-${day} email to user ${row.user_id} (${row.suite})`);
        } catch (err) {
          console.error(`Failed day-${day} email for ${row.user_id}:`, err.message);
        }
      }
    }
  },
};

// ── Start trial + Day 0 welcome ───────────────────────────────────────────────

// Returns verified Auth0 ID-token claims for the request, or null.
async function authenticate(request, env) {
  const auth  = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return null;
  try {
    return await verifyIdToken(env, token);
  } catch (err) {
    console.error('Token verification error:', err.message);
    return null;
  }
}

async function handleListSubscriptions(request, env) {
  const claims = await authenticate(request, env);
  if (!claims || !claims.sub) return json({ error: 'Unauthorized' }, 401);

  // Only what the account pages need. Never email, unsubscribe_token or Stripe ids.
  const resp = await supa(env, 'GET',
    `subscriptions?user_id=eq.${encodeURIComponent(claims.sub)}`
    + `&select=suite,state,trial_started_at,trial_ends_at,stripe_price_id,current_period_end`);
  return new Response(await resp.text(), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

async function handleWelcome(request, env) {
  const claims = await authenticate(request, env);
  if (!claims || !claims.sub || !claims.email) {
    return json({ error: 'Unauthorized' }, 401);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const suite = SUITES[body && body.suite];
  if (!suite) return json({ error: 'Unknown suite' }, 400);

  const userId    = claims.sub;
  const firstName = firstNameFrom(claims);
  const idFilter  = `user_id=eq.${encodeURIComponent(userId)}&suite=eq.${suite}`;

  // 1. Create the trial row. If one already exists (repeat call, page reload) leave it alone,
  //    so calling this twice can never restart someone's trial clock.
  const now  = new Date();
  const ends = new Date(now.getTime() + TRIAL_DAYS * 86400000);
  await supa(env, 'POST', 'subscriptions?on_conflict=user_id,suite',
    { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    {
      user_id: userId, suite, state: 'trial_active',
      trial_started_at: now.toISOString(), trial_ends_at: ends.toISOString(),
    });

  // 2. Attach contact details (taken from the verified token)
  const contact = { email: claims.email };
  if (firstName) contact.first_name = firstName;
  // Sign-up pages pass an edition id (business_us / business_intl): remember the edition on the row now,
  // so the welcome email below already links to the right models.
  const edition = EDITIONS[body.suite];
  if (edition) contact.edition = edition;
  await supa(env, 'PATCH', `subscriptions?${idFilter}`, { Prefer: 'return=minimal' }, contact);

  // 3. Read the row back to decide whether the welcome email should go out
  const rows = await (await supa(env, 'GET',
    `subscriptions?${idFilter}&select=state,trial_ends_at,unsubscribe_token,unsubscribed,email_day_0_sent,edition`)).json();
  const row = rows[0];
  if (!row) return json({ error: 'Trial row missing' }, 500);

  if (row.state !== 'trial_active') return json({ started: false, sent: false, reason: 'not_in_trial' });
  if (row.unsubscribed)             return json({ started: true,  sent: false, reason: 'unsubscribed' });
  if (row.email_day_0_sent)         return json({ started: true,  sent: false, reason: 'already_sent' });

  await sendTrialEmail(env, {
    user_id: userId, suite, email: claims.email, first_name: firstName,
    trial_ends_at: row.trial_ends_at, unsubscribe_token: row.unsubscribe_token, edition: row.edition,
  }, 0);
  await markEmailSent(env, userId, suite, 0);

  return json({ started: true, sent: true });
}

// "Auth0 sets name = email for password sign-ups", so only trust a name that isn't an email address.
function firstNameFrom(claims) {
  const candidate = claims.given_name || claims.name || '';
  if (!candidate || candidate.includes('@')) return '';
  return candidate.trim().split(/\s+/)[0];
}

// ── Email dispatch ────────────────────────────────────────────────────────────

async function sendTrialEmail(env, row, day) {
  const trialEndDate = row.trial_ends_at
    ? new Date(row.trial_ends_at).toLocaleDateString('en-US',
        { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Halifax' })
    : '';

  const html = buildEmail(templateFor(row.suite, day), {
    models_url:        modelsUrlFor(row),
    edition_line:      editionLineFor(row),
    trial_end_date:    trialEndDate,
    unsubscribe_token: row.unsubscribe_token || '',
  });

  const unsubUrl = `${SITE}/api/email/unsubscribe?token=${row.unsubscribe_token}`;
  await sendEmail(env, {
    to: row.email,
    subject: SUBJECTS[day],
    html,
    headers: {
      'List-Unsubscribe':      `<${unsubUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}

// Where "Go to your models" should land: the subscriber's own edition when we know it.
function modelsUrlFor(row) {
  if (row.suite === 'personal') return `${SITE}/personal/?signin=1`;
  if (row.edition === 'intl')   return `${SITE}/business/international/?signin=1`;
  if (row.edition === 'us')     return `${SITE}/business/us/?signin=1`;
  return `${SITE}/business/?signin=1`;
}

// One line in the Day 0 Business email that matches the subscriber's edition.
function editionLineFor(row) {
  if (row.edition === 'intl') return 'International edition: straight-line and reducing balance depreciation, adaptable to major currencies and every jurisdiction';
  if (row.edition === 'us')   return 'US edition: MACRS depreciation with bonus depreciation and Section 179 expensing built into every model';
  return 'Your choice of the US edition (MACRS) or the International edition (any currency or jurisdiction)';
}

function buildEmail(templateName, vars) {
  let html = TEMPLATES[templateName];
  if (!html) throw new Error(`Unknown template ${templateName}`);
  for (const [key, value] of Object.entries(vars)) {
    html = html.replaceAll(`{{${key}}}`, escapeHtml(value));
  }
  return html;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function sendEmail(env, { to, subject, html, headers }) {
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type':  'application/json',
    },
    body: JSON.stringify({
      from:     env.FROM_EMAIL || 'CapPlan <noreply@capplan.online>',
      reply_to: env.REPLY_TO   || 'capplan.online@gmail.com',
      to:       [to],
      subject,
      html,
      headers,
    }),
  });
  if (!resp.ok) {
    throw new Error(`Resend error ${resp.status}: ${await resp.text()}`);
  }
  return resp.json();
}

// ── Unsubscribe ───────────────────────────────────────────────────────────────

async function handleUnsubscribe(request, env, url) {
  const token = url.searchParams.get('token') || '';
  if (!UUID_RE.test(token)) {
    return page('This link is not valid', 'The unsubscribe link looks incomplete. Please use the link from the email, or reply to it and we will remove you.', 400);
  }

  if (request.method === 'POST') {
    await supa(env, 'PATCH', `subscriptions?unsubscribe_token=eq.${token}`,
      { Prefer: 'return=minimal' }, { unsubscribed: true });
    return page('You are unsubscribed', 'You will not receive any more trial emails from CapPlan.');
  }

  return page('Unsubscribe from CapPlan trial emails?', 'Confirm below and we will stop sending you trial emails.', 200,
    `<form method="POST"><button type="submit" style="background:#1B3F6E;color:#fff;border:0;padding:12px 24px;border-radius:4px;font:15px Georgia,serif;cursor:pointer">Confirm unsubscribe</button></form>`);
}

function page(title, message, status = 200, extra = '') {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;color:#1a1a2e">
<div style="max-width:480px;margin:64px auto;background:#fff;border:1px solid #e0e0e8;border-radius:4px;padding:36px 40px">
<h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(title)}</h1>
<p style="font-size:15px;line-height:1.7;color:#333344;margin:0 0 20px">${escapeHtml(message)}</p>${extra}</div></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// ── Trial lookup (cron) ───────────────────────────────────────────────────────

async function findTrialsAtDay(env, day) {
  // Trials whose start falls on the calendar day (UTC) exactly `day` days ago
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - day);
  const end = new Date(start.getTime() + 86400000);

  const q = `subscriptions`
    + `?state=eq.trial_active`
    + `&trial_started_at=gte.${start.toISOString()}`
    + `&trial_started_at=lt.${end.toISOString()}`
    + `&email_day_${day}_sent=eq.false`
    + `&unsubscribed=eq.false`
    + `&email=not.is.null`
    + `&select=user_id,suite,email,first_name,trial_ends_at,unsubscribe_token,edition`;

  return (await supa(env, 'GET', q)).json();
}

async function markEmailSent(env, userId, suite, day) {
  await supa(env, 'PATCH',
    `subscriptions?user_id=eq.${encodeURIComponent(userId)}&suite=eq.${encodeURIComponent(suite)}`,
    { Prefer: 'return=minimal' },
    { [`email_day_${day}_sent`]: true });
}

// ── Supabase ──────────────────────────────────────────────────────────────────

async function supa(env, method, path, extraHeaders = {}, body) {
  const resp = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      'apikey':        env.SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      'Content-Type':  'application/json',
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!resp.ok) {
    throw new Error(`Supabase ${method} ${path.split('?')[0]} failed ${resp.status}: ${await resp.text()}`);
  }
  return resp;
}

// ── Auth0 ID-token verification (RS256, checked against Auth0's published keys) ──

let jwksCache = { keys: null, at: 0 };

async function getJwks(domain) {
  if (jwksCache.keys && Date.now() - jwksCache.at < 3600000) return jwksCache.keys;
  const resp = await fetch(`https://${domain}/.well-known/jwks.json`);
  if (!resp.ok) throw new Error(`JWKS fetch failed ${resp.status}`);
  const { keys } = await resp.json();
  jwksCache = { keys, at: Date.now() };
  return keys;
}

function b64urlToBytes(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifyIdToken(env, token) {
  const domain   = env.AUTH0_DOMAIN    || DEFAULT_AUTH0_DOMAIN;
  const clientId = env.AUTH0_CLIENT_ID || DEFAULT_AUTH0_CLIENT_ID;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const dec = new TextDecoder();
  const header = JSON.parse(dec.decode(b64urlToBytes(parts[0])));
  if (header.alg !== 'RS256') return null;

  const jwk = (await getJwks(domain)).find(k => k.kid === header.kid);
  if (!jwk) return null;

  const key = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  if (!valid) return null;

  const claims = JSON.parse(dec.decode(b64urlToBytes(parts[1])));
  const nowSec = Math.floor(Date.now() / 1000);
  if (!claims.exp || claims.exp < nowSec) return null;
  if (claims.iss !== `https://${domain}/`) return null;
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) return null;
  return claims;
}

// ── Utility ───────────────────────────────────────────────────────────────────

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json' },
  });
}
