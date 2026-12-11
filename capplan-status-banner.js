/**
 * CapPlan Status Banner
 * Drop <div id="cpStatusBanner"></div> immediately after <header> in any
 * authenticated index page, then load this script. It reads subscriber state
 * from CapPlanAuth and injects the right banner automatically.
 *
 * Usage:
 *   <div id="cpStatusBanner"></div>
 *   <script src="/capplan-status-banner.js"></script>
 */
(function() {
  var ACCOUNT_URL = '/account/';

  var STYLES = `
    #cpStatusBanner { font-family: 'Inter', system-ui, sans-serif; }
    .cpb-wrap {
      display: flex; align-items: center; justify-content: space-between;
      padding: 9px 20px; font-size: 13px; gap: 12px; flex-wrap: wrap;
      border-bottom: 1px solid rgba(0,0,0,0.08);
    }
    .cpb-wrap.cpb-trial     { background: #FFFBEB; color: #92400E; }
    .cpb-wrap.cpb-warn      { background: #FEF3C7; color: #92400E; }
    .cpb-wrap.cpb-urgent    { background: #FEF2F2; color: #991B1B; }
    .cpb-wrap.cpb-expired   { background: #FEF2F2; color: #991B1B; }
    .cpb-wrap.cpb-lapsed    { background: #FEF2F2; color: #991B1B; }
    .cpb-wrap.cpb-cancelled { background: #FFF7ED; color: #9A3412; }
    .cpb-wrap.cpb-paid      { display: none; }
    .cpb-left  { display: flex; align-items: center; gap: 8px; font-weight: 500; }
    .cpb-icon  { font-size: 15px; flex-shrink: 0; }
    .cpb-right { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
    .cpb-btn {
      padding: 5px 13px; border-radius: 6px; font-size: 12px; font-weight: 700;
      border: none; cursor: pointer; white-space: nowrap; font-family: inherit;
      text-decoration: none; display: inline-block;
    }
    .cpb-wrap.cpb-trial  .cpb-btn,
    .cpb-wrap.cpb-warn   .cpb-btn { background: #92400E; color: #fff; }
    .cpb-wrap.cpb-urgent .cpb-btn,
    .cpb-wrap.cpb-expired .cpb-btn,
    .cpb-wrap.cpb-lapsed .cpb-btn { background: #991B1B; color: #fff; }
    .cpb-wrap.cpb-cancelled .cpb-btn { background: #9A3412; color: #fff; }
    .cpb-account { font-size: 12px; opacity: 0.7; text-decoration: underline; cursor: pointer; }
  `;

  function inject(state, daysLeft, renewsAt) {
    var el = document.getElementById('cpStatusBanner');
    if (!el) return;

    // Inject styles once
    if (!document.getElementById('cpbStyles')) {
      var style = document.createElement('style');
      style.id = 'cpbStyles';
      style.textContent = STYLES;
      document.head.appendChild(style);
    }

    var cls, icon, msg, btnLabel, btnAction;
    var showBtn = true;
    var fmt = function(iso) {
      return iso ? new Date(iso).toLocaleDateString('en-US',{month:'short',day:'numeric'}) : '';
    };

    switch (state) {
      case 'trial_active':
        cls = daysLeft <= 2 ? 'cpb-urgent' : daysLeft <= 7 ? 'cpb-warn' : 'cpb-trial';
        icon = '⏳';
        msg = daysLeft + ' day' + (daysLeft===1?'':'s') + ' left in your free trial.';
        btnLabel = 'Upgrade now →';
        btnAction = ACCOUNT_URL;
        break;
      case 'trial_expiring':
        cls = 'cpb-urgent';
        icon = '⚠️';
        msg = 'Your trial ends in ' + daysLeft + ' day' + (daysLeft===1?'':'s') + '. Upgrade to keep access.';
        btnLabel = 'Upgrade now →';
        btnAction = ACCOUNT_URL;
        break;
      case 'trial_expired':
        cls = 'cpb-expired';
        icon = '🔒';
        msg = 'Your trial has ended. Only the free model is available.';
        btnLabel = 'Restore access →';
        btnAction = ACCOUNT_URL;
        break;
      case 'paid_cancelled':
        cls = 'cpb-cancelled';
        icon = '📅';
        msg = 'Your subscription ends ' + fmt(renewsAt) + '.';
        btnLabel = 'Resubscribe →';
        btnAction = ACCOUNT_URL;
        break;
      case 'paid_lapsed':
        cls = 'cpb-lapsed';
        icon = '⚠️';
        msg = 'Payment issue — only the free model is available.';
        btnLabel = 'Fix billing →';
        btnAction = ACCOUNT_URL;
        break;
      case 'paid_monthly':
      case 'paid_annual':
      default:
        cls = 'cpb-paid'; // hidden
        showBtn = false;
        icon = '';
        msg = '';
        break;
    }

    var btnHtml = showBtn
      ? '<a class="cpb-btn" href="' + btnAction + '">' + btnLabel + '</a>' +
        '<a class="cpb-account" href="' + ACCOUNT_URL + '">My account</a>'
      : '';

    el.innerHTML =
      '<div class="cpb-wrap ' + cls + '">' +
        '<div class="cpb-left">' +
          (icon ? '<span class="cpb-icon">' + icon + '</span>' : '') +
          '<span>' + msg + '</span>' +
        '</div>' +
        '<div class="cpb-right">' + btnHtml + '</div>' +
      '</div>';
  }

  // Boot
  async function boot() {
    try {
      // Public pages: only signed-in visitors get a banner (never bounce a visitor to login)
      if (typeof CapPlanAuth !== 'undefined' && CapPlanAuth.getIdToken()) {
        var sub = await CapPlanAuth.getSubscriberState();
        var daysLeft = sub.trialEndsAt
          ? Math.max(0, Math.ceil((new Date(sub.trialEndsAt) - new Date()) / 86400000))
          : 0;
        inject(sub.state, daysLeft, sub.renewsAt);
      }
    } catch(e) {
      // Fail silently — banner is non-critical
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
