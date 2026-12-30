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
  // Where to go after sign-in, also sent to Auth0 as its state value so it comes back with the sign-in code.
  let _returnState = '';
  let _callbackReturn = '';
  const RETURN_RE = /^\/[A-Za-z0-9_\-\/\.]*(\?edition=(us|intl))?$/;

  function buildAuthorizeURL(params = {}) {
    const base = `https://${AUTH0_DOMAIN}/authorize`;
    const defaults = {
      response_type: 'code',
      client_id:     AUTH0_CLIENT_ID,
      redirect_uri:  REDIRECT_URI,
      scope:         'openid profile email',
    };
    if (_returnState) defaults.state = _returnState;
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
    window.location.replace(buildAuthorizeURL(params));   // replace: the page we left is not a Back-button stop
    // Returns a Promise that never resolves (navigation happens)
    return new Promise(() => {});
  }

  /**
   * Redirect to Auth0 Universal Login (sign-in screen).
   */
  function login(email = '') {
    const params = {};
    if (email) params.login_hint = email;
    // Come back to the page the visitor was on (model lists and model pages), not the account page.
    try {
      const here = window.location.pathname;
      if (!sessionStorage.getItem('cp_return') && /^\/(business|personal)\//.test(here) && here.indexOf('/account/') === -1) {
        sessionStorage.setItem('cp_return', here);
      }
    } catch (e) {}
    window.location.replace(buildAuthorizeURL(params));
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
    const st = params.get('state') || '';
    if (st && RETURN_RE.test(st) && st.indexOf('//') === -1) _callbackReturn = st;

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

    try { localStorage.setItem('cp_returning', '1'); } catch(e) {}

    // Clean the code from the URL
    const clean = window.location.pathname;
    window.history.replaceState({}, '', clean);

    // Finish whatever the visitor chose before signing up (start trial / checkout)
    await _runPending();

    return tokens;
  }

  // True on a browser where someone has signed in before (a plain flag, no personal data).
  function _isReturning() {
    try { return localStorage.getItem('cp_returning') === '1'; } catch(e) { return false; }
  }

  // True in a fresh tab of a browser that has signed in before: the visitor has an account but no session here.
  function isReturningSignedOut() { return !getIdToken() && _isReturning(); }

  // A returning visitor in a fresh tab has no session yet. Don't offer them a trial; offer sign-in.
  function _applyReturning() {
    try {
      if (getIdToken() || !_isReturning()) return;
      const card = document.getElementById('trial-card');
      if (card) {
        const lab = card.querySelector('.trial-label'); if (lab) lab.textContent = 'Welcome back';
        const h = card.querySelector('h3'); if (h) h.textContent = 'Sign in to open your models';
        const pp = card.querySelector('p'); if (pp) pp.textContent = 'You already have a CapPlan account. Sign in to continue where you left off.';
        const bt = card.querySelector('.btn-trial'); if (bt) { bt.textContent = 'Sign in \u2192'; bt.onclick = function () { login(); }; }
        const nt = card.querySelector('.trial-note'); if (nt) nt.textContent = '';
      }
      const ht = document.getElementById('hdr-trial'); if (ht) ht.style.display = 'none';
    } catch(e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _applyReturning);
  else _applyReturning();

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
    // A trial started from an edition page should end on that edition's model list.
    if (!plan.billing) {
      const dest = plan.suiteId === 'business_us'   ? '/business/us/'
                 : plan.suiteId === 'business_intl' ? '/business/international/'
                 : plan.suiteId === 'personal'      ? '/personal/' : null;
      if (dest) { try { sessionStorage.setItem('cp_return', dest); } catch(e) {} }
    }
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

    // Came from an email link (?signin=1): go back to the page they clicked, now signed in.
    let back = null;
    try { back = sessionStorage.getItem('cp_return'); sessionStorage.removeItem('cp_return'); } catch(e) {}
    if (!back) back = _callbackReturn;   // browser storage lost: use the copy Auth0 sent back
    if (back && RETURN_RE.test(back) && back.indexOf('//') === -1) {
      window.location.replace(back);
      return new Promise(() => {});
    }

    const claims = decodeJWT(idToken);
    const userId = claims?.sub;

    const rows = await _fetchSubscriptions(userId);
    // Streams, not rows: Business US and Business International are both the Business stream.
    const suites = Array.from(new Set(rows.map(r => r.suite === 'personal' ? 'personal' : 'business')));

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
  // A Business plan belongs to one edition. 'business' (no edition) means "this person's Business plan":
  // the edition this browser remembers if they have it, else whichever Business row they have.
  const BUSINESS_SUITES = ['business_us', 'business_intl'];
  function _pickRow(rows, suite) {
    if (!suite) return rows[0];
    if (suite !== 'business') return rows.find(r => r.suite === suite);
    const ed = getEdition();
    return (ed && rows.find(r => r.suite === (ed === 'intl' ? 'business_intl' : 'business_us')))
        || rows.find(r => BUSINESS_SUITES.indexOf(r.suite) !== -1);
  }
  function _stateFromRow(row, email) {
    // Map Supabase state column directly — the webhook keeps it current
    // Also recompute trial_expiring dynamically (within 2 days of end)
    let state = row.state;
    if (state === 'trial_active' && row.trial_ends_at) {
      const daysLeft = Math.ceil((new Date(row.trial_ends_at) - new Date()) / 86400000);
      if (daysLeft <= 0)      state = 'trial_expired';
      else if (daysLeft <= 2) state = 'trial_expiring';
    }
    // Grace over: a failed card past its 7 days is a lapsed plan, even if the daily clean-up has not run yet.
    const _g = _graceEnds(row);
    const _graceOver = !!_g && new Date(_g) < new Date();
    if (_graceOver) state = 'paid_lapsed';
    return {
      state,
      email,
      suite:          row.suite,
      billing:        _billingFor(row.stripe_price_id),
      trialStartedAt: row.trial_started_at || null,
      trialEndsAt:    row.trial_ends_at    || null,
      renewsAt:       row.current_period_end || null,
      graceEndsAt:    _graceOver ? null : _g,
      failedPayment:  !!row.payment_failed_at,
      endedAt:        row.payment_failed_at ? _graceEnds({ payment_failed_at: row.payment_failed_at, state: 'paid_monthly' }) : (row.current_period_end || null),
    };
  }

  // A failed card keeps access for 7 days. Returns the date the grace ends, or null when there is no failed charge.
  const GRACE_DAYS = 7;
  function _graceEnds(row) {
    if (!row || !row.payment_failed_at) return null;
    if (row.state !== 'paid_monthly' && row.state !== 'paid_annual') return null;
    return new Date(new Date(row.payment_failed_at).getTime() + GRACE_DAYS * 86400000).toISOString();
  }
  function _fmtDate(iso) {
    try { return new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }); } catch (e) { return ''; }
  }
  // The text of the Update card notice, or '' when nothing is wrong. Used by the account pages.
  function paymentNoticeHtml(sub) {
    if (!sub || !sub.graceEndsAt) return '';
    return '<div style="background:#fff7e6;border:1px solid #f0c36d;border-radius:8px;padding:14px 18px;color:#5a3d00;font-size:14px;line-height:1.5;">'
      + '<strong>Your last payment did not go through.</strong> Update your card by ' + _fmtDate(sub.graceEndsAt)
      + ' to keep your access. '
      + '<a href="#" onclick="CapPlanAuth.openBillingPortal();return false;" style="color:#1B3F6E;font-weight:600;">Update card &rarr;</a></div>';
  }
  // A slim bar across the top of a model page.
  function _showPaymentBar(graceEndsAt) {
    try {
      if (document.getElementById('cp-pay-bar')) return;
      const bar = document.createElement('div');
      bar.id = 'cp-pay-bar';
      bar.style.cssText = 'background:#fff7e6;border-bottom:1px solid #f0c36d;color:#5a3d00;font:14px/1.4 Inter,system-ui,sans-serif;padding:10px 16px;text-align:center;';
      bar.innerHTML = '<strong>Your last payment did not go through.</strong> Update your card by ' + _fmtDate(graceEndsAt)
        + ' to keep your access. <a href="#" style="color:#1B3F6E;font-weight:600;">Update card &rarr;</a>';
      bar.querySelector('a').onclick = function (e) { e.preventDefault(); openBillingPortal(); };
      document.body.insertBefore(bar, document.body.firstChild);
    } catch (e) {}
  }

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
    const row  = _pickRow(rows, suite);

    if (!row) {
      return { state: 'trial_expired', email, suite: suite || null,
               billing: null, trialStartedAt: null, trialEndsAt: null, renewsAt: null };
    }
    return _stateFromRow(row, email);
  }

  /**
   * Fetch states for all of a user's suites at once (used by the hub page).
   * Returns an object keyed by suite: { business_us: {...}, business_intl: {...}, personal: {...} }
   * (only the suites the person has a row for).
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
      const _g = _graceEnds(row);
      const _graceOver = !!_g && new Date(_g) < new Date();
      if (_graceOver) state = 'paid_lapsed';
      result[row.suite] = {
        state,
        email,
        suite:          row.suite,
        billing:        _billingFor(row.stripe_price_id),
        trialStartedAt: row.trial_started_at   || null,
        trialEndsAt:    row.trial_ends_at       || null,
        renewsAt:       row.current_period_end  || null,
        graceEndsAt:    _graceOver ? null : _g,
        failedPayment:  !!row.payment_failed_at,
        endedAt:        row.payment_failed_at ? _graceEnds({ payment_failed_at: row.payment_failed_at, state: 'paid_monthly' }) : (row.current_period_end || null),
      };
    }
    return result;
  }


  // ── Edition memory (US / International) ────────────────────────────────────
  // The database stores only suite = 'business'; the edition is remembered in
  // this browser so "Models" can go straight to the right model list.
  // Not sensitive, so localStorage is fine (tokens stay in sessionStorage).

  function _setEdition(ed) {
    if (ed !== 'us' && ed !== 'intl') return;
    let changed = true;
    try { changed = localStorage.getItem('cp_edition') !== ed; localStorage.setItem('cp_edition', ed); } catch(e) {}
    if (changed) _pushEdition(ed);
  }
  // Save the choice on the account so it follows the subscriber to other devices (best effort).
  async function _pushEdition(ed) {
    try {
      const t = getIdToken();
      if (!t) return;
      await fetch('/api/edition', { method: 'POST',
        headers: { 'Authorization': 'Bearer ' + t, 'Content-Type': 'application/json' },
        body: JSON.stringify({ edition: ed }) });
    } catch(e) {}
  }
  /**
   * Keep this browser and the account in step. Signed in:
   *  - this browser knows the edition but the account does not (or differs) → save it to the account;
   *  - this browser has no local choice → take the one saved on the account.
   * Resolves to the edition or null.
   */
  async function syncEdition() {
    try {
      const have = getEdition();
      const t = getIdToken();
      if (!t) return have;
      let saved = null;
      try {
        const r = await fetch('/api/edition', { headers: { 'Authorization': 'Bearer ' + t } });
        if (r.ok) { const d = await r.json(); if (d && (d.edition === 'us' || d.edition === 'intl')) saved = d.edition; }
      } catch(e) {}
      if (have) {
        if (saved !== have) await _pushEdition(have);
        return have;
      }
      if (saved) { try { localStorage.setItem('cp_edition', saved); } catch(e) {} return saved; }
    } catch(e) {}
    return null;
  }
  function getEdition() {
    try {
      const v = localStorage.getItem('cp_edition');
      return (v === 'us' || v === 'intl') ? v : null;
    } catch(e) { return null; }
  }
  function _editionFromSuiteId(suiteId) {
    if (suiteId === 'business_us')   return 'us';
    if (suiteId === 'business_intl') return 'intl';
    return null;
  }
  // Remember the edition whenever the visitor is on one of its pages
  (function () {
    const p = window.location.pathname;
    if (p.indexOf('/business/us/') !== -1)            _setEdition('us');
    else if (p.indexOf('/business/international/') !== -1) _setEdition('intl');
    else return;
    // On an edition page, signed in: make sure the account remembers the choice (new devices, fresh windows).
    window.addEventListener('load', function () { try { if (getIdToken()) syncEdition(); } catch(e) {} });
  })();

  /** Suite id to use for Business checkout: the remembered edition, else US. */
  function businessSuiteId() { return getEdition() === 'intl' ? 'business_intl' : 'business_us'; }

  /** Where "Models" should go for a suite ('business' | 'personal'). */
  function suiteHome(suite) {
    if (suite === 'personal') return '/personal/';
    if (suite === 'business_us')   return '/business/us/';
    if (suite === 'business_intl') return '/business/international/';
    const ed = getEdition();
    if (ed === 'us')   return '/business/us/';
    if (ed === 'intl') return '/business/international/';
    return '/business/';   // edition not known yet: let them choose
  }

  // ── Model page gate ────────────────────────────────────────────────────────

  const FREE_MODEL_IDS = ['us_model1', 'model1', 'personal1'];

  function _modelInfo(modelId) {
    if (/^personal/.test(modelId))  return { suite: 'personal', navId: 'personal',      label: 'Personal' };
    if (/^us_model/.test(modelId))  return { suite: 'business_us',   navId: 'business_us',   label: 'Business — US Edition' };
    return                                 { suite: 'business_intl', navId: 'business_intl', label: 'Business — International Edition' };
  }

  function _showGate(info, heading, body, canSubscribe) {
    if (document.getElementById('cp-gate')) return;
    const color = info.suite === 'personal' ? '#2E7D52' : '#1B3F6E';
    const home  = suiteHome(info.suite);
    const wrap  = document.createElement('div');
    wrap.id = 'cp-gate';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.72);display:flex;align-items:center;justify-content:center;padding:20px;font-family:Inter,system-ui,sans-serif';
    wrap.innerHTML =
      '<div style="background:#fff;border-radius:14px;max-width:440px;width:100%;padding:32px;text-align:center">' +
      '<div style="font-family:\'Playfair Display\',Georgia,serif;font-size:22px;color:' + color + ';margin-bottom:10px"></div>' +
      '<div style="font-size:14px;color:#4A5568;line-height:1.6;margin-bottom:22px"></div>' +
      (canSubscribe ? '<button id="cp-gate-sub" style="width:100%;background:' + color + ';color:#fff;border:0;border-radius:8px;padding:13px;font-size:14px;font-weight:700;cursor:pointer;margin-bottom:10px">Subscribe</button>' : '') +
      '<a id="cp-gate-back" style="display:block;font-size:13px;color:' + color + ';text-decoration:none;font-weight:600">Back to models</a>' +
      '</div>';
    wrap.children[0].children[0].textContent = heading;
    wrap.children[0].children[1].textContent = body;
    document.body.appendChild(wrap);
    wrap.querySelector('#cp-gate-back').href = home;
    const btn = wrap.querySelector('#cp-gate-sub');
    if (btn) btn.onclick = function () {
      startCheckout(info.suite === 'personal' ? 'personal' : info.navId, 'monthly');
    };
  }

  /** Friendly name for page headers: given name, else the part of the email before @. */
  function getDisplayName() {
    try {
      const c = decodeJWT(getIdToken()) || {};
      return c.given_name || c.name && c.name.split(' ')[0] || (c.email ? c.email.split('@')[0] : '');
    } catch (e) { return ''; }
  }

  /**
   * Called by every model page. Resolves true when the model may be used,
   * false when a sign-in redirect or a subscribe prompt is shown instead.
   */
  async function init(modelId) {
    const info = _modelInfo(modelId);
    const free = FREE_MODEL_IDS.indexOf(modelId) !== -1;
    const idToken = getIdToken();

    function nav(active, trialEndsAt, paid) {
      try { if (window.CapPlanNav) window.CapPlanNav.inject(active ? [info.navId] : [], trialEndsAt || null, !!paid); } catch(e) {}
    }

    if (!idToken) {
      nav(false);
      if (free) return true;
      login();
      return false;
    }

    let row = null;
    let hasOtherEdition = false;
    try {
      const rows = await _fetchSubscriptions();
      row = rows.find(r => r.suite === info.suite) || null;
      hasOtherEdition = BUSINESS_SUITES.indexOf(info.suite) !== -1
        && rows.some(r => BUSINESS_SUITES.indexOf(r.suite) !== -1 && r.suite !== info.suite);
    } catch (e) {
      if (free) { nav(false); return true; }
      nav(false);
      _showGate(info, 'We could not check your access',
        'Please check your connection and reload this page. If it keeps happening, sign in again from the account page.', false);
      return false;
    }

    let open = false;
    if (row) {
      if (['paid_monthly','paid_annual','paid_cancelled'].indexOf(row.state) !== -1) {
        const grace = _graceEnds(row);
        open = !(grace && new Date(grace) < new Date());   // a failed card keeps access for the grace period
        if (open && grace) _showPaymentBar(grace);
      } else if (row.state === 'trial_active' || row.state === 'trial_expiring') {
        open = !row.trial_ends_at || new Date(row.trial_ends_at) > new Date();
      }
    }

    const isTrial = !!row && (row.state === 'trial_active' || row.state === 'trial_expiring');
    nav(open, isTrial ? row.trial_ends_at : null, !isTrial);
    if (open || free) return true;

    const trialOver = !!row && row.state.indexOf('trial') === 0;
    if (!row && hasOtherEdition) {
      // They have the OTHER Business edition: a plan covers one edition, so this one is a separate subscription.
      _showGate(info, 'Subscribe to open this edition',
        'Your CapPlan Business plan covers the other edition. The ' + info.label + ' is a separate subscription. The first model stays free.',
        true);
      return false;
    }
    const modelCount = info.suite === 'personal' ? '9' : '13';
    // A paid plan that has ended (cancelled, or a failed card past its grace) is not offered a trial.
    const planEnded = !!row && (row.state === 'paid_lapsed' || (!!_graceEnds(row) && new Date(_graceEnds(row)) < new Date()));
    if (planEnded) {
      _showGate(info, 'Your subscription has ended',
        'Subscribe again to open all ' + modelCount + ' models. The first model stays free. Anything you saved stays in this browser on this device, and opens again when you subscribe.',
        true);
      return false;
    }
    _showGate(info,
      trialOver ? 'Your free trial has ended' : 'Subscribe to open this model',
      trialOver
        ? 'Your free trial has ended. Subscribe to keep using all ' + modelCount + ' models. The first model stays free. Anything you saved stays in this browser on this device, and opens again when you subscribe.'
        : 'This model is part of the ' + info.label + ' subscription. Start a free trial from your account page or subscribe now.',
      true);
    return false;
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
    _setEdition(_editionFromSuiteId(suiteId));
    const idToken = getIdToken();
    if (!idToken) {
      _setPending({ suiteId });
      // Someone who has signed in on this browser before already has an account: send them to
      // sign in, not to a second sign-up. (If this suite has no trial yet it starts after sign-in.)
      if (_isReturning()) return login(email);
      return signUp(email);   // returns to /account/, where handleCallback finishes the job
    }

    // A person whose trial or plan has already ended cannot start another trial: send them to Subscribe.
    try {
      const _st = await getSubscriberState(suiteId);
      if (_st && (_st.state === 'trial_expired' || _st.state === 'paid_lapsed')) {
        const ed0 = _editionFromSuiteId(suiteId);
        window.location.href = '/subscribe.html?suite=' + (suiteId === 'personal' ? 'personal' : 'business') + (ed0 ? '&edition=' + ed0 : '');
        return new Promise(() => {});
      }
    } catch (e) { /* fall through to the normal start */ }

    const resp = await fetch('/api/email/welcome', {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${idToken}`,
      },
      body: JSON.stringify({ suite: suiteId }),
    });
    if (!resp.ok) throw new Error('Could not start your trial. Please try again.');
    const result = await resp.json();
    // One free trial per person per stream: someone already trialling (or subscribed to) the other Business
    // edition goes to the Subscribe page for this one instead.
    if (result && result.reason === 'other_edition_exists') {
      const ed = _editionFromSuiteId(suiteId);
      window.location.href = '/subscribe.html?suite=business&edition=' + (ed || '') + '&note=second-edition';
      return new Promise(() => {});
    }
    return result;
  }

  /**
   * Redirect to Stripe Checkout for a paid subscription.
   * Your Cloudflare Worker (capplan-api) creates the Checkout Session
   * and returns the URL.
   */
  async function startCheckout(suiteId, billing, email = '') {
    _setEdition(_editionFromSuiteId(suiteId));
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

  /** For people who already have an account (e.g. arriving from an email): sign in, then go straight to checkout. */
  async function checkoutExisting(suiteId, billing) {
    if (getIdToken()) return startCheckout(suiteId, billing);
    _setEdition(_editionFromSuiteId(suiteId));
    _setPending({ suiteId, billing });
    return login();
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

  // Resume a plan that was cancelled but still has paid days left. Resolves {ok, renewsAt} or throws a readable message.
  async function resumeSubscription(suite) {
    const t = getIdToken();
    if (!t) { login(); return new Promise(() => {}); }
    const r = await fetch('/api/billing-portal', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + t, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resume', suite }),
    });
    let d = {};
    try { d = await r.json(); } catch (e) {}
    if (!r.ok || !d.ok) throw new Error((d && d.error) || 'Could not resume your subscription. Please try again.');
    return d;
  }

  async function openBillingPortal() {
    // Ask the server for a portal session for this subscriber, so they land straight in their portal.
    // If that is not possible, fall back to Stripe's own login page.
    try {
      const t = getIdToken();
      if (t) {
        const r = await fetch('/api/billing-portal', { method: 'POST', headers: { 'Authorization': 'Bearer ' + t } });
        if (r.ok) {
          const d = await r.json();
          if (d && d.url) { window.location.href = d.url; return; }
        }
      }
    } catch (e) { /* fall through to the login page */ }
    window.open(STRIPE_PORTAL, '_blank');
  }

  // ── Active suites check (used by model pages to gate access) ──────────────

  /**
   * Returns the list of suite IDs the current user has active access to.
   * Model pages call this on load to decide whether to show content or gate.
   */
  // Someone signed in who has no open plan (for example an ended trial) still sees who they are signed in as,
  // with My account and Sign out, not Sign in and Start free trial.
  function showSignedInHeader() {
    try {
      const t = getIdToken(); if (!t) return;
      const c = decodeJWT(t) || {};
      document.querySelectorAll('.hdr-signin, .hdr-trial').forEach(el => { el.style.display = 'none'; });
      const m = document.querySelector('.hdr-member');
      if (m) {
        m.style.display = 'flex';
        const n = m.querySelector('.hdr-member-name, .hdr-mname');
        if (n && !n.textContent) n.textContent = c.email || '';
      }
    } catch (e) {}
  }

  async function getActiveSuites() {
    try {
      const idToken = getIdToken();
      if (!idToken) return [];
      const claims = decodeJWT(idToken);
      const rows = await _fetchSubscriptions(claims?.sub);
      const openStates = ['trial_active','trial_expiring','paid_monthly','paid_annual','paid_cancelled'];
      const out = [];
      // Use the state worked out from the dates: an expired trial or a failed card past its grace is no longer open.
      rows.filter(r => openStates.includes(_stateFromRow(r).state)).forEach(r => {
        out.push(r.suite);
        // Business pages that are not edition-specific (Ask Bob, Deep Background) ask for plain 'business':
        // any Business edition qualifies.
        if (BUSINESS_SUITES.indexOf(r.suite) !== -1 && out.indexOf('business') === -1) out.push('business');
      });
      return out;
    } catch(e) {
      return [];
    }
  }

  // Email links use ?signin=1: a new tab has no session, so sign the person in first
  // (Auth0 skips the password if they are still signed in there), then return to this page.
  (function () {
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.get('signin') === '1' && !q.get('code') && !getIdToken()) {
        // Keep the edition (?edition=us|intl) so a Business email lands on the right edition's tab.
        const ed = q.get('edition');
        sessionStorage.setItem('cp_return', window.location.pathname + (ed === 'us' || ed === 'intl' ? '?edition=' + ed : ''));
        _returnState = window.location.pathname + (ed === 'us' || ed === 'intl' ? '?edition=' + ed : '');
        // Hide the page while the sign-in redirect starts, so the models list does not flash first.
        document.documentElement.style.visibility = 'hidden';
        setTimeout(function () { document.documentElement.style.visibility = ''; }, 6000);
        login();
      }
    } catch (e) {}
  })();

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
    showSignedInHeader,
    isReturningSignedOut,
    paymentNoticeHtml,
    init,
    getDisplayName,
    getEdition,
    syncEdition,
    suiteHome,
    businessSuiteId,
    startTrial,
    startCheckout,
    checkoutExisting,
    changePassword,
    changeEmail,
    deleteAccount,
    openBillingPortal,
    resumeSubscription,
    openPortal: openBillingPortal,
  };

})();
