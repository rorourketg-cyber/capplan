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
 *   GET  /api/email/test-send    A small form for sending any trial email now (Day 0, 7, 12 or 14) to a test address.
 *   POST /api/email/test-send    Does the send. Needs the X-Admin-Key header, and the address must be one of the
 *                                test addresses (see TEST_EMAIL_BASE). Never marks an email as sent, so it can be
 *                                repeated, and it never touches the daily cron's records.
 *
 * Cron (daily 08:00 UTC): sends the Day 7, 12 and 14 emails to trials that started that many days ago.
 *
 * Worker secrets:  RESEND_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY
 *                  ADMIN_KEY, TEST_EMAIL_BASE  (test sending stays switched off until both are set;
 *                  TEST_EMAIL_BASE is the tester's own address, sent through wrangler secret put so it is never in code.
 *                  Plus-tagged variants of it, like name+pers1@..., count as test addresses.)
 * Worker vars:     FROM_EMAIL, REPLY_TO  (optional: AUTH0_DOMAIN, AUTH0_CLIENT_ID)
 */

const DEFAULT_AUTH0_DOMAIN    = 'dev-yb8xjb6sdu2b1d4p.us.auth0.com';
const DEFAULT_AUTH0_CLIENT_ID = 'DgM11QuXfGqRVBLMeBdiw6iRVvZrDBAv';
const SITE = 'https://capplan.online';

const EMAIL_DAYS = [7, 12, 14];
const HOURLY_CRON = '15 * * * *'; // must match wrangler.toml
// The column that records each email as sent, so it can never go out twice.
const SENT_FLAG = {
  0: 'email_day_0_sent', 7: 'email_day_7_sent', 12: 'email_day_12_sent', 14: 'email_day_14_sent',
  30: 'email_winback_sent', 31: 'email_paid_ended_sent', 32: 'email_paid_winback_sent',
  40: 'email_paid_received_sent', 41: 'email_payment_failed_sent',
  42: 'email_cancelled_sent',
};
const LAPSE_EMAILS = [30, 31, 32];
const TRIAL_DAYS = 14;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The sign-up pages pass a suite id. A Business plan belongs to ONE edition, so the subscriptions table stores
// 'business_us', 'business_intl' or 'personal' (a customer with both Business editions has two rows).
const SUITES = {
  business_us: 'business_us', business_intl: 'business_intl',
  personal: 'personal',
};

// Edition of a Business suite.
const EDITIONS = { business_us: 'us', business_intl: 'intl' };
const BUSINESS_SUITES = ['business_us', 'business_intl'];

const TEMPLATES = {
  'Biz_Email_1_Day0_Welcome.html':       BIZ_EMAIL_1,
  'Biz_Email_2_Day7_MidTrial.html':      BIZ_EMAIL_2,
  'Biz_Email_3_Day12_Urgency.html':      BIZ_EMAIL_3,
  'Biz_Email_4_Day14_Expiry.html':       BIZ_EMAIL_4,
  'Biz_Email_5_TrialWinback.html':       BIZ_EMAIL_5,
  'Biz_Email_6_PaidEnded.html':          BIZ_EMAIL_6,
  'Biz_Email_7_PaidWinback.html':        BIZ_EMAIL_7,
  'Biz_Email_8_PaymentReceived.html':    BIZ_EMAIL_8,
  'Biz_Email_9_PaymentFailed.html':      BIZ_EMAIL_9,
  'Biz_Email_10_CancellationConfirmed.html': BIZ_EMAIL_10,
  'Personal_Email_1_Day0_Welcome.html':  PER_EMAIL_1,
  'Personal_Email_2_Day7_MidTrial.html': PER_EMAIL_2,
  'Personal_Email_3_Day12_Urgency.html': PER_EMAIL_3,
  'Personal_Email_4_Day14_Expiry.html':  PER_EMAIL_4,
  'Personal_Email_5_TrialWinback.html':  PER_EMAIL_5,
  'Personal_Email_6_PaidEnded.html':     PER_EMAIL_6,
  'Personal_Email_7_PaidWinback.html':   PER_EMAIL_7,
  'Personal_Email_8_PaymentReceived.html': PER_EMAIL_8,
  'Personal_Email_9_PaymentFailed.html': PER_EMAIL_9,
  'Personal_Email_10_CancellationConfirmed.html': PER_EMAIL_10,
};

const SUBJECTS = {
  0:  "Your CapPlan trial has started — here's what you have access to",
  7:  '7 days in — and a subscriber offer worth knowing about',
  12: '2 days left on your CapPlan trial — and your discount',
  14: 'Your CapPlan trial has ended',
  30: 'CapPlan is here when you are ready',
  31: 'Your CapPlan subscription has ended',
  32: 'CapPlan is here when you need it',
  40: 'Thank you. Your CapPlan subscription is active',
  41: 'Your CapPlan payment did not go through',
  42: 'Your CapPlan subscription is set to end',
};

function templateFor(suite, day) {
  const prefix = suite === 'personal' ? 'Personal_Email' : 'Biz_Email';
  const names = {
    0:  'Day0_Welcome',
    7:  'Day7_MidTrial',
    12: 'Day12_Urgency',
    14: 'Day14_Expiry',
    30: 'TrialWinback',
    31: 'PaidEnded',
    32: 'PaidWinback',
    40: 'PaymentReceived',
    41: 'PaymentFailed',
    42: 'CancellationConfirmed',
  };
  const n = { 0: 1, 7: 2, 12: 3, 14: 4, 30: 5, 31: 6, 32: 7, 40: 8, 41: 9, 42: 10 }[day];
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
    if (url.pathname === '/api/email/payment-received' && request.method === 'POST') {
      return handlePaymentReceived(request, env);
    }
    if (url.pathname === '/api/email/unsubscribe' &&
        (request.method === 'GET' || request.method === 'POST')) {
      return handleUnsubscribe(request, env, url);
    }
    if (url.pathname === '/api/email/test-send' &&
        (request.method === 'GET' || request.method === 'POST')) {
      return handleTestSend(request, env);
    }
    return json({ error: 'Not found' }, 404);
  },

  async scheduled(event, env) {
    // The hourly run only handles payment notices; the daily 08:00 UTC run does everything.
    if (event.cron === HOURLY_CRON) {
      try {
        const failed = await sendPaymentFailedEmails(env);
        const received = await sendPendingPaymentEmails(env, null);
        const cancelled = await sendCancellationEmails(env);
        console.log(`Hourly: payment failed emails ${failed}, payment received emails ${received}, cancellation emails ${cancelled}`);
      } catch (err) {
        console.error('Hourly payment emails failed:', err.message);
      }
      return;
    }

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

    // Failed-card grace period over: lapse plans whose first failed charge was more than 7 days ago.
    try {
      const cutoff = new Date(Date.now() - 7 * 86400000).toISOString();
      await supa(env, 'PATCH',
        `subscriptions?state=in.(paid_monthly,paid_annual)&payment_failed_at=lt.${cutoff}`,
        { Prefer: 'return=minimal' }, { state: 'paid_lapsed', email_paid_received_sent: false });
    } catch (err) {
      console.error('Grace lapse failed:', err.message);
    }

    // Lapse emails: trial win-back (30), subscription ended (31), subscription win-back (32).
    for (const kind of LAPSE_EMAILS) {
      let rows = [];
      try {
        rows = await findLapsed(env, kind);
      } catch (err) {
        console.error(`Lapse email ${kind}: lookup failed:`, err.message);
        continue;
      }
      console.log(`Lapse email ${kind}: found ${rows.length}`);
      for (const row of rows) {
        try {
          await sendTrialEmail(env, row, kind);
          await markEmailSent(env, row.user_id, row.suite, kind);
          console.log(`Sent lapse email ${kind} to user ${row.user_id} (${row.suite})`);
        } catch (err) {
          console.error(`Failed lapse email ${kind} for ${row.user_id}:`, err.message);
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

  // Self-heal: a paid row created by an older webhook may have no email stored. The sign-in token has it.
  if (claims.email) {
    try {
      await supa(env, 'PATCH',
        `subscriptions?user_id=eq.${encodeURIComponent(claims.sub)}&email=is.null`,
        { Prefer: 'return=minimal' }, { email: claims.email });
    } catch (e) { console.warn('email backfill failed', e && e.message); }
  }

  // Only what the account pages need. Never email, unsubscribe_token or Stripe ids.
  const resp = await supa(env, 'GET',
    `subscriptions?user_id=eq.${encodeURIComponent(claims.sub)}`
    + `&select=suite,state,trial_started_at,trial_ends_at,stripe_price_id,current_period_end,payment_failed_at`);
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

  // One free trial per person per stream. Someone who already has a Business row for the OTHER edition
  // (trial, paid or lapsed) does not get a second Business trial: they subscribe to the second edition instead.
  if (BUSINESS_SUITES.includes(suite)) {
    const others = await (await supa(env, 'GET',
      `subscriptions?user_id=eq.${encodeURIComponent(userId)}&suite=in.(${BUSINESS_SUITES.join(',')})&select=suite`)).json();
    if (others.length && !others.some(r => r.suite === suite)) {
      return json({ started: false, sent: false, reason: 'other_edition_exists' });
    }
  }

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
  // Business suites carry their edition: keep it on the row so the welcome email links to the right models.
  const edition = EDITIONS[suite];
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
    edition:           editionOf(row) || '',
    trial_end_date:    trialEndDate,
    access_end_date:   row.current_period_end
      ? new Date(row.current_period_end).toLocaleDateString('en-US',
          { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Halifax' })
      : '',
    unsubscribe_token: row.unsubscribe_token || '',
    ...(day === 40 ? paymentVars(row) : {}),
    ...(day === 41 ? { access_end_date: graceEndDate(row) } : {}),
    ...(day === 42 ? { access_end_date: paymentVars(row).renewal_date, edition_name: paymentVars(row).edition_name } : {}),
  });

  // The payment-received and payment-failed emails are account messages, so they carry no unsubscribe link or header.
  const unsubUrl = `${SITE}/api/email/unsubscribe?token=${row.unsubscribe_token}`;
  await sendEmail(env, {
    to: row.email,
    subject: SUBJECTS[day],
    html,
    headers: day >= 40 ? undefined : {
      'List-Unsubscribe':      `<${unsubUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}

// A failed card keeps access for 7 days after the FIRST failure. This is the date shown in the notice.
function graceEndDate(row) {
  const first = row.payment_failed_at ? new Date(row.payment_failed_at).getTime() : Date.now();
  return new Date(first + 7 * 86400000).toLocaleDateString('en-US',
    { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Halifax' });
}

// Wording values for the payment-received email. The rate shown is the regular renewal rate.
const RATES = {
  business: { paid_monthly: '$37/month', paid_annual: '$360/year' },
  personal: { paid_monthly: '$12/month', paid_annual: '$120/year' },
};
function paymentVars(row) {
  const annual = row.state === 'paid_annual';
  const stream = row.suite === 'personal' ? 'personal' : 'business';
  const ed = editionOf(row);
  return {
    plan_name:     annual ? 'Annual' : 'Monthly',
    renewal_rate:  RATES[stream][annual ? 'paid_annual' : 'paid_monthly'],
    renewal_date:  new Date(row.current_period_end || Date.now()).toLocaleDateString('en-US',
                     { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Halifax' }),
    account_email: row.email || '',
    edition_name:  ed === 'intl' ? 'International Edition' : ed === 'us' ? 'US Edition' : '',
  };
}

// Send the payment-received email once per purchase. A row is claimed before sending (the flag flips from
// false to true in one database step), so two callers at the same moment can never both send. If sending
// fails, the claim is released so the daily run tries again.
async function sendPendingPaymentEmails(env, userId) {
  const who = userId ? `user_id=eq.${encodeURIComponent(userId)}&` : '';
  const due = await (await supa(env, 'GET',
    `subscriptions?${who}state=in.(paid_monthly,paid_annual)&email_paid_received_sent=eq.false&email=not.is.null`
    + `&select=user_id,suite`)).json();
  let sent = 0;
  for (const d of due) {
    const idFilter = `user_id=eq.${encodeURIComponent(d.user_id)}&suite=eq.${encodeURIComponent(d.suite)}`;
    const claimed = await (await supa(env, 'PATCH',
      `subscriptions?${idFilter}&state=in.(paid_monthly,paid_annual)&email_paid_received_sent=eq.false`,
      { Prefer: 'return=representation' }, { email_paid_received_sent: true })).json();
    if (!claimed.length) continue;
    try {
      await sendTrialEmail(env, claimed[0], 40);
      sent++;
    } catch (err) {
      console.error(`Payment received email failed for ${d.user_id}:`, err.message);
      await supa(env, 'PATCH', `subscriptions?${idFilter}`, { Prefer: 'return=minimal' }, { email_paid_received_sent: false });
    }
  }
  return sent;
}

// Send the payment-failed notice once per failure. Same claim-then-send pattern as the payment-received email.
// The flag is cleared again when the card recovers, so a later failure gets its own notice.
async function sendPaymentFailedEmails(env) {
  const due = await (await supa(env, 'GET',
    `subscriptions?state=in.(paid_monthly,paid_annual)&payment_failed_at=not.is.null&email_payment_failed_sent=eq.false`
    + `&email=not.is.null&select=user_id,suite`)).json();
  let sent = 0;
  for (const d of due) {
    const idFilter = `user_id=eq.${encodeURIComponent(d.user_id)}&suite=eq.${encodeURIComponent(d.suite)}`;
    const claimed = await (await supa(env, 'PATCH',
      `subscriptions?${idFilter}&state=in.(paid_monthly,paid_annual)&payment_failed_at=not.is.null&email_payment_failed_sent=eq.false`,
      { Prefer: 'return=representation' }, { email_payment_failed_sent: true })).json();
    if (!claimed.length) continue;
    try {
      await sendTrialEmail(env, claimed[0], 41);
      sent++;
    } catch (err) {
      console.error(`Payment failed email failed for ${d.user_id}:`, err.message);
      await supa(env, 'PATCH', `subscriptions?${idFilter}`, { Prefer: 'return=minimal' }, { email_payment_failed_sent: false });
    }
  }
  return sent;
}

// Send the cancellation confirmation once per cancellation (state paid_cancelled = still has paid days left).
// The flag is cleared again when the plan is resumed, so a later cancellation gets its own email.
async function sendCancellationEmails(env) {
  const due = await (await supa(env, 'GET',
    `subscriptions?state=eq.paid_cancelled&email_cancelled_sent=eq.false&email=not.is.null&select=user_id,suite`)).json();
  let sent = 0;
  for (const d of due) {
    const idFilter = `user_id=eq.${encodeURIComponent(d.user_id)}&suite=eq.${encodeURIComponent(d.suite)}`;
    const claimed = await (await supa(env, 'PATCH',
      `subscriptions?${idFilter}&state=eq.paid_cancelled&email_cancelled_sent=eq.false`,
      { Prefer: 'return=representation' }, { email_cancelled_sent: true })).json();
    if (!claimed.length) continue;
    try {
      await sendTrialEmail(env, claimed[0], 42);
      sent++;
    } catch (err) {
      console.error(`Cancellation email failed for ${d.user_id}:`, err.message);
      await supa(env, 'PATCH', `subscriptions?${idFilter}`, { Prefer: 'return=minimal' }, { email_cancelled_sent: false });
    }
  }
  return sent;
}

// Called by the Payment received page once the signed-in person's plan shows as paid.
async function handlePaymentReceived(request, env) {
  const claims = await authenticate(request, env);
  if (!claims || !claims.sub) return json({ error: 'Unauthorized' }, 401);
  const sent = await sendPendingPaymentEmails(env, claims.sub);
  return json({ sent: sent > 0 });
}

// Where "Go to your models" should land: the subscriber's own edition when we know it.
function editionOf(row) { return row.editionOverride || EDITIONS[row.suite] || row.edition || null; }

function modelsUrlFor(row) {
  if (row.suite === 'personal') return `${SITE}/personal/?signin=1`;
  const ed = editionOf(row);
  if (ed === 'intl') return `${SITE}/business/international/?signin=1`;
  if (ed === 'us')   return `${SITE}/business/us/?signin=1`;
  return `${SITE}/business/?signin=1`;
}

// One line in the Day 0 Business email that matches the subscriber's edition.
function editionLineFor(row) {
  const ed = editionOf(row);
  if (ed === 'intl') return 'International edition: straight-line and reducing balance depreciation, adaptable to major currencies and every jurisdiction';
  if (ed === 'us')   return 'US edition: MACRS depreciation with bonus depreciation and Section 179 expensing built into every model';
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

// ── Test sending (on demand) ──────────────────────────────────────────────────
// Lets the owner send any trial email to a test row straight away, instead of waiting 7 to 14 days.
// Three locks: the secrets must be set, the caller must hold ADMIN_KEY, and the address must be a test address.

const TEST_DAYS = [0, 7, 12, 14, 30, 31, 32, 40, 41, 42];

async function handleTestSend(request, env) {
  if (request.method === 'GET') return testSendPage();

  if (!env.ADMIN_KEY || !env.TEST_EMAIL_BASE) {
    return json({ error: 'Test sending is not switched on.' }, 503);
  }
  if (!(await safeEqual(request.headers.get('X-Admin-Key') || '', env.ADMIN_KEY))) {
    return json({ error: 'Not allowed.' }, 403);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const email = String((body && body.email) || '').trim().toLowerCase();
  const day   = Number(body && body.day);
  if (!email) return json({ error: 'Enter an email address.' }, 400);
  if (!TEST_DAYS.includes(day)) return json({ error: 'Unknown email.' }, 400);
  if (!isTestAddress(env, email)) {
    return json({ error: 'That is not a test address, so nothing was sent.' }, 403);
  }

  const suite = body.suite ? SUITES[body.suite] : '';
  if (body.suite && !suite) return json({ error: 'Unknown suite.' }, 400);
  const edition = body.edition ? String(body.edition) : '';
  if (edition && edition !== 'us' && edition !== 'intl') return json({ error: 'Edition must be us or intl.' }, 400);

  const rows = await (await supa(env, 'GET',
    `subscriptions?email=eq.${encodeURIComponent(email)}`
    + (suite ? `&suite=eq.${suite}` : '')
    + `&select=user_id,suite,state,email,first_name,trial_ends_at,current_period_end,payment_failed_at,unsubscribe_token,edition,unsubscribed`)).json();
  if (!rows.length) return json({ error: 'No subscription row for that address. Sign it up first.' }, 404);
  if (rows.length > 1) {
    return json({ error: `That address has ${rows.length} rows (${rows.map(r => r.suite).join(', ')}). Choose a suite.` }, 400);
  }

  const row = rows[0];
  // A live row may not be lapsed yet, so a test of the "ended" emails shows today's date in its place.
  const testRow = { ...row, editionOverride: edition };
  if ((day === 31 || day === 32) && !testRow.current_period_end) testRow.current_period_end = new Date().toISOString();
  await sendTrialEmail(env, testRow, day);
  // Deliberately no markEmailSent: this is a test send, so the real schedule is left exactly as it was.
  return json({
    sent: true, day, suite: row.suite, edition: edition || EDITIONS[row.suite] || row.edition || null,
    note: row.unsubscribed ? 'This row is unsubscribed. The test email was sent anyway.' : undefined,
  });
}

// Test addresses are the tester's own address and its +tag variants (name+anything@domain).
function isTestAddress(env, email) {
  const [local, domain] = String(email).toLowerCase().split('@');
  if (!local || !domain) return false;
  const base = local.split('+')[0];
  return String(env.TEST_EMAIL_BASE).toLowerCase().split(',').map(s => s.trim()).filter(Boolean).some(b => {
    const [bl, bd] = b.split('@');
    return bd === domain && bl.split('+')[0] === base;
  });
}

async function safeEqual(a, b) {
  const enc = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const x = new Uint8Array(da), y = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function testSendPage() {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>CapPlan test send</title></head>
<body style="margin:0;background:#f0f0f4;font-family:Georgia,'Times New Roman',serif;color:#1a1a2e">
<div style="max-width:480px;margin:48px auto;background:#fff;border:1px solid #e0e0e8;border-radius:4px;padding:32px 36px">
<h1 style="font-size:22px;margin:0 0 6px">Send a trial email now</h1>
<p style="font-size:14px;line-height:1.6;color:#555566;margin:0 0 20px">Test addresses only. Nothing here changes the daily schedule.</p>
<form id="f" style="display:grid;gap:14px;font:15px Georgia,serif">
<label>Admin key<br><input id="key" type="password" autocomplete="off" required style="width:100%;box-sizing:border-box;padding:9px;font:15px Georgia,serif"></label>
<label>Test address<br><input id="email" type="email" required style="width:100%;box-sizing:border-box;padding:9px;font:15px Georgia,serif"></label>
<label>Email<br><select id="day" style="width:100%;padding:9px;font:15px Georgia,serif"><option value="0">Day 0 — welcome</option><option value="7">Day 7 — mid-trial</option><option value="12">Day 12 — two days left</option><option value="14">Day 14 — trial ended</option><option value="30">Win-back — trial ended 30 days ago</option><option value="31">Subscription ended</option><option value="32">Win-back — subscription ended 30 days ago</option><option value="40">Payment received</option><option value="41">Payment failed</option><option value="42">Cancellation confirmed</option></select></label>
<label>Suite (only if the address has both)<br><select id="suite" style="width:100%;padding:9px;font:15px Georgia,serif"><option value="">Automatic</option><option value="business_us">Business US</option><option value="business_intl">Business International</option><option value="personal">Personal</option></select></label>
<label>Business edition wording<br><select id="edition" style="width:100%;padding:9px;font:15px Georgia,serif"><option value="">As stored on the row</option><option value="us">US</option><option value="intl">International</option></select></label>
<button type="submit" style="background:#1B3F6E;color:#fff;border:0;padding:12px 24px;border-radius:4px;font:15px Georgia,serif;cursor:pointer">Send now</button>
</form>
<p id="out" style="font-size:15px;line-height:1.6;margin:18px 0 0"></p>
</div>
<script>
document.getElementById('f').addEventListener('submit', async function (e) {
  e.preventDefault();
  var out = document.getElementById('out');
  out.textContent = 'Sending...';
  var payload = { email: document.getElementById('email').value, day: Number(document.getElementById('day').value) };
  var suite = document.getElementById('suite').value, edition = document.getElementById('edition').value;
  if (suite) payload.suite = suite;
  if (edition) payload.edition = edition;
  try {
    var r = await fetch('/api/email/test-send', { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Key': document.getElementById('key').value },
      body: JSON.stringify(payload) });
    var j = await r.json();
    out.textContent = j.sent ? 'Sent: email ' + j.day + ', ' + j.suite + (j.note ? '. ' + j.note : '.') : (j.error || 'Failed.');
  } catch (err) { out.textContent = 'Could not reach the Worker.'; }
});
</script></body></html>`;
  return new Response(html, { status: 200, headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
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
    return page('You are unsubscribed', 'You will not receive any more emails from CapPlan.');
  }

  return page('Unsubscribe from CapPlan emails?', 'Confirm below and we will stop sending you CapPlan emails.', 200,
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

// Who is due a lapse email today. Windows are by calendar day (UTC), and a sent flag stops repeats, so a
// missed run can be caught the next day and older lapses are never emailed in a burst.
async function findLapsed(env, kind) {
  const dayStart = (daysAgo) => {
    const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - daysAgo); return d.toISOString();
  };
  const common = `&unsubscribed=eq.false&email=not.is.null`
    + `&select=user_id,suite,email,first_name,trial_ends_at,current_period_end,unsubscribe_token,edition`;

  if (kind === 30) {
    // Trial ended without payment: the trial ended 30 to 31 days ago and the row never became paid.
    return (await supa(env, 'GET', `subscriptions?state=in.(trial_active,trial_expiring,trial_expired)`
      + `&trial_ends_at=gte.${dayStart(31)}&trial_ends_at=lt.${dayStart(29)}`
      + `&email_winback_sent=eq.false` + common)).json();
  }
  if (kind === 31) {
    // Paid plan ended in the last two days.
    return (await supa(env, 'GET', `subscriptions?state=eq.paid_lapsed`
      + `&current_period_end=gte.${dayStart(1)}&current_period_end=lt.${new Date().toISOString()}`
      + `&email_paid_ended_sent=eq.false` + common)).json();
  }
  // kind === 32: paid plan ended 30 to 31 days ago and the person has not come back.
  return (await supa(env, 'GET', `subscriptions?state=eq.paid_lapsed`
    + `&current_period_end=gte.${dayStart(31)}&current_period_end=lt.${dayStart(29)}`
    + `&email_paid_winback_sent=eq.false` + common)).json();
}

async function markEmailSent(env, userId, suite, day) {
  await supa(env, 'PATCH',
    `subscriptions?user_id=eq.${encodeURIComponent(userId)}&suite=eq.${encodeURIComponent(suite)}`,
    { Prefer: 'return=minimal' },
    { [SENT_FLAG[day]]: true });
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
