/**
 * CapPlan — Stripe Webhook Worker
 * Deployed at: https://capplan.online/api/stripe/webhook
 *
 * Required Worker secrets (set via: wrangler secret put <NAME>):
 *   STRIPE_WEBHOOK_SECRET   (from Stripe Dashboard → Webhooks → signing secret)
 *   STRIPE_SECRET_KEY       (from Stripe Dashboard → API keys)
 *   SUPABASE_URL            (your Supabase project URL)
 *   SUPABASE_SERVICE_KEY    (your Supabase service-role key)
 *
 * Stripe events to subscribe (Stripe Dashboard → Webhooks → endpoint):
 *   checkout.session.completed
 *   customer.subscription.created
 *   customer.subscription.updated
 *   customer.subscription.deleted
 *   invoice.payment_succeeded
 *   invoice.payment_failed
 */

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    const signature = request.headers.get('stripe-signature');
    if (!signature) {
      return new Response('Missing stripe-signature', { status: 400 });
    }

    const body = await request.text();

    let event;
    try {
      event = await verifyStripeSignature(body, signature, env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
      console.error('Signature verification failed:', err.message);
      return new Response('Invalid signature', { status: 400 });
    }

    try {
      switch (event.type) {
        case 'checkout.session.completed':
          await handleCheckoutCompleted(event.data.object, env);
          break;
        case 'customer.subscription.created':
        case 'customer.subscription.updated':
          await handleSubscriptionUpsert(event.data.object, env);
          break;
        case 'customer.subscription.deleted':
          await handleSubscriptionDeleted(event.data.object, env);
          break;
        case 'invoice.payment_succeeded':
          await handlePaymentSucceeded(event.data.object, env);
          break;
        case 'invoice.payment_failed':
          await handlePaymentFailed(event.data.object, env);
          break;
        default:
          console.log('Unhandled event type:', event.type);
      }
    } catch (err) {
      console.error('Error handling', event.type, ':', err.message);
      // Return 200 so Stripe does not retry — investigate via Worker logs
      return new Response(JSON.stringify({ error: err.message }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  },
};

// ── Event handlers ───────────────────────────────────────────────────────────

async function handleCheckoutCompleted(session, env) {
  const { auth0_user_id, suite } = session.metadata || {};
  if (!auth0_user_id || !suite) {
    console.warn('checkout.session.completed missing metadata', session.id);
    return;
  }

  const sub = await fetchStripeSubscription(session.subscription, env);
  const priceId   = sub.items.data[0]?.price?.id || null;
  const periodEnd = sub.current_period_end
    ? new Date(sub.current_period_end * 1000).toISOString() : null;

  await supabaseUpsert(env, {
    user_id:            auth0_user_id,
    suite,
    state:              mapStripeStatus(sub.status, priceId),
    stripe_customer_id: session.customer,
    stripe_subscription_id: session.subscription,
    stripe_price_id:    priceId,
    current_period_end: periodEnd,
  });
}

async function handleSubscriptionUpsert(sub, env) {
  const userId = sub.metadata?.auth0_user_id;
  const suite  = sub.metadata?.suite;
  if (!userId || !suite) {
    console.warn('subscription upsert: missing metadata on sub', sub.id);
    return;
  }

  const priceId   = sub.items.data[0]?.price?.id || null;
  const periodEnd = sub.current_period_end
    ? new Date(sub.current_period_end * 1000).toISOString() : null;

  await supabaseUpsert(env, {
    user_id:            userId,
    suite,
    state:              mapStripeStatus(sub.status, priceId),
    stripe_customer_id: sub.customer,
    stripe_subscription_id: sub.id,
    stripe_price_id:    priceId,
    current_period_end: periodEnd,
  });
}

async function handleSubscriptionDeleted(sub, env) {
  const userId = sub.metadata?.auth0_user_id;
  const suite  = sub.metadata?.suite;
  if (!userId || !suite) {
    console.warn('subscription deleted: missing metadata on sub', sub.id);
    return;
  }
  await supabaseUpdate(env, userId, suite, { state: 'paid_lapsed' });
}

async function handlePaymentSucceeded(invoice, env) {
  if (!invoice.subscription) return;
  const row = await supabaseLookupBySubId(env, invoice.subscription);
  if (!row) {
    console.warn('invoice.payment_succeeded: no row for sub', invoice.subscription);
    return;
  }
  const priceId   = invoice.lines?.data[0]?.price?.id || row.stripe_price_id;
  const periodEnd = invoice.lines?.data[0]?.period?.end
    ? new Date(invoice.lines.data[0].period.end * 1000).toISOString()
    : row.current_period_end;

  await supabaseUpdate(env, row.user_id, row.suite, {
    state:              mapStripeStatus('active', priceId),
    stripe_price_id:    priceId,
    current_period_end: periodEnd,
  });
}

async function handlePaymentFailed(invoice, env) {
  if (!invoice.subscription) return;
  const row = await supabaseLookupBySubId(env, invoice.subscription);
  if (!row) return;
  await supabaseUpdate(env, row.user_id, row.suite, { state: 'paid_lapsed' });
}

// ── Stripe helpers ───────────────────────────────────────────────────────────

async function verifyStripeSignature(payload, header, secret) {
  const parts = {};
  for (const part of header.split(',')) {
    const [k, v] = part.split('=');
    parts[k] = v;
  }
  const timestamp = parts.t;
  const sig       = parts.v1;
  if (!timestamp || !sig) throw new Error('Malformed stripe-signature header');

  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) {
    throw new Error('Timestamp outside tolerance window');
  }

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const buf = await crypto.subtle.sign(
    'HMAC', key,
    new TextEncoder().encode(`${timestamp}.${payload}`)
  );
  const expected = Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0')).join('');

  if (expected !== sig) throw new Error('Signature mismatch');
  return JSON.parse(payload);
}

async function fetchStripeSubscription(subId, env) {
  const resp = await fetch(`https://api.stripe.com/v1/subscriptions/${subId}`, {
    headers: { 'Authorization': `Bearer ${env.STRIPE_SECRET_KEY}` },
  });
  if (!resp.ok) throw new Error(`Stripe API error: ${resp.status}`);
  return resp.json();
}

function mapStripeStatus(stripeStatus, priceId) {
  switch (stripeStatus) {
    case 'active':   return priceId?.includes('monthly') ? 'paid_monthly' : 'paid_annual';
    case 'trialing': return 'trial_active';
    case 'past_due':
    case 'canceled':
    case 'unpaid':
    default:         return 'paid_lapsed';
  }
}

// ── Supabase helpers ─────────────────────────────────────────────────────────

function supaHeaders(env) {
  return {
    'apikey':        env.SUPABASE_SERVICE_KEY,
    'Authorization': `Bearer ${env.SUPABASE_SERVICE_KEY}`,
    'Content-Type':  'application/json',
    'Prefer':        'resolution=merge-duplicates,return=minimal',
  };
}

async function supabaseUpsert(env, data) {
  const resp = await fetch(`${env.SUPABASE_URL}/rest/v1/subscriptions`, {
    method: 'POST', headers: supaHeaders(env), body: JSON.stringify(data),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Supabase upsert failed ${resp.status}: ${text}`);
  }
}

async function supabaseUpdate(env, userId, suite, fields) {
  const url = `${env.SUPABASE_URL}/rest/v1/subscriptions`
    + `?user_id=eq.${encodeURIComponent(userId)}&suite=eq.${encodeURIComponent(suite)}`;
  const resp = await fetch(url, {
    method: 'PATCH',
    headers: { ...supaHeaders(env), Prefer: 'return=minimal' },
    body: JSON.stringify(fields),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Supabase update failed ${resp.status}: ${text}`);
  }
}

async function supabaseLookupBySubId(env, stripeSubId) {
  const url = `${env.SUPABASE_URL}/rest/v1/subscriptions`
    + `?stripe_subscription_id=eq.${encodeURIComponent(stripeSubId)}&limit=1`;
  const resp = await fetch(url, {
    headers: {
      'apikey':        env.SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      'Accept':        'application/json',
    },
  });
  if (!resp.ok) return null;
  const rows = await resp.json();
  return rows[0] || null;
}
