/**
 * CapPlan Auth — Auth0 + Supabase integration
 * Handles authentication, trial management, and subscription state.
 */

const CapPlanAuth = (() => {

  // ── Configuration ──────────────────────────────────────────────────────────
  const AUTH0_DOMAIN   = 'dev-yb8xjb6sdu2b1d4p.us.auth0.com';
  const AUTH0_CLIENT_ID = 'DgM11QuXfGqRVBLMeBdiw6iRVvZrDBAv';
  const REDIRECT_URI   = window.location.origin + '/account/';

  // Supabase — fill in when connecting
  const SUPABASE_URL   = 'https://yutfkcrwxlrlmqmabccv.supabase.co';
  const SUPABASE_ANON  = 'sb_publishable_JS7glls1IXZr2f_x2JCTtg_8PAWbF9T';

  // Stripe — fill in at deploy
  const STRIPE_PORTAL  = 'https://billing.stripe.com/p/login/YOUR_PORTAL_ID';

  // Suite → Stripe Price ID mapping (fill in from Stripe dashboard)
  const PRICE_IDS = {
    business_us:     { monthly: 'price_BUSINESS_US_MONTHLY',   annual: 'price_BUSINESS_US_ANNUAL'   },
    business_intl:   { monthly: 'price_BUSINESS_INTL_MONTHLY', annual: 'price_BUSINESS_INTL_ANNUAL' },
    personal:        { monthly: 'price_PERSONAL_MONTHLY',      annual: 'price_PERSONAL_ANNUAL'      },
    personal_bundle: { annual:  'price_PERSONAL_BUNDLE_ANNUAL' },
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

  // ── Subscriber state ───────────────────────────────────────────────────────

  /**
   * Fetch the subscriber's current state from Supabase.
   * Returns a normalised state object the dashboard and banner consume.
   *
   * Shape:
   * {
   *   state:          'trial_active' | 'trial_expiring' | 'trial_expired' |
   *                   'paid_monthly' | 'paid_annual' |
   *                   'paid_cancelled' | 'paid_lapsed',
   *   email:          string,
   *   suites:         string[],   // ['business_us', 'personal', …]
   *   billing:        'monthly' | 'annual' | null,
   *   trialStartedAt: ISO string | null,
   *   trialEndsAt:    ISO string | null,
   *   renewsAt:       ISO string | null,
   * }
   */
  async function getSubscriberState() {
    const idToken = getIdToken();
    if (!idToken) {
      // Not logged in — redirect to login
      login();
      return new Promise(() => {});
    }

    const claims = decodeJWT(idToken);
    const userId = claims?.sub;
    const email  = claims?.email || '';

    // Fetch user row from Supabase
    const resp = await fetch(
      `${SUPABASE_URL}/rest/v1/users?auth0_id=eq.${encodeURIComponent(userId)}&limit=1`,
      {
        headers: {
          'apikey':        SUPABASE_ANON,
          'Authorization': `Bearer ${SUPABASE_ANON}`,
          'Accept':        'application/json',
        },
      }
    );

    if (!resp.ok) throw new Error('Could not fetch subscription state');
    const rows = await resp.json();
    const row  = rows[0] || null;

    if (!row) {
      // No user record — treat as expired trial
      return { state: 'trial_expired', email, suites: [], billing: null,
               trialStartedAt: null, trialEndsAt: null, renewsAt: null };
    }

    // Derive state from Supabase row
    const now = new Date();
    let state;

    if (row.status === 'trialing') {
      const endsAt = new Date(row.trial_ends_at);
      const daysLeft = Math.ceil((endsAt - now) / 86400000);
      if (daysLeft <= 0)       state = 'trial_expired';
      else if (daysLeft <= 2)  state = 'trial_expiring';
      else                     state = 'trial_active';
    } else if (row.status === 'active') {
      state = row.billing_interval === 'month' ? 'paid_monthly' : 'paid_annual';
    } else if (row.status === 'cancelled') {
      state = new Date(row.current_period_end) > now ? 'paid_cancelled' : 'paid_lapsed';
    } else if (row.status === 'past_due' || row.status === 'unpaid') {
      state = 'paid_lapsed';
    } else {
      state = 'trial_expired';
    }

    return {
      state,
      email,
      suites:         row.suites         || [],
      billing:        row.billing_interval || null,
      trialStartedAt: row.trial_started_at || null,
      trialEndsAt:    row.trial_ends_at    || null,
      renewsAt:       row.current_period_end || null,
    };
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

    // Upsert the trial state into the users table
    await fetch(`${SUPABASE_URL}/rest/v1/users`, {
      method: 'POST',
      headers: {
        'apikey':        SUPABASE_ANON,
        'Authorization': `Bearer ${SUPABASE_ANON}`,
        'Content-Type':  'application/json',
        'Prefer':        'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        auth0_id:         userId,
        suites:           [suiteId],
        status:           'trialing',
        billing_interval: null,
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
      const sub = await getSubscriberState();
      const openStates = ['trial_active','trial_expiring','paid_monthly','paid_annual','paid_cancelled'];
      return openStates.includes(sub.state) ? sub.suites : [];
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
    getAccessToken,
    getIdToken,
    getSubscriberState,
    getActiveSuites,
    startTrial,
    startCheckout,
    changePassword,
    changeEmail,
    deleteAccount,
    openBillingPortal,
  };

})();
