/* Support address: whatever mail app (or none) the visitor has, clicking the address
   also copies it and says so, so it can be pasted into any email. */
(function () {
  var ADDR = 'support@capplan.online';
  var st = document.createElement('style');
  st.textContent = 'a[href^="mailto:' + ADDR + '"]{text-decoration:underline;cursor:pointer}' +
    '#cp-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#17202e;color:#fff;' +
    'font:500 13px/1.4 Inter,system-ui,sans-serif;padding:10px 16px;border-radius:8px;z-index:99999;' +
    'box-shadow:0 4px 16px rgba(0,0,0,.25);max-width:90vw;text-align:center}';
  document.head.appendChild(st);

  function toast(msg) {
    var t = document.getElementById('cp-toast');
    if (!t) { t = document.createElement('div'); t.id = 'cp-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(toast._h);
    toast._h = setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4000);
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href^="mailto:' + ADDR + '"]') : null;
    if (!a) return;
    // Let the mail app open as usual; also copy the address.
    try {
      navigator.clipboard.writeText(ADDR).then(
        function () { toast(ADDR + ' copied. Paste it into any email.'); },
        function () { toast('Our support address is ' + ADDR); });
    } catch (err) { toast('Our support address is ' + ADDR); }
  });
})();
