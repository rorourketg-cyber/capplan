# Stripe Webhook Worker — Deployment Guide

## What it does
Receives Stripe subscription events and writes state changes to the
`subscriptions` table in Supabase. This keeps model gating accurate
without any server-side session management.

## Prerequisites
- Cloudflare account with `capplan.online` added as a zone (orange-cloud)
- Node.js installed locally
- Wrangler CLI: `npm install -g wrangler`

## First-time setup

```bash
# 1. Log in to Cloudflare
wrangler login

# 2. Install nothing — no dependencies, pure Workers runtime

# 3. Set secrets (you will be prompted to paste the value)
wrangler secret put STRIPE_WEBHOOK_SECRET
# → paste the whsec_... value from Stripe Dashboard → Webhooks → signing secret

wrangler secret put STRIPE_SECRET_KEY
# → paste sk_test_... (test) or sk_live_... (production)

wrangler secret put SUPABASE_URL
# → https://yutfkcrwxlrlmqmabccv.supabase.co

wrangler secret put SUPABASE_SERVICE_KEY
# → paste the service-role key from Supabase Dashboard → Settings → API

# 4. Deploy
wrangler deploy
```

## Stripe event subscriptions
In Stripe Dashboard → Developers → Webhooks → whimsical-serenity,
make sure these 6 events are selected:
- checkout.session.completed
- customer.subscription.created
- customer.subscription.updated
- customer.subscription.deleted
- invoice.payment_succeeded
- invoice.payment_failed

## Supabase table required
The Worker reads and writes to a `subscriptions` table with these columns:

| Column             | Type      | Notes                              |
|--------------------|-----------|------------------------------------|
| user_id            | text      | Auth0 sub (primary key with suite) |
| suite              | text      | 'business' or 'personal'           |
| state              | text      | trial_active / paid_monthly / etc  |
| stripe_customer_id | text      |                                    |
| stripe_subscription_id | text      | Used to look up rows on renewal    |
| stripe_price_id    | text      |                                    |
| trial_started_at   | timestampz|                                    |
| trial_ends_at      | timestampz|                                    |
| current_period_end | timestampz|                                    |

## At live launch
Replace test-mode secrets with live equivalents:
- `STRIPE_WEBHOOK_SECRET` → live webhook signing secret
- `STRIPE_SECRET_KEY`     → sk_live_...
- Update portal URL in capplan-auth.js to live portal URL
