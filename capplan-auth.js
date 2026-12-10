/**
 * CapPlan Auth — Auth0 + Supabase integration
 * Handles authentication, trial management, and subscription state.
 */

const CapPlanAuth = (() => {

  // ── Configuration ──────────────────────────────────────────────────────────
  const AUTH0_DOMAIN   = 'dev-yb8xjb6sdu2b1d4p.us.auth0.com';
  const AUTH0_CLIENT_ID = 'DgM11QuXfGqRVBLMeBdiw6iRVvZrDBAv';
  const REDIRECT_URI   = window.location.origin + '/account/';

  // Supabase
  const SUPABASE_URL   = 'https://yutfkcrwxlrlmqmabccv.supabase.co';
  const SUPABASE_ANON  = 'sb_publishable_JS7glls1IXZr2f_x2JCTtg_8PAWbF9T';

  // Stripe customer portal (test-mode — swap for live portal URL at launch)
  const STRIPE_PORTAL  = 'https://billing.stripe.com/p/login/test_8x28wR3w0ed3f8hcVedQQ00';

  // Suite → Stripe Price ID mapping (test-mode keys — swap for live keys at launch)
  const PRICE_IDS = {
    business_us:       { monthly: 'price_1UL2ltPnu63aqS4gdLs4kz3w', annual: 'price_1UL2nYPnu63aqS4gXOgVpPz3' },
    business_intl:     { monthly: 'price_1UKhNfPnu63aqS4gZvZ17R2H', annual: 'price_1UKhSRPnu63aqS4g6qEq3TzI' },
    personal:          { monthly: 'price_1UKhUGPnu63aqS4gHy7YIjBj', annual: 'price_1UKhWDPnu63aqS4gukWsbyY4' },
    personal_trial:    { annual:  'price_1UkQpfPnu63aqS4g1JCxW7iR' },
    business_trial:    { annual:  'price_1UkUK7Pnu63aqS4gG2GiY1YV' },
    personal_bundle:   { annual:  'price_1UkUQkPnu63aqS4g1VkFZRuE' },
  };

  // Which billing period a Stripe price id is. (Real price ids never contain the word "monthly".)
  function _billingFor(priceId) {
    if (!priceId) return null;
    for (const prices of Object.values(PRICE_IDS)) {
      if (prices.monthly === priceId) return 'monthly';
      if (prices.annual  === priceId) return 'annual';
    }
    return null;
  }

  // ── Auth0 helpers ──────────────────────────────────────────────────────────

  /**
   * Build an Auth0 authorize URL.
   * @param {Object} params  Extra query params (e.g. screen_hint, state)
   */
  function buildAuthorizeURL(params = {}) {
    const base = `https://${AUTH0_DOMAIN}/authorize`;
    const defaults = {
      response_type: 'code',
      client_id:     AUTH0_CLIENT_ID,
      redirect_uri:  REDIRECT_URI,
      scope:         'openid profile email',
    };
    const merged = Object.assign({}, defaults, params);
    return base + '?' + new URLSearchParams(merged).toString();
  }

  /**
   * Redirect the user to Auth0's Universal Login to create a new account.
   * @param {string} email     Pre-fill the email field (optional)
   */
  function signUp(email = '') {
    const params = { screen_hint: 'signup' };
    if (email) params.login_hint = email;
    window.location.href = buildAuthorizeURL(params);
    // Returns a Promise that never resolves (navigation happens)
    return new Promise(() => {});
  }

  /**
   * Redirect to Auth0 Universal Login (sign-in screen).
   */
  function login(email = '') {
    const params = {};
    if (email) params.login_hint = email;
    window.location.href = buildAuthorizeURL(params);
    return new Promise(() => {});
  }

  /**
   * Log the user out and return them to the home page.
   */
  function logout() {
    const url = `https://${AUTH0_DOMAIN}/v2/logout?` + new URLSearchParams({
      client_id:   AUTH0_CLIENT_ID,
      returnTo:    window.location.origin,
    });
    window.location.href = url;
  }

  // ── Token / session ────────────────────────────────────────────────────────

  /**
   * Exchange an Auth0 authorization code for tokens (called on /account/ load
   * when ?code= is present in the URL).
   */
  async function handleCallback() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code) return null;

    const resp = await fetch(`https://${AUTH0_DOMAIN}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type:    'authorization_code',
        client_id:     AUTH0_CLIENT_ID,
        code,
        redirect_uri:  REDIRECT_URI,
      }),
    });

    if (!resp.ok) throw new Error('Token exchange failed');
    const tokens = await resp.json();

    // Store tokens in sessionStorage (never localStorage for security)
    try {
      sessionStorage.setItem('cp_access_token',  tokens.access_token);
      sessionStorage.setItem('cp_id_token',       tokens.id_token);
      sessionStorage.setItem('cp_refresh_token',  tokens.refresh_token || '');
    } catch(e) {}

    // Clean the code from the URL
    const clean = window.location.pathname;
    window.history.replaceState({}, '', clean);

    // Finish whatever the visitor chose before signing up (start trial / checkout)
    await _runPending();

    return tokens;
  }

  function getAccessToken() {
    try { return sessionStorage.getItem('cp_access_token'); } catch(e) { return null; }
  }

  function getIdToken() {
    try { return sessionStorage.getItem('cp_id_token'); } catch(e) { return null; }
  }

  /** Decode a JWT payload without verifying signature (client-side only). */
  function decodeJWT(token) {
    try {
      const payload = token.split('.')[1];
      return JSON.parse(atob(payload.replace(/-/g,'+').replace(/_/g,'/')));
    } catch(e) { return null; }
  }

  // ── Plan chosen before sign-up ─────────────────────────────────────────────
  // Auth0 sign-up is a full-page redirect, so the plan the visitor picked is kept
  // in sessionStorage and acted on when they come back to /account/.

  const PENDING_KEY = 'cp_pending_plan';

  function _setPending(plan) {
    try { sessionStorage.setItem(PENDING_KEY, JSON.stringify(plan)); } catch(e) {}
  }

  function _takePending() {
    try {
      const raw = sessionStorage.getItem(PENDING_KEY);
      sessionStorage.removeItem(PENDING_KEY);   // clear first so a failure can never loop
      return raw ? JSON.parse(raw) : null;
    } catch(e) { return null; }
  }

  async function _runPending() {
    const plan = _takePending();
    if (!plan || !plan.suiteId) return;
    try {
      if (plan.billing) await startCheckout(plan.suiteId, plan.billing);  // redirects to Stripe
      else              await startTrial(plan.suiteId);
    } catch (err) {
      console.error('Could not complete sign-up step:', err.message);
    }
  }

  // ── Post-login routing ─────────────────────────────────────────────────────

  /**
   * Called on the /account/ callback page after Auth0 redirects back.
   * Fetches subscription rows and routes to the right account page.
   *
   *   0 suites  → stay on /account/ (show sign-up prompt)
   *   1 suite   → /business/account/ or /personal/account/
   *   2 suites  → /account/ (hub cover page)
   */
  async function routeAfterLogin() {
    const idToken = getIdToken();
    if (!idToken) return login();

    const claims = decodeJWT(idToken);
    const userId = claims?.sub;

    const rows = await _fetchSubscriptions(userId);
    const suites = rows.map(r => r.suite);

    if (suites.length >= 2) {
      // Hub — already here, nothing to do
      return;
    }
    if (suites.includes('business')) {
      window.location.replace('/business/account/');
      return new Promise(() => {});
    }
    if (suites.includes('personal')) {
      window.location.replace('/personal/account/');
      return new Promise(() => {});
    }
    // No suites yet — stay on /account/, page should show sign-up options
  }

  // ── Subscriber state ───────────────────────────────────────────────────────

  /**
   * Fetch the signed-in user's subscription rows (via the capplan-email-scheduler Worker).
   * @private
   */
  async function _fetchSubscriptions() {
    const idToken = getIdToken();
    if (!idToken) throw new Error('Not signed in');
    // Browsers cannot read Supabase directly (row level security); the Worker
    // verifies the ID token and returns only this user's rows.
    const resp = await fetch('/api/subscriptions', {
      headers: { 'Authorization': `Bearer ${idToken}`, 'Accept': 'application/json' },
    });
    if (!resp.ok) throw new Error('Could not fetch subscriptions');
    return resp.json();
  }

  /**
   * Fetch the subscriber's state for a specific suite.
   * Returns a normalised state object the account pages consume.
   *
   * Shape:
   * {
   *   state:          'trial_active' | 'trial_expiring' | 'trial_expired' |
   *                   'paid_monthly' | 'paid_annual' |
   *                   'paid_cancelled' | 'paid_lapsed',
   *   email:          string,
   *   suite:          'business' | 'personal',
   *   billing:        'monthly' | 'annual' | null,
   *   trialStartedAt: ISO string | null,
   *   trialEndsAt:    ISO string | null,
   *   renewsAt:       ISO string | null,
   * }
   */
  async function getSubscriberState(suite) {
    const idToken = getIdToken();
    if (!idToken) {
      login();
      return new Promise(() => {});
    }

    const claims = decodeJWT(idToken);
    const userId = claims?.sub;
    const email  = claims?.email || '';

    const rows = await _fetchSubscriptions(userId);
    const row  = suite ? rows.find(r => r.suite === suite) : rows[0];

    if (!row) {
      return { state: 'trial_expired', email, suite: suite || null,
               billing: null, trialStartedAt: null, trialEndsAt: null, renewsAt: null };
    }

    // Map Supabase state column directly — the webhook keeps it current
    // Also recompute trial_expiring dynamically (within 2 days of end)
    let state = row.state;
    if (state === 'trial_active' && row.trial_ends_at) {
      const daysLeft = Math.ceil((new Date(row.trial_ends_at) - new Date()) / 86400000);
      if (daysLeft <= 0)      state = 'trial_expired';
      else if (daysLeft <= 2) state = 'trial_expiring';
    }

    return {
      state,
      email,
      suite:          row.suite,
      billing:        _billingFor(row.stripe_price_id),
      trialStartedAt: row.trial_started_at || null,
      trialEndsAt:    row.trial_ends_at    || null,
      renewsAt:       row.current_period_end || null,
    };
  }

  /**
   * Fetch states for all of a user's suites at once (used by the hub page).
   * Returns an object keyed by suite: { business: {...}, personal: {...} }
   */
  async function getAllSubscriberStates() {
    const idToken = getIdToken();
    if (!idToken) { login(); return new Promise(() => {}); }

    const claims = decodeJWT(idToken);
    const email  = claims?.email || '';
    const rows   = await _fetchSubscriptions(claims?.sub);

    const result = {};
    for (const row of rows) {
      let state = row.state;
      if (state === 'trial_active' && row.trial_ends_at) {
        const daysLeft = Math.ceil((new Date(row.trial_ends_at) - new Date()) / 86400000);
        if (daysLeft <= 0)      state = 'trial_expired';
        else if (daysLeft <= 2) state = 'trial_expiring';
      }
      result[row.suite] = {
        state,
        email,
        suite:          row.suite,
        billing:        _billingFor(row.stripe_price_id),
        trialStartedAt: row.trial_started_at   || null,
        trialEndsAt:    row.trial_ends_at       || null,
        renewsAt:       row.current_period_end  || null,
      };
    }
    return result;
  }

  // ── Trial & checkout ───────────────────────────────────────────────────────

  /**
   * Start a free trial for the given suite.
   * Calls the capplan-email-scheduler Worker, which verifies the Auth0 ID token,
   * creates the subscriptions row (service key — the browser cannot write to
   * Supabase), and sends the Day 0 welcome email. Safe to call more than once.
   * Called after the user has authenticated.
   *
   * @param {string} suiteId  'business' | 'business_us' | 'business_intl' | 'personal'
   * @param {string} email    Optional, pre-fills Auth0 sign-up when the visitor is not signed in yet.
   */
  async function startTrial(suiteId, email = '') {
    const idToken = getIdToken();
    if (!idToken) {
      _setPending({ suiteId });
      return signUp(email);   // returns to /account/, where handleCallback finishes the job
    }

    const resp = await fetch('/api/email/welcome', {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${idToken}`,
      },
      body: JSON.stringify({ suite: suiteId }),
    });
    if (!resp.ok) throw new Error('Could not start your trial. Please try again.');
    return resp.json();
  }

  /**
   * Redirect to Stripe Checkout for a paid subscription.
   * Your Cloudflare Worker (capplan-api) creates the Checkout Session
   * and returns the URL.
   */
  async function startCheckout(suiteId, billing, email = '') {
    const priceId = PRICE_IDS[suiteId]?.[billing];
    if (!priceId) throw new Error('Unknown suite/billing combination');

    const idToken = getIdToken();
    if (!idToken) {
      _setPending({ suiteId, billing });
      return signUp(email);
    }
    const resp = await fetch('/api/create-checkout-session', {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${idToken}`,
      },
      body: JSON.stringify({ priceId, suiteId }),
    });

    if (!resp.ok) throw new Error('Could not create checkout session');
    const { url } = await resp.json();
    window.location.href = url;
    return new Promise(() => {});
  }

  // ── Account management ────────────────────────────────────────────────────

  function changePassword() {
    // Auth0 hosted change-password flow
    window.location.href = buildAuthorizeURL({ screen_hint: 'reset-password' });
  }

  function changeEmail() {
    // Redirect to account settings — Auth0 handles via Management API
    window.location.href = `https://${AUTH0_DOMAIN}/u/reset-password`;
  }

  function deleteAccount() {
    // Calls your Cloudflare Worker which uses Auth0 Management API + Supabase
    const idToken = getIdToken();
    fetch('/api/delete-account', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${idToken}` },
    }).then(() => logout());
  }

  function openBillingPortal() {
    window.open(STRIPE_PORTAL, '_blank');
  }

  // ── Active suites check (used by model pages to gate access) ──────────────

  /**
   * Returns the list of suite IDs the current user has active access to.
   * Model pages call this on load to decide whether to show content or gate.
   */
  async function getActiveSuites() {
    try {
      const idToken = getIdToken();
      if (!idToken) return [];
      const claims = decodeJWT(idToken);
      const rows = await _fetchSubscriptions(claims?.sub);
      const openStates = ['trial_active','trial_expiring','paid_monthly','paid_annual','paid_cancelled'];
      return rows
        .filter(r => openStates.includes(r.state))
        .map(r => r.suite);
    } catch(e) {
      return [];
    }
  }

  // ── Public API ────────────────────────────────────────────────────────────
  return {
    signUp,
    login,
    logout,
    handleCallback,
    routeAfterLogin,
    getAccessToken,
    getIdToken,
    getSubscriberState,
    getAllSubscriberStates,
    getActiveSuites,
    startTrial,
    startCheckout,
    changePassword,
    changeEmail,
    deleteAccount,
    openBillingPortal,
  };

})();
