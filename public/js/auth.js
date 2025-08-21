(function(){
  const Auth = {};
  let __initPromise;
  let __navGuard = false;

  function safePath(p){
    try { return (p && p.startsWith('/') && !p.startsWith('//')) ? p : null; } catch { return null; }
  }

  Auth.getRedirectTarget = function(){
    try {
      const params = new URLSearchParams(location.search);
      return safePath(params.get('redirect'));
    } catch { return null; }
  };

  Auth.setPendingReturn = function(path){
    try { sessionStorage.setItem('pendingReturn', JSON.stringify({ path, at: Date.now() })); } catch {}
  };

  Auth.consumePendingReturn = function(){
    try {
      const raw = sessionStorage.getItem('pendingReturn');
      if (!raw) return null;
      const val = JSON.parse(raw);
      sessionStorage.removeItem('pendingReturn');
      return safePath(val && val.path);
    } catch { return null; }
  };

  Auth.init = function(){
    if (__initPromise) return __initPromise;
    __initPromise = (async () => {
      if (window.firebase && firebase.apps && firebase.apps.length) return;
      const res = await fetch('/api/firebase-config');
      if (!res.ok) throw new Error('firebase-config fetch failed');
      const cfg = await res.json();
      if (!window.firebase) throw new Error('Firebase SDK not loaded');
      if (!firebase.apps.length) firebase.initializeApp(cfg);
    })();
    return __initPromise;
  };

  Auth.getToken = async function(timeoutMs){
    const toMs = typeof timeoutMs === 'number' ? timeoutMs : 6000;
    try { await Auth.init(); } catch {}
    if (!(window.firebase && firebase.auth)) return null;
    const u = firebase.auth().currentUser;
    if (u) try { return await u.getIdToken(); } catch { /* ignore */ }
    return await new Promise((resolve) => {
      let settled = false;
      const to = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, toMs);
      const unsub = firebase.auth().onIdTokenChanged(async (user) => {
        if (settled) return;
        if (user) {
          try { const t = await user.getIdToken(); resolve(t); }
          catch { resolve(null); }
        } else {
          resolve(null);
        }
        settled = true; clearTimeout(to); if (typeof unsub === 'function') unsub();
      });
    });
  };

  Auth.requireAuth = async function(opts){
    const options = opts || {};
    const token = await Auth.getToken(options.timeoutMs);
    if (token) return true;
    if (options.redirect === false) return false;
    const back = options.back || (location.pathname + location.search + location.hash);
    const safe = safePath(back) || location.pathname;
    Auth.setPendingReturn(safe);
    const qp = encodeURIComponent(safe);
    location.replace(`/home?redirect=${qp}`);
    return false;
  };

  Auth.postLoginNav = async function(){
    if (__navGuard) return;
    __navGuard = true;
    try {
      const token = await Auth.getToken();
      if (!token) { __navGuard = false; return; }
      const back = Auth.getRedirectTarget();
      if (back && location.pathname !== back) { location.replace(back); return; }
      const pending = Auth.consumePendingReturn();
      if (pending && location.pathname !== pending) { location.replace(pending); return; }
  // No implicit redirect from /home; stay unless there's an explicit return target
    } finally { __navGuard = false; }
  };

  window.Auth = Auth;
})();
