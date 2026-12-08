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

  // Stripe — TODO: replace YOUR_PORTAL_ID with the customer portal ID from
  // Stripe Dashboard → Billing → Customer Portal → Copy portal link
  const STRIPE_PORTAL  = 'https://billing.stripe.com/p/login/YOUR_PORTAL_ID';

  // Suite → Stripe Price ID mapping (test-mode keys — swap for live keys at launch)
  // TODO: add price_PERSONAL_BUNDLE_ANNUAL once the bundle product is created in Stripe
  const PRICE_IDS = {
    business_us:     { monthly: 'price_1UL2ltPnu63aqS4gdLs4kz3w', annual: 'price_1UL2nYPnu63aqS4gXOgVpPz3' },
    business_intl:   { monthly: 'price_1UKhNfPnu63aqS4gZvZ17R2H', annual: 'price_1UKhSRPnu63aqS4g6qEq3TzI' },
    personal:        { monthly: 'price_1UKhUGPnu63aqS4gHy7YIjBj', annual: 'price_1UKhWDPnu63aqS4gukWsbyY4' },
    personal_bundle: { annual:  'price_PERSONAL_BUNDLE_ANNUAL' },  // TODO: fill in
  };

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
   * Fetch raw subscription rows for a user from Supabase.
   * @private
   */
  async function _fetchSubscriptions(userId) {
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(userId)}`,
      {
        headers: {
          'apikey':        SUPABASE_ANON,
          'Authorization': `Bearer ${SUPABASE_ANON}`,
          'Accept':        'application/json',
        },
      }
    );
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
      billing:        row.stripe_price_id
                        ? (row.stripe_price_id.includes('monthly') ? 'monthly' : 'annual')
                        : null,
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
        billing:        row.stripe_price_id
                          ? (row.stripe_price_id.includes('monthly') ? 'monthly' : 'annual')
                          : null,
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
   * Creates a Supabase subscription row (status: trialing).
   * Called after the user has authenticated.
   */
  async function startTrial(suiteId) {
    const idToken = getIdToken();
    if (!idToken) return login();

    const claims = decodeJWT(idToken);
    const userId = claims?.sub;
    const now    = new Date();
    const ends   = new Date(now.getTime() + 14 * 86400000);

    // Upsert the trial row into the subscriptions table
    await fetch(`${SUPABASE_URL}/rest/v1/subscriptions`, {
      method: 'POST',
      headers: {
        'apikey':        SUPABASE_ANON,
        'Authorization': `Bearer ${SUPABASE_ANON}`,
        'Content-Type':  'application/json',
        'Prefer':        'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        user_id:          userId,
        suite:            suiteId,          // 'business' | 'personal'
        state:            'trial_active',
        trial_started_at: now.toISOString(),
        trial_ends_at:    ends.toISOString(),
      }),
    });
  }

  /**
   * Redirect to Stripe Checkout for a paid subscription.
   * Your Cloudflare Worker (capplan-api) creates the Checkout Session
   * and returns the URL.
   */
  async function startCheckout(suiteId, billing) {
    const priceId = PRICE_IDS[suiteId]?.[billing];
    if (!priceId) throw new Error('Unknown suite/billing combination');

    const idToken = getIdToken();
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
