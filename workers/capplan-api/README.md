# capplan-api

Checkout, account deletion and the Stripe webhook. Replaces the old `capplan-api`
(whose source was never in this repo and which wrote to the wrong table).

| Route | What it does |
|---|---|
| `POST /api/create-checkout-session` | Verifies the Auth0 ID token, checks the price against an allow-list, creates a Stripe Checkout Session |
| `POST /api/delete-account` | Cancels the user's Stripe subscriptions, deletes their `subscriptions` rows, optionally deletes the Auth0 login |
| `POST /api/stripe/webhook` | Verifies Stripe's signature and writes subscription state to the `subscriptions` table |

## Rules it enforces
- The user id and email come from the verified token, never from the request body.
- Only the nine price ids in `PRICES` can be bought. If a price changes in Stripe, update `PRICES` here
  and `PRICE_IDS` in `capplan-auth.js` together.
- Trial-subscriber and bundle prices are refused unless `ENABLE_OFFERS = "true"` **and** the user
  qualifies (an active trial, or a paying Business subscription for the bundle).
- Webhook failures return 500 so Stripe retries and shows the error in its dashboard.
- Stripe states map to: `paid_monthly`, `paid_annual`, `paid_cancelled` (cancelling at period end,
  still has access), `paid_lapsed`.

## Deploy
```
cd C:\Users\orour\capplan-api
wrangler deploy
```
Deploying under the name `capplan-api` keeps the secrets already set on the old Worker
(`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`).
Check afterwards that `STRIPE_SECRET_KEY` is the **test** key (`sk_test_...`) while testing.

Optional, to delete the Auth0 login on account deletion: create a Machine-to-Machine application in
Auth0 allowed to `delete:users` on the Management API, then set `AUTH0_MGMT_CLIENT_ID` and
`AUTH0_MGMT_CLIENT_SECRET` with `wrangler secret put`.

## Before turning on ENABLE_OFFERS
The trial price ($199 Business, $52 Personal) is a $/year recurring price in Stripe. Unless Stripe is set up
to switch the customer to the regular price after the first year, it will renew at the trial price, not the
$360 / $120 the emails promise. Settle that in Stripe first.
