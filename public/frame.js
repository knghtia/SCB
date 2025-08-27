// Shared frame script for Smart Courier Box
// Creates a top navbar (based on home/register style) and moves existing body content
// into a client view area so pages share a common frame while preserving original layout.
(function(){
  // Small, safe helper: prefer passive:true for non-cancelable scroll listeners when caller
  // doesn't explicitly set passive. This reduces Chromium warnings for third-party libs.
  try {
    let supportsPassive = false;
    window.addEventListener('testPassive', null, Object.defineProperty({}, 'passive', { get: function() { supportsPassive = true; } }));
    if (supportsPassive && EventTarget && EventTarget.prototype && !EventTarget.prototype.__scb_passive_wrapped) {
      const orig = EventTarget.prototype.addEventListener;
      EventTarget.prototype.addEventListener = function(type, listener, options) {
        try {
          if (type === 'wheel' || type === 'touchstart' || type === 'touchmove') {
            // If caller didn't explicitly set passive, attempt to default to passive:true
            // but avoid forcing passive if the listener appears to call preventDefault.
            try {
              const callsPreventDefault = listener && listener.toString && listener.toString().indexOf('preventDefault') !== -1;
              if (options === undefined || typeof options === 'boolean') {
                if (callsPreventDefault) {
                  return orig.call(this, type, listener, options);
                }
                return orig.call(this, type, listener, { passive: true, capture: !!options });
              }
              if (typeof options === 'object' && options.passive === undefined) {
                if (callsPreventDefault) {
                  return orig.call(this, type, listener, options);
                }
                const newOpts = Object.assign({}, options, { passive: true });
                return orig.call(this, type, listener, newOpts);
              }
            } catch (e) {
              // fall through to original call on any error
            }
          }
        } catch(e) {}
        return orig.call(this, type, listener, options);
      };
      EventTarget.prototype.__scb_passive_wrapped = true;
    }
  } catch(e) { /* ignore */ }
  function buildStyle() {
  const css = `
  /* Normalize page background and fonts so all pages share the home frame look */
  body { background: none !important; margin: 0 !important; padding: 0 !important; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif !important; }
  .scb-frame{display:flex;flex-direction:column;min-height:100vh;background:linear-gradient(135deg,#e0f7fa,#80deea);font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif}
  .scb-navbar{background-color:#ffffffee;padding:12px 20px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 2px 6px rgba(0,0,0,0.06);z-index:999}
  .scb-navbar .brand{font-size:20px;color:#007bff;font-weight:700}
  .scb-navbar .scb-nav-links{display:flex;gap:10px;align-items:center}
  .scb-navbar .scb-menu-btn{display:none;background:transparent;border:none;font-size:20px;padding:6px 8px;border-radius:6px;cursor:pointer}
  .scb-navbar .scb-nav-links.mobile-hidden{display:none}
  .scb-navbar .scb-nav-links a{display:inline-block;padding:8px 12px;border-radius:8px;text-decoration:none;color:#007bff;border:1px solid transparent;background:transparent;font-weight:600}
  .scb-navbar .scb-nav-links a:hover{background:#f0f7ff;border-color:#dbeeff}
  .scb-navbar .scb-nav-links a.active{background:#007bff;color:#fff;border-color:#007bff}
  .scb-user-area{display:flex;align-items:center;gap:10px}
  .scb-user-area a{color:#007bff;text-decoration:none;font-weight:600}
  .scb-user-area #scb-signin-btn{border:1px solid #007bff;padding:6px 10px;border-radius:6px;background:#fff}
  .scb-user-area #scb-signin-btn:hover{background:#007bff;color:#fff}
  .scb-user-area #scb-avatar-wrap a{color:green}
  .scb-client-view{flex:1;padding:24px;box-sizing:border-box;max-width:1100px;margin:0 auto;background:transparent}
  /* hide inner page navbars to avoid duplication when appropriate */
  .scb-hidden-inner-navbar{display:none!important}
  /* Responsive: collapse nav links into a menu on small screens */
  @media (max-width:720px){
    .scb-navbar{padding:10px 12px}
    .scb-navbar .scb-nav-links{position:absolute;top:56px;left:12px;right:12px;background:#ffffffee;padding:10px;border-radius:8px;flex-direction:column;gap:6px;box-shadow:0 6px 20px rgba(11,22,45,0.08);display:none}
    .scb-navbar .scb-menu-btn{display:inline-block}
    .scb-navbar.open .scb-nav-links{display:flex}
    .scb-client-view{padding:12px}
  }
  `;
    const s = document.createElement('style'); s.type='text/css'; s.appendChild(document.createTextNode(css));
    document.head.appendChild(s);
  }

  function createNavbar() {
    const nav = document.createElement('div'); nav.className = 'scb-navbar';
    const brand = document.createElement('div'); brand.className = 'brand'; brand.textContent = 'Smart Courier Box';
    const links = document.createElement('div'); links.className = 'scb-nav-links';
    const pages = [
      {label: 'Home', href: '/home'},
      {label: 'Profile', href: '/profile'},
      {label: 'Admin', href: '/admin'},
      {label: 'History', href: '/history'},
      {label: 'Sign Up', href: '/signup'}
    ];
    pages.forEach(p => {
      const a = document.createElement('a'); a.href = p.href; a.textContent = p.label; a.setAttribute('data-scb-link', p.href);
  // close mobile menu when link clicked
  a.addEventListener('click', () => { try { const navRoot = a.closest('.scb-navbar'); if (navRoot) navRoot.classList.remove('open'); } catch(e){} });
  links.appendChild(a);
    });
  nav.appendChild(brand);
    nav.appendChild(links);
  // mobile menu button
  const menuBtn = document.createElement('button'); menuBtn.className = 'scb-menu-btn'; menuBtn.setAttribute('aria-label','Menu'); menuBtn.innerHTML = '☰';
  nav.appendChild(menuBtn);
  // user area (Sign In button or avatar when signed in)
  const userArea = document.createElement('div'); userArea.className = 'scb-user-area'; userArea.id = 'scb-user-area';
  const signInBtn = document.createElement('a'); signInBtn.href = '#'; signInBtn.id = 'scb-signin-btn'; signInBtn.textContent = 'Sign In'; signInBtn.style.cursor = 'pointer';
  const avatarWrap = document.createElement('div'); avatarWrap.id = 'scb-avatar-wrap'; avatarWrap.style.display = 'none';
  avatarWrap.innerHTML = `<a id="scb-profile-link" href="/profile" style="text-decoration:none;color:green">👤 <span id="scb-user-email"></span></a> | <a id="scb-logout-link" href="#">Logout</a>`;
  userArea.appendChild(signInBtn);
  userArea.appendChild(avatarWrap);
  nav.appendChild(userArea);
    return nav;
  }

  function activateCurrentLink() {
    const path = window.location.pathname || '/';
    const anchors = document.querySelectorAll('.scb-nav-links a[data-scb-link]');
    anchors.forEach(a => {
      try { a.classList.remove('active'); if (a.getAttribute('data-scb-link') === path || (path==='/' && a.getAttribute('data-scb-link')==='/home')) a.classList.add('active'); } catch(e){}
    });
  }

  function moveBodyContentToClientView(clientView) {
    // Move all direct children of body except the frame script (this current script)
    const body = document.body;
    // Collect nodes to move
    const nodes = Array.from(body.children).filter(n => {
      if (n.id === 'scb-frame') return false;
      // avoid moving the currently executing script tag if present
      if (n.tagName === 'SCRIPT' && n.src && n.src.indexOf('/frame.js') !== -1) return false;
      return true;
    });
    nodes.forEach(n => clientView.appendChild(n));
  }

  function hideInnerNavbars(clientView) {
    // expanded selector to match common navbar patterns and navigation landmarks
  // Don't hide small page-level `.nav` bars (they are often useful controls); target larger nav landmarks
  const selectors = '.navbar, header, [role="navigation"], #navbar, .site-nav, .topbar, .main-nav';
    // Find nav-like elements that ended up inside the clientView (moved content)
    const inner = Array.from(clientView.querySelectorAll(selectors));
    inner.forEach(n => {
      try {
        // Hide anything clearly intended as a page-level navigation element.
        n.classList.add('scb-hidden-inner-navbar');
      } catch (e) { /* ignore */ }
    });
  }

  function init() {
    try {
      buildStyle();
      const frame = document.createElement('div'); frame.id = 'scb-frame'; frame.className = 'scb-frame';
      const navbar = createNavbar();
      const clientView = document.createElement('main'); clientView.className = 'scb-client-view'; clientView.id = 'scb-client-view';
      frame.appendChild(navbar);
      frame.appendChild(clientView);
      // Insert frame as first child of body
      document.body.insertBefore(frame, document.body.firstChild);
  // Move existing content into clientView
      moveBodyContentToClientView(clientView);
      // Hide duplicate inner navbars if any
      hideInnerNavbars(clientView);
  // Wire up user area: sign in button opens existing login modal if present; avatar shown when auth exists
  try {
    const signInBtn = document.getElementById('scb-signin-btn');
    const avatarWrap = document.getElementById('scb-avatar-wrap');
    const userEmailSpan = document.getElementById('scb-user-email');
    const logoutLink = document.getElementById('scb-logout-link');
    const menuBtnEl = navbar.querySelector('.scb-menu-btn');
    const linksEl = navbar.querySelector('.scb-nav-links');
    if (menuBtnEl && linksEl) {
      menuBtnEl.addEventListener('click', (ev) => { ev.preventDefault(); try { navbar.classList.toggle('open'); } catch(e){} });
    }
    if (signInBtn) signInBtn.addEventListener('click', (ev) => { ev.preventDefault(); try { const m = document.getElementById('loginModal'); if (m) { m.style.display='flex'; const main = document.getElementById('mainContent'); if (main) main.classList.add('blurred'); } else { window.location.href='/register'; } } catch(e){} });
    if (logoutLink) logoutLink.addEventListener('click', (ev) => { ev.preventDefault(); try { if (window.logout) window.logout(); else { try { window.firebase.auth().signOut(); } catch(e){} window.location.replace('/home'); } } catch(e){} });
    // listen for auth state if firebase is present
    (async function watchAuth(){ try { const ok = await window.firebaseReady; if (!ok) return; if (window.firebase && window.firebase.auth) { window.firebase.auth().onAuthStateChanged(u => { try { if (u) { if (userEmailSpan) userEmailSpan.textContent = u.email || u.uid || ''; if (avatarWrap) avatarWrap.style.display='inline-block'; if (signInBtn) signInBtn.style.display='none'; } else { if (avatarWrap) avatarWrap.style.display='none'; if (signInBtn) signInBtn.style.display='inline-block'; } } catch(e){} }); } else { // fallback to localStorage
      const token = localStorage.getItem('authToken'); if (token) { if (avatarWrap) avatarWrap.style.display='inline-block'; if (signInBtn) signInBtn.style.display='none'; } else { if (avatarWrap) avatarWrap.style.display='none'; if (signInBtn) signInBtn.style.display='inline-block'; } } } catch(e){} })();
  } catch(e){}
      activateCurrentLink();
      // Expose small API
      window.SCB_FRAME_READY = true;
    } catch (e) {
      console.error('SCB frame init failed', e);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
