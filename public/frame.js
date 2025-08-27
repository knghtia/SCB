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
  @media (max-width:720px){
    .scb-navbar{padding:10px 12px}
    .scb-client-view{padding:12px}
  }
  `;
    const s = document.createElement('style'); s.type='text/css'; s.appendChild(document.createTextNode(css));
    document.head.appendChild(s);
  }

  function createNavbar() {
    const nav = document.createElement('nav'); nav.className = 'navbar navbar-expand-lg navbar-light bg-white scb-navbar';
    const container = document.createElement('div'); container.className = 'container-fluid';
    const brand = document.createElement('a'); brand.className = 'navbar-brand brand'; brand.href = '/home'; brand.textContent = 'Smart Courier Box';

    // Toggler for Bootstrap collapse (keep scb-menu-btn class for compatibility)
    const tgl = document.createElement('button');
    tgl.className = 'navbar-toggler scb-menu-btn';
    tgl.type = 'button';
    tgl.setAttribute('data-bs-toggle', 'collapse');
    const collapseId = 'scbNavbarCollapse';
    tgl.setAttribute('data-bs-target', '#' + collapseId);
    tgl.setAttribute('aria-controls', collapseId);
    tgl.setAttribute('aria-expanded', 'false');
    tgl.setAttribute('aria-label', 'Toggle navigation');
    tgl.innerHTML = '<span class="navbar-toggler-icon"></span>';

    const collapse = document.createElement('div'); collapse.className = 'collapse navbar-collapse scb-nav-links'; collapse.id = collapseId;
    const ul = document.createElement('ul'); ul.className = 'navbar-nav me-auto mb-2 mb-lg-0';
    const pages = [
      {label: 'Home', href: '/home'},
      {label: 'Profile', href: '/profile'},
      {label: 'Admin', href: '/admin'},
      {label: 'History', href: '/history'},
      {label: 'Sign Up', href: '/signup'}
    ];
    pages.forEach(p => {
      const li = document.createElement('li'); li.className = 'nav-item';
      const a = document.createElement('a'); a.className = 'nav-link'; a.href = p.href; a.textContent = p.label; a.setAttribute('data-scb-link', p.href);
      // let bootstrap handle collapse; also close any custom open state
      a.addEventListener('click', () => { try { const navRoot = a.closest('.scb-navbar'); if (navRoot) navRoot.classList.remove('open'); } catch(e){} });
      li.appendChild(a);
      ul.appendChild(li);
    });
    collapse.appendChild(ul);

    // user area (Sign In button or avatar when signed in)
    const userArea = document.createElement('div'); userArea.className = 'd-flex align-items-center'; userArea.id = 'scb-user-area';
    const signInBtn = document.createElement('a'); signInBtn.href = '#'; signInBtn.id = 'scb-signin-btn'; signInBtn.className = 'btn btn-outline-primary me-2'; signInBtn.textContent = 'Sign In';
    const avatarWrap = document.createElement('div'); avatarWrap.id = 'scb-avatar-wrap'; avatarWrap.style.display = 'none';
    avatarWrap.innerHTML = `<a id="scb-profile-link" href="/profile" class="me-2" style="text-decoration:none;color:green">👤 <span id="scb-user-email"></span></a> <a id="scb-logout-link" href="#" class="btn btn-link">Logout</a>`;
    userArea.appendChild(signInBtn);
    userArea.appendChild(avatarWrap);

    container.appendChild(brand);
    container.appendChild(tgl);
    container.appendChild(collapse);
    container.appendChild(userArea);
    nav.appendChild(container);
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
      // don't move floating modals/backdrops or other elements explicitly marked to stay at body-level
      try { if (n.hasAttribute && n.hasAttribute('data-scb-modal')) return false; } catch(e) {}
      try { if (n.classList && n.classList.contains && n.classList.contains('scb-floating-modal')) return false; } catch(e) {}
      return true;
    });
    // If the page already defines a #mainContent, prefer to use it. Otherwise create one.
    let main = nodes.find(n => n.id === 'mainContent');
    if (main) {
      // append the existing mainContent element to the clientView first
      clientView.appendChild(main);
      // move any other nodes (except the main element) into the main element so page content
      // becomes direct children of #mainContent for consistent behavior
      nodes.forEach(n => { if (n !== main) try { main.appendChild(n); } catch(e){} });
    } else {
      // create a standardized main content container and move all nodes into it
      try {
        main = document.createElement('div');
        main.id = 'mainContent';
        main.className = 'main-content';
        clientView.appendChild(main);
        nodes.forEach(n => { try { main.appendChild(n); } catch(e){} });
      } catch (e) {
        // fallback: if anything goes wrong, append nodes directly to clientView
        nodes.forEach(n => clientView.appendChild(n));
      }
    }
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
  // Move floating modals/backdrops (marked or detected) into a shared container appended to body
  try { relocateModalsToSharedContainer(); } catch(e) {}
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
    if (signInBtn) signInBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      try {
        const m = document.getElementById('loginModal');
        const main = document.getElementById('mainContent');
        if (m) {
          // If Bootstrap Modal API is available prefer it
          try {
              if (window.bootstrap && window.bootstrap.Modal) {
                const modal = new window.bootstrap.Modal(m);
                modal.show();
                // add blurred class to page children except the modal itself
                try { blurChildrenExceptModal(main, m); } catch(e){}
                // Remove blur when modal hides via Bootstrap event
                try {
                  const onHidden = () => { try { unblurModalTargets(); } catch(e){} };
                  m.addEventListener('hidden.bs.modal', onHidden, { once: true });
                } catch (e) { /* ignore */ }
                // Also install a MutationObserver fallback in case pages remove display directly
                try {
                  const obs = new MutationObserver(() => {
                    try {
                      const cs = window.getComputedStyle(m);
                      if (cs && (cs.display === 'none' || !m.classList.contains('show'))) {
                        try { unblurModalTargets(); } catch(e){}
                        obs.disconnect();
                      }
                    } catch (e) { /* ignore */ }
                  });
                  obs.observe(m, { attributes: true, attributeFilter: ['style', 'class'] });
                } catch (e) { /* ignore */ }
                return;
              }
          } catch (be) { /* fallback below */ }
          // fallback to older display style used by pages
    m.style.display = 'flex';
    try { blurChildrenExceptModal(main, m); } catch(e){}
          // fallback observer: remove blur when modal is hidden by style changes
          try {
            const obs2 = new MutationObserver(() => {
              try {
                const cs = window.getComputedStyle(m);
                if (cs && cs.display === 'none') {
      try { unblurModalTargets(); } catch(e){}
      obs2.disconnect();
                }
              } catch (e) {}
            });
            obs2.observe(m, { attributes: true, attributeFilter: ['style'] });
          } catch (e) { /* ignore */ }
          return;
        }
        // no modal present: redirect to register page
        window.location.href = '/register';
      } catch (e) { /* ignore */ }
    });
    if (logoutLink) logoutLink.addEventListener('click', (ev) => { ev.preventDefault(); try { if (window.logout) window.logout(); else { try { window.firebase.auth().signOut(); } catch(e){} window.location.replace('/home'); } } catch(e){} });
    // listen for auth state if firebase is present
    (async function watchAuth(){ try { const ok = await window.firebaseReady; if (!ok) return; if (window.firebase && window.firebase.auth) { window.firebase.auth().onAuthStateChanged(u => { try { if (u) { if (userEmailSpan) userEmailSpan.textContent = u.email || u.uid || ''; if (avatarWrap) avatarWrap.style.display='inline-block'; if (signInBtn) signInBtn.style.display='none'; // cleanup any modal artifacts left behind after sign-in
                  try { cleanModalArtifacts(); } catch(e){}
                } else { if (avatarWrap) avatarWrap.style.display='none'; if (signInBtn) signInBtn.style.display='inline-block'; } } catch(e){} }); } else { // fallback to localStorage
      const token = localStorage.getItem('authToken'); if (token) { if (avatarWrap) avatarWrap.style.display='inline-block'; if (signInBtn) signInBtn.style.display='none'; try { cleanModalArtifacts(); } catch(e){} } else { if (avatarWrap) avatarWrap.style.display='none'; if (signInBtn) signInBtn.style.display='inline-block'; } } } catch(e){} })();
    // Helper: clean up any leftover modal artifacts (backdrop, body.modal-open)
    function cleanModalArtifacts() {
      try {
        // remove Bootstrap modal-open class on body
        document.body.classList.remove('modal-open');
        // remove any leftover modal-backdrop elements
        const backdrops = Array.from(document.querySelectorAll('.modal-backdrop'));
        backdrops.forEach(b => { try { b.parentNode && b.parentNode.removeChild(b); } catch(e){} });
        // remove our blurred class from common page containers
        const candidates = [];
        candidates.push(document.getElementById('mainContent'));
        candidates.push(document.getElementById('scb-client-view'));
        const scbContainer = document.querySelector('.scb-container'); if (scbContainer) candidates.push(scbContainer);
        const mainContentClass = document.querySelector('.main-content'); if (mainContentClass) candidates.push(mainContentClass);
        candidates.forEach(el => { try { if (el && el.classList && el.classList.contains('blurred')) el.classList.remove('blurred'); } catch(e){} });
          // Also remove any per-element blur markers added when showing modals
          try {
            const marked = Array.from(document.querySelectorAll('.scb-blurred-by-modal'));
            marked.forEach(el => { try { el.classList.remove('scb-blurred-by-modal'); el.classList.remove('blurred'); } catch(e){} });
          } catch (e) { /* ignore */ }
      } catch (e) { /* ignore */ }
    }

      // Add blur to children of a container except the modal element itself so the dialog remains sharp
      function blurChildrenExceptModal(container, modalEl) {
        try {
          if (!container) return;
          const children = Array.from(container.children || []);
          children.forEach(ch => {
            if (ch === modalEl) return;
            try { ch.classList.add('scb-blurred-by-modal'); ch.classList.add('blurred'); } catch(e){}
          });
        } catch (e) { /* ignore */ }
      }

      function unblurModalTargets() {
        try {
          const marked = Array.from(document.querySelectorAll('.scb-blurred-by-modal'));
          marked.forEach(el => { try { el.classList.remove('scb-blurred-by-modal'); el.classList.remove('blurred'); } catch(e){} });
        } catch(e){}
      }

      // Shared modal instances map
      const __scbModalInstances = new Map();

      // Open modal by id using Bootstrap Modal API when available, otherwise fallback to style toggles.
      function SCB_openModal(id) {
        try {
          const el = document.getElementById(id);
          if (!el) return;
          // Prefer bootstrap Modal
          if (window.bootstrap && window.bootstrap.Modal) {
            let inst = __scbModalInstances.get(id);
            if (!inst) {
              inst = new window.bootstrap.Modal(el);
              __scbModalInstances.set(id, inst);
            }
            inst.show();
            // ensure children are blurred except modal
            const main = document.getElementById('mainContent') || document.getElementById('scb-client-view');
            try { blurChildrenExceptModal(main, el); } catch(e){}
            // cleanup on hide
            try { const onHidden = () => { try { unblurModalTargets(); } catch(e){} }; el.addEventListener('hidden.bs.modal', onHidden, { once: true }); } catch(e){}
            return;
          }
          // Fallback: simple style toggle
          el.style.display = 'block';
          const main = document.getElementById('mainContent') || document.getElementById('scb-client-view');
          try { blurChildrenExceptModal(main, el); } catch(e){}
          // observe hide
          try {
            const obs = new MutationObserver(() => {
              try {
                const cs = window.getComputedStyle(el);
                if (cs && (cs.display === 'none' || !el.classList.contains('show'))) { unblurModalTargets(); obs.disconnect(); }
              } catch(e){}
            });
            obs.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
          } catch(e){}
        } catch(e){}
      }

      function SCB_closeModal(id) {
        try {
          const el = document.getElementById(id);
          if (!el) return;
          if (window.bootstrap && window.bootstrap.Modal) {
            const inst = __scbModalInstances.get(id);
            if (inst && inst.hide) inst.hide();
            else {
              try { el.classList.remove('show'); el.style.display = 'none'; } catch(e){}
            }
            try { unblurModalTargets(); } catch(e){}
            return;
          }
          el.style.display = 'none';
          try { unblurModalTargets(); } catch(e){}
        } catch(e){}
      }

      // Relocate any modal/backdrop elements into a shared container appended to body. This ensures
      // they render above other content regardless of where the original markup lived.
      function relocateModalsToSharedContainer() {
        try {
          let shared = document.getElementById('scb-shared-modals');
          if (!shared) {
            shared = document.createElement('div');
            shared.id = 'scb-shared-modals';
            document.body.appendChild(shared);
          }
          // selectors for elements that should live at body-level
          const selectors = ['[data-scb-modal]', '.scb-floating-modal', '.modal', '#modalBackdrop'];
          selectors.forEach(sel => {
            const els = Array.from(document.querySelectorAll(sel));
            els.forEach(el => {
              if (!shared.contains(el) && el.id !== 'scb-frame' && el.closest && !el.closest('#scb-frame')) {
                try { shared.appendChild(el); } catch(e){}
              }
            });
          });
        } catch(e){}
      }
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
