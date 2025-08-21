(function(){
  function ensureGlobalStyles(){
    if (document.getElementById('globalLayoutStyles')) return;
    const style = document.createElement('style');
    style.id = 'globalLayoutStyles';
    style.textContent = `
      * { box-sizing: border-box; }
      body {
        margin: 0 !important;
        padding: 0 !important;
        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif !important;
        background: var(--page-bg, linear-gradient(135deg, #e0f7fa, #80deea)) !important;
        min-height: 100vh !important;
        display: flex !important;
        flex-direction: column !important;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }
  function setPageBackground(path){
    // Determine a page key based on path
    const p = (path || location.pathname).toLowerCase();
    let key = 'other';
    if (p === '/' || p === '/home' || p.endsWith('/register.html')) key = 'home';
    else if (p === '/profile' || p.endsWith('/profile.html')) key = 'profile';
    else if (p === '/history' || p.endsWith('/history.html')) key = 'history';
    else if (p === '/admin' || p.endsWith('/admin.html')) key = 'admin';
    else if (p === '/qr' || p.endsWith('/qr.html')) key = 'qr';
    else if (p === '/p' || p.endsWith('/index.html')) key = 'parcel';

    const bgMap = {
      home: 'linear-gradient(135deg, #e0f7fa, #80deea)',
      profile: 'linear-gradient(135deg, #fce4ec, #f8bbd0)',
      history: 'linear-gradient(135deg, #ede7f6, #d1c4e9)',
      admin: 'linear-gradient(135deg, #fffde7, #fff59d)',
      qr: 'linear-gradient(135deg, #e8f5e9, #a5d6a7)',
      parcel: 'linear-gradient(135deg, #e3f2fd, #90caf9)',
      other: 'linear-gradient(135deg, #f5f7fb, #eef4ff)'
    };
    const bg = bgMap[key] || bgMap.other;
    try { document.body.style.setProperty('--page-bg', bg); } catch {}
  }
  function createNav(){
    const path = location.pathname;
  // Apply shared base styles and per-page background
    ensureGlobalStyles();
  setPageBackground(path);
    // If Home page navbar exists, augment it with full menu links; else create a standard one
    const homeBar = document.querySelector('.navbar');
    if (homeBar) {
      const links = [
        { href: '/home', label: 'Home' },
        { href: '/profile', label: 'Profile' },
        { href: '/history', label: 'History' },
        { href: '/admin', label: 'Admin' },
        { href: '/qr', label: 'QR' },
        { href: '/p', label: 'Parcel' }
      ];
      let right = homeBar.querySelector('.nav-right');
      if (!right) {
        right = document.createElement('div');
        right.className = 'nav-right';
        right.style.display = 'flex';
        right.style.alignItems = 'center';
        right.style.gap = '15px';
        homeBar.appendChild(right);
      }
  if (!right.querySelector('#homeNavLinks')) {
        const wrap = document.createElement('span');
        wrap.id = 'homeNavLinks';
        links.forEach(({ href, label }) => {
          // Avoid duplicating an existing explicit Home button; skip /home anchor if a Home button exists
          if (href === '/home' && right.querySelector('button')) return;
          const a = document.createElement('a');
          a.href = href;
          a.textContent = label;
          a.style.cursor = 'pointer';
          a.style.fontWeight = 'bold';
          a.style.color = '#007bff';
          a.style.backgroundColor = '#fff';
          a.style.border = '1px solid #007bff';
          a.style.padding = '8px 16px';
          a.style.borderRadius = '6px';
          a.style.transition = 'all 0.2s ease';
          a.style.textDecoration = 'none';
          a.style.marginLeft = '6px';
          a.onmouseenter = () => { a.style.backgroundColor = '#007bff'; a.style.color = '#fff'; };
          a.onmouseleave = () => {
            if (a.dataset.active !== 'true') { a.style.backgroundColor = '#fff'; a.style.color = '#007bff'; }
          };
          if (path === href || (href === '/p' && (path === '/' || path.startsWith('/p')))) {
            a.dataset.active = 'true';
            a.style.backgroundColor = '#007bff';
            a.style.color = '#fff';
          }
          wrap.appendChild(a);
        });
        right.appendChild(wrap);
      }
  // Continue to wrap content into a client area under the navbar
  wrapIntoClientArea(homeBar, path);
  return;
    }
    const links = [
      { href: '/home', label: 'Home' },
      { href: '/profile', label: 'Profile' },
      { href: '/history', label: 'History' },
      { href: '/admin', label: 'Admin' },
      { href: '/qr', label: 'QR' },
      { href: '/p', label: 'Parcel' }
    ];

  const nav = document.createElement('nav');
  nav.id = 'topNav';
  nav.setAttribute('role', 'navigation');
  nav.style.backgroundColor = '#ffffffee';
  nav.style.padding = '15px 30px';
  nav.style.display = 'flex';
  nav.style.justifyContent = 'space-between';
  nav.style.alignItems = 'center';
  nav.style.boxShadow = '0 2px 6px rgba(0,0,0,0.1)';
  nav.style.width = '100%';
  // Standard navbar; content will be wrapped below it

  const brand = document.createElement('h1');
  brand.textContent = 'Smart Courier Box';
  brand.style.fontSize = '26px';
  brand.style.color = '#007bff';
  brand.style.margin = '0';

    nav.appendChild(brand);

    const right = document.createElement('div');
    right.style.display = 'flex';
    right.style.alignItems = 'center';
    right.style.gap = '15px';

  // use top-level path
    links.forEach(({ href, label }) => {
      const a = document.createElement('a');
      a.href = href;
      a.textContent = label;
      a.style.textDecoration = 'none';
      a.style.cursor = 'pointer';
      a.style.fontWeight = 'bold';
      a.style.color = '#007bff';
      a.style.backgroundColor = '#fff';
      a.style.border = '1px solid #007bff';
      a.style.padding = '8px 16px';
      a.style.borderRadius = '6px';
      a.style.transition = 'all 0.2s ease';
      a.onmouseenter = () => { a.style.backgroundColor = '#007bff'; a.style.color = '#fff'; };
      a.onmouseleave = () => {
        if (a.dataset.active !== 'true') { a.style.backgroundColor = '#fff'; a.style.color = '#007bff'; }
      };
      if (path === href || (href === '/p' && (path === '/' || path.startsWith('/p')))) {
        a.dataset.active = 'true';
        a.style.backgroundColor = '#007bff';
        a.style.color = '#fff';
      }
      right.appendChild(a);
    });

    nav.appendChild(right);

  document.body.insertBefore(nav, document.body.firstChild);
  // Wrap existing content into a client area below the navbar
  wrapIntoClientArea(nav, path);
  }

  function wrapIntoClientArea(navElem, path){
  if (document.getElementById('clientArea')) return;
    const area = document.createElement('div');
    area.id = 'clientArea';
    // Preserve per-page inner layout; only add minimal spacing under navbar
    area.style.marginTop = '12px';
  // Uniform inner container sizing across all pages
  const inner = document.createElement('div');
  inner.id = 'clientInner';
  inner.style.maxWidth = '1100px';
  inner.style.width = '100%';
  inner.style.margin = '0 auto';
  inner.style.padding = '0 24px 24px';
    // Insert area after navElem
    if (navElem.parentNode) navElem.parentNode.insertBefore(area, navElem.nextSibling);
  area.appendChild(inner);
    // Move subsequent siblings into area
    const toMove = [];
    let n = area.nextSibling;
    while (n) {
      // Skip if it's the area itself (safety) or a script that is this file
      if (n.nodeType === 1 /* Element */ && n.id !== 'clientArea' && n.id !== 'topNav') {
        toMove.push(n);
      }
      n = n.nextSibling;
    }
  toMove.forEach(node => inner.appendChild(node));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createNav);
  } else {
    createNav();
  }
})();
