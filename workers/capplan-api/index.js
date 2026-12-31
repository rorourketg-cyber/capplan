/**
 * CapPlan API Worker  (replaces the old capplan-api)
 *
 * Routes (all on capplan.online):
 *   POST /api/create-checkout-session   Start a Stripe Checkout for the signed-in user.
 *   POST /api/delete-account            Delete the signed-in user's data and cancel their subscriptions.
 *   POST /api/stripe/webhook            Stripe events -> the Supabase `subscriptions` table.
 *
 * The browser sends an Auth0 ID token (Authorization: Bearer ...). The user id and email come from the
 * VERIFIED token only, never from the request body. The browser only chooses WHICH price; the Worker
 * checks that price against the allow-list below and enforces who may buy it.
 *
 * Worker secrets (wrangler secret put <NAME>):
 *   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_URL, SUPABASE_SERVICE_KEY
 *   Optional, for deleting the Auth0 login as well:  AUTH0_MGMT_CLIENT_ID, AUTH0_MGMT_CLIENT_SECRET
 * Worker vars (wrangler.toml):
 *   ENABLE_OFFERS   "true" turns on the trial-subscriber and bundle prices. Leave "false" until the
 *                   first-year-then-renews-at-regular-price setup in Stripe has been confirmed.
 *   AUTH0_DOMAIN, AUTH0_CLIENT_ID   (optional; defaults below)
 */

const DEFAULT_AUTH0_DOMAIN    = 'dev-yb8xjb6sdu2b1d4p.us.auth0.com';
const DEFAULT_AUTH0_CLIENT_ID = 'DgM11QuXfGqRVBLMeBdiw6iRVvZrDBAv';
const SITE = 'https://capplan.online';

// Price allow-list. `key` is the id the site's PRICE_IDS table uses (capplan-auth.js).
// `suite` is what the subscriptions table stores. Price ids are identifiers, not secrets.
// A Business plan belongs to ONE edition: the subscriptions table stores 'business_us' or 'business_intl'
// (one row each), so a customer who wants both editions holds two subscriptions. The Business trial offer
// (suite 'business' below) is the one exception: its edition is taken from the person's own trial row.
const PRICES = {
  'price_1UL2ltPnu63aqS4gdLs4kz3w': { key: 'business_us',     suite: 'business_us',   period: 'monthly' },
  'price_1UL2nYPnu63aqS4gXOgVpPz3': { key: 'business_us',     suite: 'business_us',   period: 'annual'  },
  'price_1UKhNfPnu63aqS4gZvZ17R2H': { key: 'business_intl',   suite: 'business_intl', period: 'monthly' },
  'price_1UKhSRPnu63aqS4g6qEq3TzI': { key: 'business_intl',   suite: 'business_intl', period: 'annual'  },
  'price_1UKhUGPnu63aqS4gHy7YIjBj': { key: 'personal',        suite: 'personal', period: 'monthly' },
  'price_1UKhWDPnu63aqS4gukWsbyY4': { key: 'personal',        suite: 'personal', period: 'annual'  },
  'price_1UkUK7Pnu63aqS4gG2GiY1YV': { key: 'business_trial',  suite: 'business', period: 'annual', offer: 'trial'  },
  'price_1UkQpfPnu63aqS4g1JCxW7iR': { key: 'personal_trial',  suite: 'personal', period: 'annual', offer: 'trial'  },
  'price_1UkUQkPnu63aqS4g1VkFZRuE': { key: 'personal_bundle', suite: 'personal', period: 'annual', offer: 'bundle' },
};

// First-year trial offer: the checkout bills the REGULAR annual price with a one-time coupon,
// so the subscription renews at the regular rate. (The $199 / $52 catalog prices are only
// used as the offer's identifiers; they are never billed.)
const TRIAL_OFFERS = {
  // Business: the regular annual price depends on the edition the person is trialling.
  'price_1UkUK7Pnu63aqS4gG2GiY1YV': { regularBySuite: { business_us: 'price_1UL2nYPnu63aqS4gXOgVpPz3', business_intl: 'price_1UKhSRPnu63aqS4g6qEq3TzI' },
                                       coupon: 'capplan-trial-business-year1', off: 16100 }, // 360 - 199
  'price_1UkQpfPnu63aqS4g1JCxW7iR': { regular: 'price_1UKhWDPnu63aqS4gukWsbyY4', coupon: 'capplan-trial-personal-year1', off: 6800 },  // 120 - 52
};

const TRIAL_STATES = ['trial_active', 'trial_expiring'];
const PAID_STATES  = ['paid_monthly', 'paid_annual', 'paid_cancelled'];
const BUSINESS_SUITES = ['business_us', 'business_intl'];
const EDITION_OF = { business_us: 'us', business_intl: 'intl' };

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/api/stripe/webhook')          return await handleWebhook(request, env);
      if (pathname === '/api/create-checkout-session') return await handleCheckout(request, env);
      if (pathname === '/api/delete-account')          return await handleDeleteAccount(request, env);
      if (pathname === '/api/newsletter')              return await handleNewsletter(request, env);
      if (pathname === '/api/edition')                 return await handleEdition(request, env);
      if (pathname === '/api/billing-portal')          return await handleBillingPortal(request, env);
      return json({ error: 'Not found' }, 404);
    } catch (err) {
      console.error('Unhandled error on', pathname, err && err.stack || err);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};

// ── Billing portal ────────────────────────────────────────────────────────────
// Opens the Stripe customer portal for the signed-in subscriber, so they do not
// have to type their email into Stripe's login page.

async function handleBillingPortal(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const claims = await authenticate(request, env);
  if (!claims) return json({ error: 'Please sign in again.' }, 401);

  const rows = await getRows(env, claims.sub);

  // One-click resume of a plan that was cancelled but still has paid days left.
  let body = {};
  try { body = await request.json(); } catch (e) {}
  if (body && body.action === 'resume') {
    const row = rows.find(r => r.suite === body.suite && r.state === 'paid_cancelled' && r.stripe_subscription_id);
    if (!row) return json({ error: 'There is no cancelled plan to resume.' }, 404);
    let sub = await stripe(env, 'POST', `/subscriptions/${enc(row.stripe_subscription_id)}`, { cancel_at_period_end: 'false' });
    if (sub.cancel_at) sub = await stripe(env, 'POST', `/subscriptions/${enc(row.stripe_subscription_id)}`, { cancel_at: '' });
    await syncSubscription(env, sub, { userId: claims.sub });
    const endSec = sub.current_period_end
      ?? (sub.items && sub.items.data[0] && sub.items.data[0].current_period_end);
    return json({ ok: true, renewsAt: endSec ? new Date(endSec * 1000).toISOString() : null });
  }

  const customerId = (rows.find(r => r.stripe_customer_id) || {}).stripe_customer_id;
  if (!customerId) return json({ error: 'No billing account yet.' }, 404);

  const session = await stripe(env, 'POST', '/billing_portal/sessions', {
    customer: customerId,
    return_url: 'https://capplan.online/account/',
  });
  return json({ url: session.url });
}

// ── Checkout ──────────────────────────────────────────────────────────────────

async function handleCheckout(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const claims = await authenticate(request, env);
  if (!claims) return json({ error: 'Please sign in again.' }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const { priceId, suiteId } = body || {};

  const info = PRICES[priceId];
  if (!info || info.key !== suiteId) return json({ error: 'Unknown plan.' }, 400);
  if (info.offer && env.ENABLE_OFFERS !== 'true') {
    return json({ error: 'This offer is not available yet.' }, 400);
  }

  const userId = claims.sub;
  const rows = await getRows(env, userId);

  // Which subscriptions-table suite this purchase is for. The Business trial offer names no edition,
  // so it uses the edition of the person's own live Business trial.
  let suite = info.suite;
  if (info.offer === 'trial' && suite === 'business') {
    const trialRow = rows.find(r => BUSINESS_SUITES.includes(r.suite) && TRIAL_STATES.includes(r.state));
    if (!trialRow) return json({ error: 'This price is only available during a free trial.' }, 403);
    suite = trialRow.suite;
  }
  const mine = rows.find(r => r.suite === suite);

  if (mine && ['paid_monthly', 'paid_annual'].includes(mine.state)) {
    return json({ error: 'You already have an active subscription for this plan. Manage it from your account page.' }, 409);
  }
  if (info.offer === 'trial' && !(mine && TRIAL_STATES.includes(mine.state))) {
    return json({ error: 'This price is only available during a free trial.' }, 403);
  }
  if (info.offer === 'bundle' && !rows.some(r => BUSINESS_SUITES.includes(r.suite) && PAID_STATES.includes(r.state))) {
    return json({ error: 'This offer is for Business subscribers.' }, 403);
  }

  // Reuse the Stripe customer if we already have one for this user.
  let customerId = (rows.find(r => r.stripe_customer_id) || {}).stripe_customer_id;
  if (!customerId) {
    const customer = await stripe(env, 'POST', '/customers', {
      ...(claims.email ? { email: claims.email } : {}),
      'metadata[auth0_user_id]': userId,
    });
    customerId = customer.id;
    if (rows.length) {
      await supa(env, 'PATCH', `subscriptions?user_id=eq.${enc(userId)}`,
        { Prefer: 'return=minimal' }, { stripe_customer_id: customerId });
    }
  }

  // Trial offer: regular price + one-time coupon (see TRIAL_OFFERS).
  let linePrice = priceId;
  let discount = null;
  const trialOffer = info.offer === 'trial' ? TRIAL_OFFERS[priceId] : null;
  if (trialOffer) {
    await ensureCoupon(env, trialOffer.coupon, trialOffer.off);
    linePrice = trialOffer.regularBySuite ? trialOffer.regularBySuite[suite] : trialOffer.regular;
    if (!linePrice) return json({ error: 'This offer is not available for this plan.' }, 400);
    discount = trialOffer.coupon;
  }

  const session = await stripe(env, 'POST', '/checkout/sessions', {
    mode: 'subscription',
    customer: customerId,
    client_reference_id: userId,
    'line_items[0][price]': linePrice,
    'line_items[0][quantity]': 1,
    ...(discount ? { 'discounts[0][coupon]': discount } : {}),
    'metadata[auth0_user_id]': userId,
    'metadata[suite]': suite,
    'subscription_data[metadata][auth0_user_id]': userId,
    'subscription_data[metadata][suite]': suite,
    ...(discount ? {} : { allow_promotion_codes: 'true' }),
    success_url: `${SITE}/payment-received.html?suite=${suite}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:  `${SITE}/checkout-cancelled.html?suite=${suite}`,
  });
  return json({ url: session.url });
}

// ── Delete account ────────────────────────────────────────────────────────────

// Which Business edition to send this person to. The edition is now the plan itself (a 'business_us' or
// 'business_intl' row), so it is read from the rows: exactly one Business row gives that edition; none or
// both give null and the browser's own memory (or the edition chooser) decides. Merely visiting the other
// edition's pages no longer changes anything on the account. POST is accepted and ignored so older pages keep working.
async function handleEdition(request, env) {
  if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const claims = await authenticate(request, env);
  if (!claims) return json({ error: 'Please sign in again.' }, 401);
  if (request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    // The Payment received page asks what a finished checkout charged (sent in the body, because the
    // route does not take a query string). Only the person who made the checkout can read it.
    if (typeof body.session === 'string') {
      const out = {};
      if (/^cs_[A-Za-z0-9_]+$/.test(body.session)) {
        try {
          const sess = await stripe(env, 'GET', `/checkout/sessions/${enc(body.session)}`);
          if (sess && sess.client_reference_id === claims.sub) {
            out.payment = { amount: sess.amount_total, currency: sess.currency, paid: sess.payment_status === 'paid' };
          }
        } catch (e) { console.warn('checkout session lookup failed', e && e.message); }
      }
      return json(out);
    }
    if (body.edition !== 'us' && body.edition !== 'intl') return json({ error: 'Bad request' }, 400);
    return json({ edition: body.edition });
  }
  const rows = (await getRows(env, claims.sub)).filter(r => BUSINESS_SUITES.includes(r.suite));
  return json({ edition: rows.length === 1 ? EDITION_OF[rows[0].suite] : null });
}

// Business newsletter preference. GET -> {eligible, subscribed}; POST {subscribed:boolean} updates it.
// Needs: alter table subscriptions add column newsletter_unsubscribed boolean not null default false;
async function handleNewsletter(request, env) {
  if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const claims = await authenticate(request, env);
  if (!claims) return json({ error: 'Please sign in again.' }, 401);
  const userId = claims.sub;
  const rows = (await getRows(env, userId)).filter(r => BUSINESS_SUITES.includes(r.suite));
  if (!rows.length) return json({ eligible: false, subscribed: false });

  if (request.method === 'POST') {
    let body = {};
    try { body = await request.json(); } catch (e) {}
    if (typeof body.subscribed !== 'boolean') return json({ error: 'Bad request' }, 400);
    await supa(env, 'PATCH', `subscriptions?user_id=eq.${enc(userId)}&suite=in.(business_us,business_intl)`,
      { Prefer: 'return=minimal' }, { newsletter_unsubscribed: !body.subscribed });
    return json({ eligible: true, subscribed: body.subscribed });
  }
  let subscribed = true;
  try {
    const f = await (await supa(env, 'GET',
      `subscriptions?user_id=eq.${enc(userId)}&suite=in.(business_us,business_intl)&select=newsletter_unsubscribed`)).json();
    subscribed = !f.some(r => r.newsletter_unsubscribed === true);
  } catch (e) { /* column not added yet: treat as subscribed */ }
  return json({ eligible: true, subscribed });
}

async function handleDeleteAccount(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const claims = await authenticate(request, env);
  if (!claims) return json({ error: 'Please sign in again.' }, 401);
  const userId = claims.sub;

  // 1. Stop billing first. If this fails, nothing has been deleted yet and the user can retry.
  const rows = await getRows(env, userId);
  for (const sid of new Set(rows.map(r => r.stripe_subscription_id).filter(Boolean))) {
    const resp = await fetch(`https://api.stripe.com/v1/subscriptions/${enc(sid)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
    });
    // 404 = already gone. Cancelling an already-cancelled subscription is fine.
    if (!resp.ok && resp.status !== 404) {
      console.error('Stripe cancel failed', resp.status, await resp.text());
      return json({ error: 'Could not cancel your subscription. Nothing was deleted. Please try again.' }, 502);
    }
  }

  // 2. Delete our records. (Stripe keeps its own payment records for tax purposes.)
  await supa(env, 'DELETE', `subscriptions?user_id=eq.${enc(userId)}`, { Prefer: 'return=minimal' });

  // 3. Delete the login itself, if the Auth0 management credentials have been set up.
  let auth0Deleted = false;
  if (env.AUTH0_MGMT_CLIENT_ID && env.AUTH0_MGMT_CLIENT_SECRET) {
    try { auth0Deleted = await deleteAuth0User(env, userId); }
    catch (err) { console.error('Auth0 delete failed', err.message); }
  }
  return json({ ok: true, auth0_deleted: auth0Deleted });
}

async function deleteAuth0User(env, userId) {
  const domain = env.AUTH0_DOMAIN || DEFAULT_AUTH0_DOMAIN;
  const tokenResp = await fetch(`https://${domain}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: env.AUTH0_MGMT_CLIENT_ID,
      client_secret: env.AUTH0_MGMT_CLIENT_SECRET,
      audience: `https://${domain}/api/v2/`,
    }),
  });
  if (!tokenResp.ok) throw new Error(`management token ${tokenResp.status}`);
  const { access_token } = await tokenResp.json();
  const del = await fetch(`https://${domain}/api/v2/users/${enc(userId)}`, {
    method: 'DELETE', headers: { Authorization: `Bearer ${access_token}` },
  });
  return del.ok || del.status === 404;
}

// ── Stripe webhook ────────────────────────────────────────────────────────────

async function handleWebhook(request, env) {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const sigHeader = request.headers.get('stripe-signature');
  if (!sigHeader) return new Response('Missing stripe-signature', { status: 400 });

  const payload = await request.text();
  if (!(await signatureValid(payload, sigHeader, env.STRIPE_WEBHOOK_SECRET))) {
    return new Response('Invalid signature', { status: 400 });
  }
  const event = JSON.parse(payload);
  const obj = event.data.object;

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        if (obj.mode !== 'subscription' || !obj.subscription) break;
        const sub = await stripe(env, 'GET', `/subscriptions/${enc(obj.subscription)}`);
        await syncSubscription(env, sub, {
          userId: obj.metadata && obj.metadata.auth0_user_id,
          suite:  obj.metadata && obj.metadata.suite,
          email:  obj.customer_details && obj.customer_details.email,
        });
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await syncSubscription(env, obj, {});
        break;
      case 'invoice.payment_succeeded':
      case 'invoice.payment_failed': {
        // Newer Stripe API versions move the subscription id under `parent`.
        const sid = obj.subscription
          || (obj.parent && obj.parent.subscription_details && obj.parent.subscription_details.subscription);
        if (!sid) break;
        const sub = await stripe(env, 'GET', `/subscriptions/${enc(sid)}`);
        await syncSubscription(env, sub, {});
        break;
      }
      default:
        break; // events we don't use
    }
  } catch (err) {
    // A 5xx makes Stripe retry and shows the failure in the Stripe dashboard.
    console.error('Webhook failed', event.type, event.id, err.message);
    return new Response('Processing error', { status: 500 });
  }
  return new Response(JSON.stringify({ received: true }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
}

// Write the subscription's current state to Supabase. Safe to run repeatedly, in any order.
async function syncSubscription(env, sub, hint) {
  const priceId = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price
    && sub.items.data[0].price.id;
  const info = PRICES[priceId];
  if (!info) throw new Error(`Unknown price ${priceId} on subscription ${sub.id}`);

  let userId = (sub.metadata && sub.metadata.auth0_user_id) || hint.userId;
  if (!userId) {
    const customer = await stripe(env, 'GET', `/customers/${enc(sub.customer)}`);
    userId = customer.metadata && customer.metadata.auth0_user_id;
  }
  if (!userId) {
    console.warn('Subscription has no known owner; skipped', sub.id);
    return;
  }

  let state = stateFor(sub, info);
  if (!state) return; // e.g. 'incomplete': nothing to record yet

  // Failed-card grace period: remember when the first failure happened, clear it on recovery,
  // and lapse the plan once the grace is over.
  let paymentFailedAt;               // undefined = leave the column alone
  if (sub.status === 'past_due') {
    let first = null;
    try {
      const cur = await (await supa(env, 'GET',
        `subscriptions?user_id=eq.${enc(userId)}&suite=eq.${enc(info.suite)}&select=payment_failed_at`)).json();
      first = cur && cur[0] && cur[0].payment_failed_at;
    } catch (e) { console.warn('grace lookup failed', e && e.message); }
    paymentFailedAt = first || new Date().toISOString();
    if (Date.now() - new Date(paymentFailedAt).getTime() > GRACE_DAYS * 86400000) state = 'paid_lapsed';
  } else if (sub.status === 'active' || sub.status === 'trialing') {
    paymentFailedAt = null;
  }

  // Later webhook events carry no email: take it from the Stripe customer so the row always has one.
  if (!hint.email) {
    try {
      const cust = await stripe(env, 'GET', `/customers/${enc(sub.customer)}`);
      if (cust && cust.email) hint = { ...hint, email: cust.email };
    } catch (e) { console.warn('customer email lookup failed', e && e.message); }
  }

  let periodEndSec = sub.current_period_end
    ?? (sub.items.data[0] && sub.items.data[0].current_period_end);
  // A plan ended early (cancelled at once) lost access when Stripe ended it, not at the old period end.
  if (state === 'paid_lapsed' && sub.ended_at && (!periodEndSec || sub.ended_at < periodEndSec)) periodEndSec = sub.ended_at;

  const row = {
    user_id: userId,
    suite: info.suite,
    state,
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    stripe_price_id: priceId,
    current_period_end: periodEndSec ? new Date(periodEndSec * 1000).toISOString() : null,
  };
  if (hint.email) row.email = hint.email;
  if (paymentFailedAt !== undefined) row.payment_failed_at = paymentFailedAt;
  // A recovered card lets the next failure send its own notice.
  if (paymentFailedAt === null) row.email_payment_failed_sent = false;
  // A resumed plan lets a later cancellation send its own confirmation email.
  if (state === 'paid_monthly' || state === 'paid_annual') row.email_cancelled_sent = false;
  // A plan that has ended lets the next purchase send a fresh payment-received email.
  if (state === 'paid_lapsed') row.email_paid_received_sent = false;

  await supa(env, 'POST', 'subscriptions?on_conflict=user_id,suite',
    { Prefer: 'resolution=merge-duplicates,return=minimal' }, row);
}

// Days a subscriber keeps access after a card fails, while Stripe retries the charge.
const GRACE_DAYS = 7;

function stateFor(sub, info) {
  switch (sub.status) {
    case 'active':
      if (sub.cancel_at_period_end || sub.cancel_at) return 'paid_cancelled'; // still has access until the period ends
      return info.period === 'monthly' ? 'paid_monthly' : 'paid_annual';
    case 'trialing':
      return 'trial_active';
    case 'past_due':
      // A failed charge while Stripe is still retrying: keep the paid state for the grace period
      // (syncSubscription records when the failure began and lapses the plan when the grace is over).
      return info.period === 'monthly' ? 'paid_monthly' : 'paid_annual';
    case 'unpaid':
    case 'canceled':
    case 'incomplete_expired':
      return 'paid_lapsed';
    default:
      return null;
  }
}

async function signatureValid(payload, header, secret) {
  if (!secret) return false;
  let t = null; const v1 = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i), v = part.slice(i + 1);
    if (k === 't') t = v; else if (k === 'v1') v1.push(v);
  }
  if (!t || !v1.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;

  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`)));
  const expected = Array.from(mac).map(b => b.toString(16).padStart(2, '0')).join('');
  return v1.some(sig => timingSafeEqual(sig, expected));
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ── Supabase / Stripe helpers ─────────────────────────────────────────────────

async function getRows(env, userId) {
  const resp = await supa(env, 'GET',
    `subscriptions?user_id=eq.${enc(userId)}&select=suite,state,stripe_customer_id,stripe_subscription_id`);
  return resp.json();
}

async function supa(env, method, path, extraHeaders = {}, body) {
  const resp = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(`Supabase ${method} ${path.split('?')[0]} failed ${resp.status}: ${await resp.text()}`);
  return resp;
}

// Create the first-year coupon once; later calls find it. $ off, one billing period only.
async function ensureCoupon(env, id, amountOffCents) {
  const r = await fetch(`https://api.stripe.com/v1/coupons/${id}`, {
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
  });
  if (r.ok) return;
  if (r.status !== 404) throw new Error(`Stripe coupon lookup failed ${r.status}`);
  await stripe(env, 'POST', '/coupons', {
    id, amount_off: String(amountOffCents), currency: 'usd', duration: 'once',
    name: 'Trial subscriber: first year',
  });
}

async function stripe(env, method, path, params) {
  const resp = await fetch(`https://api.stripe.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(`Stripe ${method} ${path} failed ${resp.status}: ${data.error && data.error.message}`);
  return data;
}

// ── Auth0 ID-token verification (RS256, checked against Auth0's published keys) ──

async function authenticate(request, env) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return null;
  try { return await verifyIdToken(env, auth.slice(7)); } catch (err) { console.error('Token check failed', err.message); return null; }
}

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
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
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
  if (!claims.sub) return null;
  return claims;
}

// ── Utility ───────────────────────────────────────────────────────────────────

const enc = encodeURIComponent;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}
