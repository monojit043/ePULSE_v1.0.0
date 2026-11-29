/* ══════════════════════════════════════════════
   PIMS — Piping Software Gateway — gateway.js
   ══════════════════════════════════════════════ */

// ─── AUTH (real PIMS session, same pattern as every other page) ──
// Redirects to the Gateway's own login (not PIMS's /index.html) — arriving
// here means the user entered through the Gateway, so an expired session or
// a manual sign-out should return them to the same front door, not the
// generic PIMS one. Every other PIMS page keeps redirecting to /index.html
// as before; this is the one page that's different, by design.
// Real session data only — /api/me returns { id, name, isHod, isSgl, roles }.
// There's no "designation" field anywhere in PIMS today, so the topbar
// profile's subtitle is built from the actual roles array (falls back to a
// generic label only if that array is somehow empty), never a fabricated
// job title.
function formatRoleSubtitle(me) {
  const parts = [];
  if (me.isHod) parts.push('HOD');
  if (Array.isArray(me.roles)) parts.push(...me.roles);
  const unique = [...new Set(parts)];
  return unique.length ? unique.join(', ') : 'PIMS User';
}

async function doLogout() {
  try { await fetch('/api/logout', { method: 'POST' }); } catch (_) {}
  window.location.href = '/gateway-login.html';
}

(async function () {
  try {
    const res = await fetch('/api/me');
    if (!res.ok) { window.location.href = '/gateway-login.html'; return; }
    const me = await res.json();

    // Names are stored in capitals (SHREETAM DASH) — show them as Shreetam Dash
    const properName = (s) => String(s || '').trim().toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (m, p, c) => p + c.toUpperCase());
    if (me && me.name) me.name = properName(me.name);

    const sidebarEl = document.getElementById('sidebarUser');
    if (sidebarEl && me && me.name) sidebarEl.textContent = `${me.name} (${me.id})`.slice(0, 28);

    const nameEl = document.getElementById('topbarUserName');
    const roleEl = document.getElementById('topbarUserRole');
    if (nameEl && me && me.name) nameEl.textContent = me.name;
    if (roleEl && me) roleEl.textContent = formatRoleSubtitle(me);

    const aiGreetEl = document.getElementById('aiGreetName');
    if (aiGreetEl && me && me.name) aiGreetEl.textContent = me.name.split(' ')[0];

    if (me && me.name && typeof window.__setHeroGreeting === 'function') {
      window.__setHeroGreeting(me.name.split(' ')[0]);
    }
  } catch {
    window.location.href = '/gateway-login.html';
    return;
  }

  document.getElementById('logoutBtn')?.addEventListener('click', doLogout);
  document.getElementById('topbarLogoutBtn')?.addEventListener('click', doLogout);
})();

// ─── TOPBAR PROFILE DROPDOWN ───────────────────
(function () {
  const wrap = document.getElementById('topbarProfile');
  const btn  = document.getElementById('topbarProfileBtn');
  if (!wrap || !btn) return;

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    wrap.classList.toggle('open');
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) wrap.classList.remove('open');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') wrap.classList.remove('open');
  });
})();

// ─── CHANGE PASSWORD MODAL ─────────────────────
// Real, wired to /api/change-password — same endpoint dashboard.html's
// modal already uses. Redirects to /gateway-login.html on success rather
// than /index.html, matching this page's own logout convention.
(function () {
  const btn       = document.getElementById('gwChangePasswordBtn');
  const modalBg   = document.getElementById('cpwModalBg');
  const closeBtn  = document.getElementById('cpwClose');
  const cancelBtn = document.getElementById('cpwCancel');
  const form      = document.getElementById('cpwForm');
  const msg       = document.getElementById('cpwMsg');
  if (!btn || !modalBg || !form) return;

  function openModal() {
    document.getElementById('topbarProfile')?.classList.remove('open');
    form.reset();
    msg.textContent = ''; msg.className = 'cpw-msg';
    modalBg.classList.add('open');
  }
  function closeModal() { modalBg.classList.remove('open'); }

  btn.addEventListener('click', openModal);
  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);
  modalBg.addEventListener('click', (e) => { if (e.target === modalBg) closeModal(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cur  = document.getElementById('cpwCurrent').value.trim();
    const nw   = document.getElementById('cpwNew').value;
    const conf = document.getElementById('cpwConfirm').value;
    msg.textContent = ''; msg.className = 'cpw-msg';
    if (!cur || !nw || !conf) { msg.textContent = 'All fields are required.'; msg.className = 'cpw-msg err'; return; }
    if (nw !== conf) { msg.textContent = 'New passwords do not match.'; msg.className = 'cpw-msg err'; return; }
    if (nw.length < 6) { msg.textContent = 'Password must be at least 6 characters.'; msg.className = 'cpw-msg err'; return; }
    try {
      const res = await fetch('/api/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: cur, newPassword: nw }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        msg.textContent = 'Password changed. Redirecting to login…'; msg.className = 'cpw-msg ok';
        setTimeout(() => { window.location.href = '/gateway-login.html'; }, 1600);
      } else {
        msg.textContent = data.message || 'Failed to change password.'; msg.className = 'cpw-msg err';
      }
    } catch (_) {
      msg.textContent = 'Network error. Please try again.'; msg.className = 'cpw-msg err';
    }
  });
})();

// ─── THEME TOGGLE ─────────────────────────────
// Light is the default (no attribute) — matches the page's normal Blue &
// White look. [data-theme="dark"] is the real dark palette (see
// gateway-userstyle.css's file-header comment for where its colors come
// from). Flipped from the old dark-default/light-override scheme this
// button used to drive back when gateway.css (dark-HUD) was the loaded
// stylesheet.
(function () {
  const root  = document.documentElement;
  const btn   = document.getElementById('themeToggle');
  if (!btn) return;
  const saved = localStorage.getItem('eil-theme');
  if (saved === 'dark') root.setAttribute('data-theme', 'dark');

  btn.addEventListener('click', () => {
    const isDark = root.getAttribute('data-theme') === 'dark';
    if (isDark) {
      root.removeAttribute('data-theme');
      localStorage.setItem('eil-theme', 'light');
    } else {
      root.setAttribute('data-theme', 'dark');
      localStorage.setItem('eil-theme', 'dark');
    }
  });
})();

// ─── SIDEBAR TOGGLE ───────────────────────────
(function () {
  const layout   = document.getElementById('layout');
  const backdrop = document.getElementById('sidebarBackdrop');
  const toggleBtn = document.getElementById('sidebarToggle');
  const MOBILE_BP = 860;

  function isMobile() { return window.innerWidth <= MOBILE_BP; }

  // Top-bar button: only shown on phones / narrow windows, where the sidebar slides in.
  toggleBtn.addEventListener('click', () => layout.classList.toggle('sidebar-open'));

  // Button inside the sidebar header: on a normal screen it folds the sidebar to a
  // thin strip (the same button opens it again); on a phone it closes the sidebar.
  const collapseBtn = document.getElementById('sidebarCollapse');
  if (collapseBtn) collapseBtn.addEventListener('click', () => {
    if (isMobile()) { layout.classList.remove('sidebar-open'); return; }
    const collapsed = layout.classList.toggle('sidebar-collapsed');
    collapseBtn.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    collapseBtn.setAttribute('aria-label', collapseBtn.title);
  });

  backdrop.addEventListener('click', () => {
    layout.classList.remove('sidebar-open');
  });

  // Clean up classes when viewport crosses breakpoint
  window.addEventListener('resize', () => {
    if (!isMobile()) {
      layout.classList.remove('sidebar-open');
    } else {
      layout.classList.remove('sidebar-collapsed');
    }
  });
})();

// ─── INFO RAIL COLLAPSE TOGGLE ─────────────────
// Same width:0 collapse pattern as the left sidebar's own toggle above,
// mirrored for the right side. Lives in the icon rail (not on the info
// rail itself) so it's still reachable once collapsed.
(function () {
  const layout = document.getElementById('layout');
  const toggleBtn = document.getElementById('infoRailToggle');
  if (!layout || !toggleBtn) return;

  toggleBtn.addEventListener('click', () => {
    const collapsed = layout.classList.toggle('info-rail-collapsed');
    toggleBtn.title = collapsed ? 'Expand panel' : 'Collapse panel';
  });
})();

// ─── GLOBAL SEARCH (placeholder — no backend yet) ─────
// Opens the dropdown on focus/typing so the category layout (Lines / Line
// Items / MDS Documents) is visible and feels real, but each category just
// says "Not connected yet" — no fabricated results. Wire up one category
// at a time once a real search endpoint exists, same pattern as the KPIs.
(function () {
  const wrap  = document.getElementById('topbarSearch');
  const input = document.getElementById('globalSearchInput');
  if (!wrap || !input) return;

  input.addEventListener('focus', () => wrap.classList.add('active'));
  input.addEventListener('input', () => wrap.classList.add('active'));

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) wrap.classList.remove('active');
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { wrap.classList.remove('active'); input.blur(); }
  });

  // Ctrl/Cmd+K focuses + opens search from anywhere on the page, including
  // while another input has focus — deliberately registered here (capture
  // phase not needed) rather than skipped by the "ignore typing in inputs"
  // guard the launch-shortcut listener below uses.
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      wrap.classList.add('active');
      input.focus();
      input.select();
    }
  });
})();

// ─── SEARCH DROPDOWN — VIEWS QUICK-SWITCH ─────
// The "Views" category in the search dropdown is real (unlike Lines/Line
// Items/MDS below it) — typing filters the 3 view names, clicking one jumps
// straight to that view via the switcher's exposed window.__setGatewayView.
(function () {
  const list  = document.getElementById('searchViewList');
  const input = document.getElementById('globalSearchInput');
  const wrap  = document.getElementById('topbarSearch');
  if (!list || !input) return;

  const items = Array.from(list.querySelectorAll('.search-view-item'));

  function filterViews() {
    const q = input.value.trim().toLowerCase();
    items.forEach(item => {
      const match = !q || item.textContent.toLowerCase().includes(q);
      item.style.display = match ? '' : 'none';
    });
  }
  input.addEventListener('input', filterViews);

  items.forEach(item => {
    item.addEventListener('click', () => {
      if (typeof window.__setGatewayView === 'function') window.__setGatewayView(item.dataset.view);
      wrap?.classList.remove('active');
      input.value = '';
      filterViews();
      input.blur();
    });
  });
})();

// ─── VIEW SWITCHER (icon rail) ─────────────────
// Replaces the old always-visible right rail — clicking an icon shows
// exactly one .view-panel (Progress Summary / Pending Works / Monitoring)
// in the main area and hides the others. Hero title/subtitle swap to match.
(function () {
  const rail = document.getElementById('iconRail');
  if (!rail) return;

  const buttons     = Array.from(rail.querySelectorAll('.icon-rail-btn'));
  const panels      = Array.from(document.querySelectorAll('.view-panel'));
  const heroTitle   = document.getElementById('viewHeroTitle');
  const heroSub     = document.getElementById('viewHeroSub');
  const heroFilters = document.getElementById('heroFilters');

  // Progress view's hero is a personal greeting, not a static title, so it
  // needs its own renderer (name/time-of-day are injected into spans, not
  // baked into a fixed HTML string like the other two views below).
  let greetingName = null; // set by the AUTH block via window.__setHeroGreeting once /api/me resolves
  function getGreetingPeriod() {
    const h = new Date().getHours();
    return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
  }
  function renderProgressHero() {
    if (!heroTitle || !heroSub) return;
    heroTitle.classList.add('hero-title--greeting');
    heroTitle.innerHTML = 'Good <span id="heroGreetPeriod"></span>, <span id="heroGreetName"></span>';
    document.getElementById('heroGreetPeriod').textContent = getGreetingPeriod();
    document.getElementById('heroGreetName').textContent = greetingName || 'there';
    heroSub.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  const VIEW_META = {
    pending:    { title: 'Pending <span class="accent-word">works</span>',
                  sub: 'Open tasks across the project — sample data, not connected to a real queue yet.' },
    monitoring: { title: '<span class="accent-word">Monitoring</span>',
                  sub: 'Recent system activity — sample events, not connected yet.' },
  };

  const LAST_VIEW_KEY = 'eil-gateway-last-view';

  function setView(view, opts) {
    if (view !== 'progress' && !VIEW_META[view]) return;
    buttons.forEach(b => b.classList.toggle('active', b.dataset.view === view));
    panels.forEach(p => p.classList.toggle('active', p.dataset.view === view));
    if (heroFilters) heroFilters.classList.toggle('active', view === 'progress');

    if (view === 'progress') {
      renderProgressHero();
    } else {
      const meta = VIEW_META[view];
      if (heroTitle && heroSub) {
        heroTitle.classList.remove('hero-title--greeting');
        heroTitle.innerHTML = meta.title;
        heroSub.textContent = meta.sub;
      }
    }
    if (!opts || !opts.skipSave) localStorage.setItem(LAST_VIEW_KEY, view);
  }

  buttons.forEach(btn => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  // Exposed intentionally so other independent widgets (search dropdown's
  // Views quick-switch) can trigger a view change without re-implementing
  // the panel/hero-swap logic above.
  window.__setGatewayView = setView;

  // Called by the AUTH block once /api/me resolves with the real user name.
  // Re-renders immediately if Progress is the active view so the "there"
  // placeholder never lingers once the real name is known; if another view
  // is active, the name is just cached for whenever the user switches back.
  window.__setHeroGreeting = function (name) {
    greetingName = name;
    if (!document.querySelector('.icon-rail-btn.active') || document.querySelector('.icon-rail-btn.active')?.dataset.view === 'progress') {
      renderProgressHero();
    }
  };

  // Restore whichever view the user was last on (per-browser, not per-user —
  // same localStorage pattern as the theme toggle above). Falls through
  // silently to the HTML's default ("progress") if nothing saved yet or the
  // saved value is stale/invalid.
  const savedView = localStorage.getItem(LAST_VIEW_KEY);
  if (savedView && savedView !== 'progress' && VIEW_META[savedView]) {
    setView(savedView, { skipSave: true });
  } else {
    renderProgressHero();
  }
})();

// ─── ICON RAIL BADGES ──────────────────────────
// Counts how many rows in each static panel need attention (blocked Pending
// Works tickets, flagged/"risk" Monitoring events) and shows it as a badge
// on the matching icon-rail button. Counted live from the DOM each call, so
// it always matches whatever rows are actually listed — never a separate
// hardcoded number to keep in sync.
function setRailBadge(view, count) {
  const btn = document.querySelector(`.icon-rail-btn[data-view="${view}"]`);
  if (!btn) return;
  let badge = btn.querySelector('.icon-rail-badge');
  if (count > 0) {
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'icon-rail-badge';
      btn.appendChild(badge);
    }
    badge.textContent = count > 9 ? '9+' : String(count);
  } else if (badge) {
    badge.remove();
  }
}

(function () {
  // Pending Works sets its own badge (blocked tasks) — see PENDING WORKS below
  const riskCount = document.querySelectorAll('#view-monitoring .activity-dot.risk').length;
  setRailBadge('monitoring', riskCount);
})();

// ─── PENDING WORKS — one task table across all modules ────────
// Sample tasks, kept in the page only (not connected to a real task queue
// yet — changes are lost on reload). Sorted by days pending, longest first;
// closed tasks (done / rejected) go last. Click a task to open its portal.
(function () {
  const sameHost = (port, path) => `${location.protocol}//${location.hostname}:${port}${path}`;
  // Module → prefix for new IDs + the portal its tasks open in (null = no portal yet)
  const PW_MODULES = {
    'PIMS & Utilities':           { prefix: 'PW',  portal: () => sameHost(3400, '/index.html') },
    'MTO Consolidation':          { prefix: 'MTO', portal: () => sameHost(8090, '/index.html') },
    'Stress Analysis':            { prefix: 'STR', portal: () => sameHost(4000, '/Login.html') },
    'Model & Model Review':       { prefix: 'MDL', portal: () => sameHost(5500, '/login.html') },
    'Coordination — Other Dept.': { prefix: 'CRD', portal: () => 'http://10.40.36.130:5500/login.html' },
    'Document Review Portal':     { prefix: 'DRP', portal: null },
    'GAD':                        { prefix: 'GAD', portal: () => '/gad.html' },
    'Nozzle Orientation':         { prefix: 'NOZ', portal: null },
    'Clip Drawings':              { prefix: 'CLP', portal: null },
  };
  const STATUS = { pending: 'Pending', ongoing: 'Ongoing', active: 'Active', blocked: 'Blocked', done: 'Done', rejected: 'Rejected' };
  const CLOSED = new Set(['done', 'rejected']);
  const PRIORITY = ['High', 'Medium', 'Low'];
  const DAY = 86400000;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const shift = (n) => iso(new Date(today.getTime() + n * DAY));

  // [module, id, task, status, raised N days ago, due in N days, priority]
  const SEED = [
    ['PIMS & Utilities', 'PW-101', 'Line AP-111-HSC034-C — GL Review', 'ongoing', 12, 3, 'High'],
    ['PIMS & Utilities', 'PW-102', 'Special Support Sketch — Unit 101', 'pending', 5, 9, 'Medium'],
    ['PIMS & Utilities', 'PW-103', 'Clash Re-upload — Job B378 / Unit 102', 'blocked', 21, -4, 'High'],
    ['PIMS & Utilities', 'PW-104', 'GAD Approval — Job B378', 'active', 8, 6, 'Medium'],
    ['PIMS & Utilities', 'PW-105', 'ISO Re-issue — P-101-23612-A', 'ongoing', 3, 11, 'Low'],
    ['PIMS & Utilities', 'PW-106', 'Weld Table Review — AP-111-HSC026-C', 'pending', 15, 1, 'Medium'],
    ['PIMS & Utilities', 'PW-107', 'MR Sign-off — Job A101 / Unit 101', 'done', 30, -10, 'Low'],
    ['MTO Consolidation', 'MTO-201', 'Bulk MTO Reconciliation — Job B378', 'pending', 9, 5, 'High'],
    ['MTO Consolidation', 'MTO-202', 'IPMCS Sync Check — Unit 101', 'ongoing', 2, 7, 'Low'],
    ['Stress Analysis', 'STR-301', 'Nozzle Load Validation — AP-111-HSC034-C', 'ongoing', 11, 2, 'High'],
    ['Stress Analysis', 'STR-302', 'Flexibility Run — Job A101 / Unit 102', 'pending', 6, 10, 'Medium'],
    ['Stress Analysis', 'STR-303', 'Support Re-check — P-101-23612-A', 'blocked', 18, -2, 'High'],
    ['Stress Analysis', 'STR-304', 'Stress Isometric Sign-off — Unit 111', 'active', 4, 8, 'Medium'],
    ['Model & Model Review', 'MDL-401', 'Clash Re-review — Job B378 / Unit 102', 'blocked', 25, -6, 'High'],
    ['Model & Model Review', 'MDL-402', 'Model Freeze Check — Unit 101', 'ongoing', 7, 4, 'Medium'],
    ['Model & Model Review', 'MDL-403', 'Piping Model QA — Job A101', 'done', 20, -3, 'Low'],
    ['Coordination — Other Dept.', 'CRD-501', 'Civil Hold Release — Job B378', 'blocked', 28, -9, 'High'],
    ['Coordination — Other Dept.', 'CRD-502', 'Electrical Routing Clash — Unit 111', 'pending', 10, 3, 'Medium'],
    ['Coordination — Other Dept.', 'CRD-503', 'Instrumentation Tie-in Review — Unit 101', 'ongoing', 13, 1, 'Medium'],
    ['Coordination — Other Dept.', 'CRD-504', 'HVAC Interface Sign-off — Job A101', 'active', 1, 14, 'Low'],
    ['Document Review Portal', 'DRP-601', 'Vendor Drawing Review — Job B378', 'pending', 16, 0, 'High'],
    ['GAD', 'GAD-701', 'GAD Approval — Job A101 / Unit 101', 'ongoing', 14, 2, 'High'],
    ['GAD', 'GAD-702', 'GAD Revision Mark-up — Unit 102', 'pending', 4, 9, 'Medium'],
    ['GAD', 'GAD-703', 'GAD Issue for Construction — Job B378', 'done', 22, -5, 'Medium'],
    ['Nozzle Orientation', 'NOZ-801', 'Nozzle Orientation Check — AP-111-HSC034-C', 'ongoing', 9, 6, 'Medium'],
    ['Nozzle Orientation', 'NOZ-802', 'Orientation Mismatch — Job B378 / Unit 102', 'blocked', 19, -3, 'High'],
    ['Nozzle Orientation', 'NOZ-803', 'Nozzle Orientation Sign-off — Unit 101', 'pending', 3, 12, 'Low'],
    ['Clip Drawings', 'CLP-901', 'Clip Drawing Issue — Job A101 / Unit 111', 'pending', 8, 4, 'Medium'],
    ['Clip Drawings', 'CLP-902', 'Clip Drawing Re-check — P-101-23612-A', 'active', 2, 13, 'Low'],
  ];
  const tasks = SEED.map(([module, id, task, status, raised, due, priority]) => ({
    module, id, task, status, priority, raised: shift(-raised), due: shift(due), forwardedTo: '', note: '',
  }));

  let moduleFilter = '';
  let search = '';
  const selected = new Set();
  const byId = (id) => document.getElementById(id);
  const body = byId('pwBody');
  if (!body) return;

  const pendingDays = (t) => Math.max(0, Math.round((today - new Date(t.raised + 'T00:00:00')) / DAY));
  const fmtDate = (s) => new Date(s + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  function shown() {
    const q = search.trim().toLowerCase();
    return tasks
      .filter(t => (!moduleFilter || t.module === moduleFilter) &&
                   (!q || [t.id, t.task, t.module, t.forwardedTo].some(v => String(v).toLowerCase().includes(q))))
      .sort((a, b) => (CLOSED.has(a.status) - CLOSED.has(b.status)) || (pendingDays(b) - pendingDays(a)));
  }

  function renderFilters() {
    const open = (m) => tasks.filter(t => (!m || t.module === m) && !CLOSED.has(t.status)).length;
    const chip = (m, label) => `<button type="button" class="pw-chip${moduleFilter === m ? ' active' : ''}" data-module="${escHtml(m)}">${escHtml(label)} <b>${open(m)}</b></button>`;
    byId('pwFilters').innerHTML = chip('', 'All') + Object.keys(PW_MODULES).map(m => chip(m, m)).join('');
  }

  function render() {
    renderFilters();
    const list = shown();
    body.innerHTML = list.map(t => {
      const closed = CLOSED.has(t.status);
      const days = pendingDays(t);
      const overdue = !closed && t.due < iso(today);
      const ageCls = closed ? '' : days >= 20 ? ' old' : days >= 10 ? ' aging' : '';
      const portal = PW_MODULES[t.module] && PW_MODULES[t.module].portal;
      const name = portal
        ? `<a class="pw-task-link" href="${escHtml(portal())}" target="_blank" rel="noopener" title="Open in ${escHtml(t.module)}">${escHtml(t.task)}</a>`
        : `<span class="pw-task-link nolink" title="${escHtml(t.module)} has no portal link yet">${escHtml(t.task)}</span>`;
      const sub = [`<span class="pw-module">${escHtml(t.module)}</span>`,
        t.forwardedTo && `forwarded to <b>${escHtml(t.forwardedTo)}</b>`, t.note && escHtml(t.note)].filter(Boolean).join(' · ');
      const off = closed ? 'disabled' : '';
      return `<tr data-id="${escHtml(t.id)}" class="${closed ? 'closed' : ''}">
        <td class="pw-col-check"><input type="checkbox" class="pw-check" ${selected.has(t.id) ? 'checked' : ''} aria-label="Select ${escHtml(t.id)}" /></td>
        <td class="pw-id">${escHtml(t.id)}</td>
        <td class="pw-task">${name}<span class="pw-sub">${sub}</span></td>
        <td><input type="date" class="pw-due${overdue ? ' overdue' : ''}" value="${t.due}" ${off} title="${overdue ? 'Overdue — click to change' : 'Due date — click to change'}" /></td>
        <td class="pw-days${ageCls}">${closed ? '—' : `${days} <small>${days === 1 ? 'day' : 'days'}</small>`}</td>
        <td><select class="pw-prio ${t.priority.toLowerCase()}" ${off} aria-label="Priority">${PRIORITY.map(p => `<option${p === t.priority ? ' selected' : ''}>${p}</option>`).join('')}</select></td>
        <td><span class="ticket-status ${t.status}">${STATUS[t.status]}</span></td>
        <td class="pw-col-actions">
          <button type="button" class="pw-act" data-act="forward" ${off} title="Forward to someone">Forward</button>
          <button type="button" class="pw-act reject" data-act="reject" ${off} title="Reject this task">Reject</button>
        </td>
      </tr>`;
    }).join('') || '<tr><td colspan="8" class="pw-empty">No tasks match</td></tr>';
    const open = list.filter(t => !CLOSED.has(t.status)).length;
    byId('pwCount').textContent = `${plural(list.length, 'task')} shown · ${open} open${selected.size ? ` · ${selected.size} selected` : ''}`;
    const checks = [...body.querySelectorAll('.pw-check')];
    byId('pwCheckAll').checked = checks.length > 0 && checks.every(c => c.checked);
    setRailBadge('pending', tasks.filter(t => t.status === 'blocked').length);
  }

  const taskOf = (el) => tasks.find(t => t.id === el.closest('tr')?.dataset.id);

  body.addEventListener('change', (e) => {
    const t = taskOf(e.target); if (!t) return;
    if (e.target.classList.contains('pw-check')) { e.target.checked ? selected.add(t.id) : selected.delete(t.id); render(); }
    else if (e.target.classList.contains('pw-due') && e.target.value) { t.due = e.target.value; render(); }
    else if (e.target.classList.contains('pw-prio')) { t.priority = e.target.value; render(); }
  });
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('.pw-act'); if (!btn) return;
    const t = taskOf(btn); if (!t) return;
    openDialog(btn.dataset.act, t);
  });
  byId('pwCheckAll').addEventListener('change', (e) => {
    shown().forEach(t => (e.target.checked ? selected.add(t.id) : selected.delete(t.id)));
    render();
  });
  byId('pwFilters').addEventListener('click', (e) => {
    const c = e.target.closest('.pw-chip'); if (!c) return;
    moduleFilter = c.dataset.module; render();
  });
  byId('pwSearch').addEventListener('input', (e) => { search = e.target.value; render(); });

  // Mail: opens the mail program with the selected tasks (or all shown)
  byId('pwMail').addEventListener('click', () => {
    const list = selected.size ? tasks.filter(t => selected.has(t.id)) : shown();
    const lines = list.map(t => `${t.id}  ${t.task}  [${t.module}] — ${STATUS[t.status]}, due ${fmtDate(t.due)}, ` +
      `${CLOSED.has(t.status) ? 'closed' : plural(pendingDays(t), 'day') + ' pending'}, priority ${t.priority}`);
    const subject = `Pending works — ${plural(list.length, 'task')}`;
    window.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
  });

  // Add task / Forward / Reject — one dialog
  const dlg = byId('pwDialog');
  let dlgMode = null, dlgTask = null;
  const field = (label, html) => `<label class="pw-field"><span>${label}</span>${html}</label>`;
  function openDialog(mode, t) {
    dlgMode = mode; dlgTask = t || null;
    byId('pwDialogTitle').textContent = { add: 'Add task', forward: `Forward ${t?.id}`, reject: `Reject ${t?.id}` }[mode];
    byId('pwDialogOk').textContent = { add: 'Add task', forward: 'Forward', reject: 'Reject' }[mode];
    byId('pwDialogOk').classList.toggle('danger', mode === 'reject');
    const taskLine = t ? `<p class="pw-dialog-task">${escHtml(t.task)}</p>` : '';
    byId('pwDialogFields').innerHTML = {
      add: field('Task', '<input name="task" required placeholder="e.g. GAD Approval — Job B862 / Unit 101" />') +
        field('Module', `<select name="module">${Object.keys(PW_MODULES).map(m => `<option>${escHtml(m)}</option>`).join('')}</select>`) +
        `<div class="pw-field-row">${field('Due date', `<input type="date" name="due" required value="${shift(7)}" />`)}` +
        `${field('Priority', `<select name="priority">${PRIORITY.map(p => `<option${p === 'Medium' ? ' selected' : ''}>${p}</option>`).join('')}</select>`)}</div>` +
        field('Assign to (employee ID, optional)', '<input name="assignee" placeholder="e.g. A157" />'),
      forward: taskLine + field('Forward to (employee ID)', '<input name="to" required placeholder="e.g. A157" />') +
        field('Note (optional)', '<input name="note" placeholder="What should they do?" />'),
      reject: taskLine + field('Reason', '<input name="reason" required placeholder="Why is it rejected?" />'),
    }[mode];
    dlg.showModal();
    dlg.querySelector('input')?.focus();
  }
  byId('pwDialogCancel').addEventListener('click', () => dlg.close());
  byId('pwDialogForm').addEventListener('submit', (e) => {
    const f = new FormData(e.target);
    if (dlgMode === 'add') {
      const module = f.get('module'), prefix = PW_MODULES[module].prefix;
      const nums = tasks.filter(t => t.id.startsWith(prefix + '-')).map(t => Number(t.id.split('-')[1]) || 0);
      tasks.push({ module, id: `${prefix}-${Math.max(0, ...nums) + 1}`, task: String(f.get('task')).trim(), status: 'pending',
                   priority: f.get('priority'), raised: iso(today), due: f.get('due'),
                   forwardedTo: String(f.get('assignee') || '').trim().toUpperCase(), note: '' });
    } else if (dlgMode === 'forward' && dlgTask) {
      dlgTask.forwardedTo = String(f.get('to')).trim().toUpperCase();
      dlgTask.note = String(f.get('note') || '').trim();
    } else if (dlgMode === 'reject' && dlgTask) {
      dlgTask.status = 'rejected';
      dlgTask.note = `rejected: ${String(f.get('reason')).trim()}`;
      selected.delete(dlgTask.id);
    }
    render();
  });
  byId('pwAdd').addEventListener('click', () => openDialog('add'));

  render();
})();

// ─── LAUNCH APP ───────────────────────────────
// Every module (including PIMS itself) opens in a new tab — the Gateway
// stays open in the original tab so it acts as a persistent launcher. The
// sidebar SYSTEMS list is the only launcher now (no app-card grid on the
// page); items without data-url (PPMS, IPMCS, Add Application) get no
// click handler at all, per .sys-item--soon / .sys-item--add in gateway.css.
function launchApp(url, name) {
  if (!url || url === '#') return;

  const overlay = document.getElementById('launchOverlay');
  const msg     = document.getElementById('launchMsg');
  msg.textContent = `Connecting to ${name}…`;
  overlay.classList.add('active');

  setTimeout(() => { window.open(url, '_blank'); }, 800);
  setTimeout(() => { overlay.classList.remove('active'); }, 1500);
}

// ─── SIDEBAR SYSTEM LAUNCH ────────────────────
const launchableItems = Array.from(document.querySelectorAll('.sys-item[data-url]'));
launchableItems.forEach(item => {
  item.addEventListener('click', () => {
    launchApp(item.dataset.url, item.dataset.name || item.querySelector('.sys-code')?.textContent.trim());
    if (window.innerWidth <= 860) {
      document.getElementById('layout').classList.remove('sidebar-open');
    }
  });
});

// ─── SIDEBAR MODULE COLLAPSE ──────────────────
// A collapse chevron is attached to whichever element directly precedes a
// run of .sys-subitem links — either a .sys-item (main module row stays
// visible/clickable, only ITS subitems collapse) or a .sys-group-label (no
// separate main-module row, the group header itself is the toggle and
// everything under it collapses together). Which pattern applies to a
// given group is read from the DOM, not hardcoded, so restructuring
// another module the same way later needs no changes here. Default state
// is COLLAPSED. moduleGroups collects every collapsible {trigger, btn} in
// DOM (top-to-bottom) order — used by the keyboard shortcuts below to jump
// to the Nth module regardless of whether it's a .sys-item or
// .sys-group-label trigger.
const moduleGroups = [];
(function () {
  function makeCollapsible(trigger, stopClickPropagation) {
    const subitems = [];
    let sib = trigger.nextElementSibling;
    while (sib && sib.classList.contains('sys-subitem')) {
      subitems.push(sib);
      sib = sib.nextElementSibling;
    }
    if (!subitems.length) return;

    // .sys-group-label starts as plain text — give it the same icon+row
    // treatment .sys-item rows have always had, so a collapsible group
    // header reads as a proper clickable module row instead of a small
    // meta label. .sys-item is left untouched (already has its own
    // dot/code/tag markup).
    if (trigger.classList.contains('sys-group-label')) {
      const text = trigger.textContent.trim();
      trigger.textContent = '';
      const icon = document.createElement('span');
      icon.className = 'sgl-icon';
      // Own icon per system group (also what the collapsed sidebar strip shows)
      const GROUP_ICONS = [
        [/^PIMS/i,         '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.66 3.6 3 8 3s8-1.34 8-3V5"/><path d="M4 12c0 1.66 3.6 3 8 3s8-1.34 8-3"/>'],
        [/^P&ID/i,         '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M6.5 10v4a3 3 0 0 0 3 3H14"/>'],
        [/^MTO/i,          '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/>'],
        [/^Stress/i,       '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'],
        [/^Model/i,        '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>'],
        [/^Coordination/i, '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'],
        [/^Document/i,     '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/>'],
        [/^GAD/i,          '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>'],
      ];
      const match = GROUP_ICONS.find(([re]) => re.test(text));
      icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
        + (match ? match[1] : '<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/>') + '</svg>';
      trigger.title = text;
      const label = document.createElement('span');
      label.className = 'sgl-text';
      label.textContent = text;
      trigger.appendChild(icon);
      trigger.appendChild(label);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sys-collapse-btn';
    btn.setAttribute('aria-expanded', 'false');
    btn.title = 'Expand';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>';
    trigger.appendChild(btn);
    trigger.classList.add('sys-collapsed');
    subitems.forEach((s) => s.classList.add('sys-subitem-hidden'));

    btn.addEventListener('click', (e) => {
      if (stopClickPropagation) e.stopPropagation(); // don't also fire the module's own launch click
      const collapsed = trigger.classList.toggle('sys-collapsed');
      btn.setAttribute('aria-expanded', String(!collapsed));
      btn.title = collapsed ? 'Expand' : 'Collapse';
      subitems.forEach((s) => s.classList.toggle('sys-subitem-hidden', collapsed));
    });

    // A group header (no launch of its own) opens/closes from a click anywhere
    // on the row, not only on the arrow. A .sys-item row keeps its own launch click.
    if (!stopClickPropagation) {
      trigger.addEventListener('click', (e) => {
        if (!btn.contains(e.target)) btn.click();
      });
    }

    moduleGroups.push({ trigger, btn });
  }

  // Combined selector (not two separate querySelectorAll calls) so results
  // come back in true top-to-bottom DOM order regardless of which pattern
  // each group uses — needed for moduleGroups to match the sidebar's
  // visual order for the keyboard shortcuts below.
  document.querySelectorAll('.sys-item, .sys-group-label').forEach((el) => {
    makeCollapsible(el, el.classList.contains('sys-item'));
  });
})();

// ─── KEYBOARD SHORTCUTS ───────────────────────
// Number keys 1-9 jump to a main module: expand it if it's currently
// toggling it collapsed/expanded each press (same as clicking its
// chevron), then scroll it into view. Order matches the sidebar's visual
// top-to-bottom order (moduleGroups, built above).
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  const idx = parseInt(e.key) - 1;
  if (idx >= 0 && idx < moduleGroups.length) {
    const { trigger, btn } = moduleGroups[idx];
    btn.click();
    trigger.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  if (e.key === 'Escape') {
    document.getElementById('launchOverlay').classList.remove('active');
    document.getElementById('layout').classList.remove('sidebar-open');
  }
});

// ─── PROGRESS SUMMARY — PROJECT / UNIT FILTERS (live from PIMS) ──
// GET /api/dashboard/filters → the signed-in user's projects and units.
// The choice is kept per browser (localStorage) and announced as a
// 'dashboard-filter' event on document — each KPI, once connected to real
// data, reads dashboardFilter and reloads on that event.
const dashboardFilter = { projectId: '', unitNo: '' };
const DASH_FILTER_KEY = 'gateway.dashboardFilter';
let dashProjects = [];

function fillDashUnits() {
  const unitSel = document.getElementById('dashUnit');
  const project = dashProjects.find(p => p.id === dashboardFilter.projectId);
  unitSel.innerHTML = '<option value="">All Units</option>' + (project ? project.units.map(u =>
    `<option value="${escHtml(u.unitNo)}">${escHtml(u.unitNo)}${u.name ? ' — ' + escHtml(u.name) : ''}</option>`).join('') : '');
  if (!project || !project.units.some(u => u.unitNo === dashboardFilter.unitNo)) dashboardFilter.unitNo = '';
  unitSel.value = dashboardFilter.unitNo;
  unitSel.disabled = !project;
  unitSel.title = project ? 'Unit' : 'Choose a project first';
}

function onDashFilterChange() {
  try { localStorage.setItem(DASH_FILTER_KEY, JSON.stringify(dashboardFilter)); } catch (_) {}
  document.dispatchEvent(new CustomEvent('dashboard-filter', { detail: { ...dashboardFilter } }));
}

async function loadDashboardFilters() {
  const projSel = document.getElementById('dashProject');
  const unitSel = document.getElementById('dashUnit');
  if (!projSel || !unitSel) return;
  try {
    const res = await fetch('/api/dashboard/filters');
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.message || 'failed');
    dashProjects = data.projects || [];
  } catch (_) {
    projSel.title = 'Projects could not be read from PIMS';
    return;
  }
  if (!dashProjects.length) {
    projSel.innerHTML = '<option value="">No projects assigned</option>';
    projSel.title = 'You hold no role on any PIMS project';
    return;
  }
  projSel.innerHTML = '<option value="">All Projects</option>' + dashProjects.map(p =>
    `<option value="${escHtml(p.id)}">${escHtml(p.id)}${p.name ? ' — ' + escHtml(p.name) : ''}</option>`).join('');
  try {
    const saved = JSON.parse(localStorage.getItem(DASH_FILTER_KEY) || 'null');
    if (saved && dashProjects.some(p => p.id === saved.projectId)) {
      dashboardFilter.projectId = saved.projectId;
      dashboardFilter.unitNo = saved.unitNo || '';
    }
  } catch (_) {}
  projSel.value = dashboardFilter.projectId;
  projSel.disabled = false;
  projSel.title = 'Project';
  fillDashUnits();

  projSel.addEventListener('change', () => {
    dashboardFilter.projectId = projSel.value;
    dashboardFilter.unitNo = '';
    fillDashUnits();
    onDashFilterChange();
  });
  unitSel.addEventListener('change', () => {
    dashboardFilter.unitNo = unitSel.value;
    onDashFilterChange();
  });
  onDashFilterChange();
}

loadDashboardFilters();

// ─── PROJECT MILESTONES — calendar timeline ───
// milestones: [{ name, date: 'YYYY-MM-DD' }]. A milestone dated today or
// earlier is drawn as achieved. The axis runs from the month before the first
// milestone to the month after the last (and always includes today).
// DEMO list below until it is connected to real project dates.
const DEMO_MILESTONES = [
  { name: 'Project initiated',     date: '2026-01-05' },
  { name: 'Layout apex',           date: '2026-03-16' },
  { name: '30% model review',      date: '2026-04-18' },
  { name: '60% model review',      date: '2026-07-24' },
  { name: '90% model review',      date: '2026-11-20' },
];

// Two designs are being compared (switch in the card head, kept per browser):
// 'journey'  — a simple gradient road with the milestones on it;
// 'calendar' — the plan's year(s) as month calendars + an agenda list.
const PM_STYLE_KEY = 'gateway.pmStyle';
let pmStyle = 'journey';
try { if (localStorage.getItem(PM_STYLE_KEY) === 'calendar') pmStyle = 'calendar'; } catch (_) {}
let pmMilestones = [];

function renderProjectMilestones(milestones) {
  pmMilestones = milestones || [];
  const track = document.getElementById('pmTrack');
  const card = document.getElementById('projectMilestones');
  if (!track || !card) return;
  card.classList.toggle('journey', pmStyle === 'journey');
  card.classList.toggle('calendar', pmStyle === 'calendar');
  document.querySelectorAll('#pmSwitch button').forEach(b => b.classList.toggle('active', b.dataset.style === pmStyle));
  const list = pmMilestones.filter(m => m && m.date).map(m => ({ ...m, t: new Date(m.date + 'T00:00:00') }))
    .filter(m => !isNaN(m.t)).sort((a, b) => a.t - b.t);
  if (!list.length) { track.innerHTML = '<div class="pm-empty">No milestones for this project yet</div>'; return; }

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const first = new Date(Math.min(list[0].t, today)), last = new Date(Math.max(list[list.length - 1].t, today));
  const start = new Date(first.getFullYear(), first.getMonth() - 1, 1);
  const end = new Date(last.getFullYear(), last.getMonth() + 2, 1);
  const span = end - start;
  const pos = (d) => ((d - start) / span * 100).toFixed(2) + '%';
  const fmt = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const g = { list, today, start, end, pos, fmt };
  track.innerHTML = pmStyle === 'journey' ? journeyHtml(g) : calendarHtml(g);
}

function journeyHtml({ list, today, start, end, pos, fmt }) {
  const next = list.find(m => m.t > today);
  let road = `<div class="pmj-line"></div><div class="pmj-fill" style="width:${pos(today)}"></div>`;
  for (let d = new Date(start.getFullYear(), start.getMonth() + 1, 1); d < end; d.setMonth(d.getMonth() + 1)) {
    road += `<span class="pmj-month" style="left:${pos(d)}">${d.toLocaleDateString('en-GB', { month: 'short' })}</span>`;
  }
  list.forEach((m, i) => {
    const state = m.t <= today ? 'done' : (m === next ? 'next' : 'due');
    const sub = state === 'next' ? `${fmt(m.t)} · ${pmRelative(m.t, today)}` : fmt(m.t);
    road += `<div class="pmj-ms ${state} ${i % 2 ? 'down' : 'up'}" style="left:${pos(m.t)}" title="${escHtml(m.name)} — ${fmt(m.t)}">
      <span class="pmj-node">${state === 'done' ? '✓' : i + 1}</span>
      <span class="pmj-label"><b>${escHtml(m.name)}</b><small>${sub}</small></span>
    </div>`;
  });
  return road + `<div class="pmj-today" style="left:${pos(today)}"><span>Today</span><i></i></div>`;
}

// "in 14 days" / "achieved 7 months ago"
function pmRelative(t, today) {
  const days = Math.round((t - today) / 86400000), n = Math.abs(days);
  const amount = n < 45 ? `${n} day${n === 1 ? '' : 's'}` : `${Math.round(n / 30.4)} months`;
  if (days === 0) return 'today';
  return days > 0 ? `in ${amount}` : `achieved ${amount} ago`;
}

function calendarHtml({ list, today, fmt }) {
  const next = list.find(m => m.t > today);
  const key = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = new Map();
  list.forEach((m, i) => { const k = key(m.t); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push({ ...m, i }); });

  // whole calendar years from the first milestone (or today) to the last
  const y0 = Math.min(list[0].t.getFullYear(), today.getFullYear());
  const y1 = Math.max(list[list.length - 1].t.getFullYear(), today.getFullYear());
  let months = '';
  for (let y = y0; y <= y1; y++) for (let mo = 0; mo < 12; mo++) {
    const firstDay = new Date(y, mo, 1), dim = new Date(y, mo + 1, 0).getDate();
    const lead = (firstDay.getDay() + 6) % 7;                    // Monday first
    let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(w => `<span class="pmc-wd">${w}</span>`).join('');
    cells += '<span></span>'.repeat(lead);
    let hasMs = false;
    for (let d = 1; d <= dim; d++) {
      const day = new Date(y, mo, d), ms = byDay.get(key(day));
      const cls = ['pmc-day'];
      if (day < today) cls.push('past');
      if (+day === +today) cls.push('today');
      let title = +day === +today ? 'Today' : '';
      if (ms) {
        hasMs = true;
        cls.push('ms', day <= today ? 'done' : (ms.some(m => m === next || (next && m.name === next.name && +m.t === +next.t)) ? 'next' : 'due'));
        title = ms.map(m => `${m.name} — ${fmt(m.t)}`).join('\n');
      }
      cells += `<span class="${cls.join(' ')}"${title ? ` title="${escHtml(title)}"` : ''}>${d}</span>`;
    }
    const gone = new Date(y, mo + 1, 0) < today;
    months += `<div class="pmc-month${gone ? ' gone' : ''}"><h4>${firstDay.toLocaleDateString('en-GB', { month: 'short' })} <small>${y}</small>${hasMs ? '<i></i>' : ''}</h4>
      <div class="pmc-grid">${cells}</div></div>`;
  }

  const agenda = list.map((m, i) => {
    const state = m.t <= today ? 'done' : (m === next ? 'next' : 'due');
    return `<div class="pmc-item ${state}"><span class="pmc-node">${state === 'done' ? '✓' : i + 1}</span>
      <span><b>${escHtml(m.name)}</b><small>${fmt(m.t)} · ${pmRelative(m.t, today)}</small></span></div>`;
  }).join('');
  return `<div class="pmc-months">${months}</div>
    <div class="pmc-agenda"><span class="pmc-agenda-head">Agenda · ${list.filter(m => m.t <= today).length} of ${list.length} achieved</span>${agenda}</div>`;
}

document.querySelectorAll('#pmSwitch button').forEach(b => b.addEventListener('click', () => {
  pmStyle = b.dataset.style;
  try { localStorage.setItem(PM_STYLE_KEY, pmStyle); } catch (_) {}
  renderProjectMilestones(pmMilestones);
}));

renderProjectMilestones(DEMO_MILESTONES);

// Progress from PPMS (inside the milestones card): scheduled vs achieved %.
// DEMO values until PPMS is connected.
function renderPpmsProgress({ scheduled, achieved, asOf }) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const width = (id, v) => { const el = document.getElementById(id); if (el) el.style.width = (v == null ? 0 : Math.max(0, Math.min(100, v))) + '%'; };
  set('pmPpmsSched', scheduled == null ? '—' : `${scheduled}%`);
  set('pmPpmsAch', achieved == null ? '—' : `${achieved}%`);
  width('pmPpmsSchedFill', scheduled); width('pmPpmsAchFill', achieved);
  set('pmPpmsAsof', asOf ? `as of ${asOf}` : '');
  const v = document.getElementById('pmPpmsVar');
  if (!v) return;
  if (scheduled == null || achieved == null) { v.textContent = ''; v.className = 'pm-ppms-var'; return; }
  const d = achieved - scheduled;
  v.className = 'pm-ppms-var ' + (d < -2 ? 'behind' : d > 2 ? 'ahead' : 'ontrack');
  v.textContent = d < -2 ? `${-d}% behind` : d > 2 ? `${d}% ahead` : 'on track';
}

renderPpmsProgress({ scheduled: 72, achieved: 64, asOf: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) });

// ─── PROGRESS SUMMARY — KPI BOARD ─────────────
// One panel per area; every value is drawn the same way: count / total, %, bar,
// and what is still pending. DEMO figures (not a real feed) except where
// `done: null` — those show "—  Not connected yet" until they are wired.
// To connect a value: replace its numbers here (or set them from an API call
// and call renderDashboard() again). Nothing else on the page needs to change.
const DASH_ICONS = {
  iso:    '<path d="M3 7h6l3 3h9"/><path d="M3 17h9l3-3h6"/><circle cx="3" cy="7" r="1"/><circle cx="3" cy="17" r="1"/>',
  stress: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  mto:    '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
  equip:  '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  review: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  hold:   '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
};

const DASH_SECTIONS = [
  { key: 'isometrics', name: 'Isometrics', icon: 'iso', color: '#005eb8', metrics: [
    { id: 'kpi-line-modelling', label: 'Line modelling', done: 493, total: 755, word: 'modelled',
      breakdown: { title: 'By size', kind: 'progress', rows: [['≤1.5″', 93, 142], ['2″–6″', 203, 310], ['8″–12″', 134, 205], ['≥14″', 63, 98]] } },
    { id: 'kpi-gad', label: 'GAD', done: 18, total: 25, word: 'issued' },
    { id: 'kpi-iso-issued', label: 'ISO issued', done: 86, total: 112, word: 'issued',
      breakdown: { title: 'Issued by revision', kind: 'stack', rows: [['Rev 0', 41], ['Rev 1', 27], ['Rev 2', 12], ['Rev 3', 4], ['Rev 4+', 2]] } },
  ] },
  { key: 'stress', name: 'Stress', icon: 'stress', color: '#7c3aed', metrics: [
    { id: 'kpi-stress-systems', label: 'Stress systems', done: null, word: 'issued' },
    { id: 'kpi-special-support', label: 'Special support drawings', done: 9, total: 14, word: 'issued' },
  ] },
  { key: 'mto', name: 'MTO', icon: 'mto', color: '#0d9488', metrics: [
    { id: 'kpi-mr-released', label: 'MR released', done: 11, total: 18, word: 'released' },
    { id: 'kpi-mto-status', label: 'MTO status', done: null, word: 'complete',
      breakdown: { title: 'By stage', kind: 'progress', rows: [['MTO-1', null, null], ['MTO-2', null, null], ['MTO-3', null, null]] } },
  ] },
  { key: 'equipment', name: 'Equipment', icon: 'equip', color: '#d97706', metrics: [
    { id: 'kpi-nozzle', label: 'Nozzle orientation', done: 42, total: 46, word: 'issued' },
    { id: 'kpi-clip-drawings', label: 'Clip drawings', done: 67, total: 115, word: 'issued' },
    { id: 'kpi-mds-availability', label: 'MDS', done: 89, total: 120, word: 'available' },
    { id: 'kpi-vendor-drawings', label: 'Vendor drawings', done: 38, total: 81, word: 'received' },
  ] },
  { key: 'model-review', name: 'Model review', icon: 'review', color: '#005eb8', metrics: [
    { id: 'kpi-model-review', label: 'Model review status', kind: 'stages', stages: [
      ['done', 'Review done', '30%', 'Jan 5 – Apr 18, 2026'],
      ['planned', 'Planned', '60%', 'Apr 19 – Sep 30, 2026'],
      ['open', 'Still to be planned', '90%', 'Dates not yet planned'],
    ] },
    { id: 'kpi-mr-prep', label: 'Next review readiness', done: null, word: 'ready' },
  ] },
  { key: 'hold', name: 'Other dept. hold', icon: 'hold', color: '#dc2626', metrics: [
    { id: 'kpi-dept-hold', label: 'Lines on hold', value: 30, word: 'lines on hold',
      breakdown: { title: 'By department', kind: 'count', rows: [['Civil', 6], ['Structural', 11], ['Electrical', 4], ['Instrumentation', 9]] } },
  ] },
];

const fmtN = (n) => Number(n).toLocaleString('en-IN');

function dashBreakdownHtml(b) {
  if (!b) return '';
  if (b.kind === 'stack') { // one segmented bar + labelled chips (e.g. issued ISOs by revision)
    const sum = b.rows.reduce((t, r) => t + (r[1] || 0), 0) || 1;
    const seg = b.rows.map(([l, v], i) => `<i title="${escHtml(l)}: ${fmtN(v || 0)}" style="width:${((v || 0) / sum) * 100}%;opacity:${1 - i * 0.17}"></i>`).join('');
    const chips = b.rows.map(([l, v], i) => `<span class="db-chip"><i style="opacity:${1 - i * 0.17}"></i>${escHtml(l)} <b>${v == null ? '—' : fmtN(v)}</b></span>`).join('');
    return `<div class="db"><div class="db-title">${escHtml(b.title)}</div><div class="db-stack">${seg}</div><div class="db-chips">${chips}</div></div>`;
  }
  const max = b.kind === 'count' ? Math.max(1, ...b.rows.map(r => r[1] || 0)) : 0;
  const rows = b.rows.map(([label, a, total]) => {
    if (b.kind === 'count') {
      const w = Math.round(((a || 0) / max) * 100);
      return `<div class="db-row"><span class="db-l">${escHtml(label)}</span><span class="db-track"><i style="width:${w}%"></i></span><span class="db-v">${a == null ? '—' : fmtN(a)}</span></div>`;
    }
    const pct = a != null && total ? Math.round((a / total) * 100) : null;
    return `<div class="db-row" title="${escHtml(label)}${pct == null ? '' : `: ${fmtN(a)} of ${fmtN(total)}`}"><span class="db-l">${escHtml(label)}</span>`
      + `<span class="db-track"><i style="width:${pct || 0}%"></i></span>`
      + `<span class="db-v">${pct == null ? '—' : `${fmtN(a)}/${fmtN(total)}`}</span><span class="db-p">${pct == null ? '' : pct + '%'}</span></div>`;
  }).join('');
  return `<div class="db"><div class="db-title">${escHtml(b.title)}</div>${rows}</div>`;
}

function dashMetricHtml(m) {
  const head = `<div class="dm-label">${escHtml(m.label)}</div>`;
  if (m.kind === 'stages') {
    return `<div class="dm" id="${m.id}">${head}<div class="dm-stages">` + m.stages.map(([cls, label, pct, dates]) =>
      `<div class="dm-stage ${cls}"><i></i><span class="dm-stage-p">${escHtml(pct)}</span><span class="dm-stage-l">${escHtml(label)}</span><span class="dm-stage-d">${escHtml(dates)}</span></div>`).join('')
      + `</div></div>`;
  }
  if (m.value != null) { // a plain count (e.g. lines on hold)
    return `<div class="dm" id="${m.id}">${head}<div class="dm-value"><b>${fmtN(m.value)}</b><span>${escHtml(m.word)}</span></div>${dashBreakdownHtml(m.breakdown)}</div>`;
  }
  if (m.done == null) {
    return `<div class="dm dm--off" id="${m.id}">${head}<div class="dm-value"><b>—</b></div><div class="dm-bar"><i></i></div>`
      + `<div class="dm-note">Not connected yet</div></div>`; // breakdown appears once the value is connected
  }
  const pct = m.total ? Math.round((m.done / m.total) * 100) : 0;
  const left = Math.max(0, m.total - m.done);
  return `<div class="dm" id="${m.id}">${head}`
    + `<div class="dm-value"><b>${fmtN(m.done)}</b><span>/ ${fmtN(m.total)}</span><em>${pct}%</em></div>`
    + `<div class="dm-bar" title="${pct}% ${escHtml(m.word)}"><i style="width:${pct}%"></i></div>`
    + `<div class="dm-note">${escHtml(m.word)}${left ? ` · <b>${fmtN(left)}</b> pending` : ' · all done'}</div>`
    + `${dashBreakdownHtml(m.breakdown)}</div>`;
}

function renderDashboard() {
  const board = document.getElementById('dashBoard');
  if (!board) return;
  board.innerHTML = DASH_SECTIONS.map(s => {
    const n = s.metrics.length;
    return `<section class="dp" id="kpi-section-${s.key}" style="--c:${s.color};--n:${n};grid-column:span ${Math.min(n, 4)}">`
      + `<header class="dp-head"><span class="dp-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${DASH_ICONS[s.icon] || ''}</svg></span>`
      + `<h3>${escHtml(s.name)}</h3></header>`
      + `<div class="dp-body">${s.metrics.map(dashMetricHtml).join('')}</div></section>`;
  }).join('') + `<p class="dash-foot">Demo figures — each value is connected to its live source one at a time.</p>`;
}

renderDashboard();

// ─── INFO RAIL — REAL DATA (Notifications / Stored Line Lists) ──
// Unlike the demo panels above, these two info-rail cards show genuinely
// live data — the same /api/notif feed the bell/panel use, and the same
// /api/linelist/jobs endpoint dashboard.html's "Stored Line Lists" table
// reads. No arbitrary numbers here.
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function timeAgoShort(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

async function loadInfoRailNotifications() {
  const container = document.getElementById('gwNotifList');
  if (!container) return;
  try {
    const res = await fetch('/api/notif');
    const data = await res.json();
    if (!data.ok || !data.notifications || !data.notifications.length) {
      container.innerHTML = '<span class="kpi-caption">No notifications yet</span>';
      return;
    }
    container.innerHTML = data.notifications.slice(0, 4).map(n => `
      <div class="activity-row" data-notif-row style="cursor:pointer;">
        <span class="activity-dot ${n.is_read ? 'good' : 'info'}"></span>
        <span class="activity-text">${escHtml(n.title)}</span>
        <span class="activity-time">${timeAgoShort(n.created_at)}</span>
      </div>`).join('');
    container.querySelectorAll('[data-notif-row]').forEach(row => {
      row.addEventListener('click', () => document.getElementById('notifBell')?.click());
    });
  } catch (_) {
    container.innerHTML = '<span class="kpi-caption">Unable to load notifications</span>';
  }
}

// ─── RECENTLY ACCESSED — device-local, no backend ─────────────────────
// Replaces the old "Stored Line Lists" info-rail panel. Tracks clicks on
// sidebar module/sub-module links in localStorage, most-recent first,
// deduped by href (re-opening something moves it to the top instead of
// creating a duplicate row) and capped at RECENT_MAX. Nothing here is
// server data — it only reflects what's been clicked on this device.
const RECENT_KEY = 'gw-recent-access';
const RECENT_MAX = 8;

function getRecentAccess() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) { return []; }
}

function trackRecentAccess(name, href) {
  if (!href || href === '#' || !name) return;
  let list = getRecentAccess().filter((r) => r.href !== href);
  list.unshift({ name, href, ts: Date.now() });
  list = list.slice(0, RECENT_MAX);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch (_) {}
}

function loadInfoRailRecent() {
  const container = document.getElementById('gwRecentList');
  if (!container) return;
  const list = getRecentAccess();
  if (!list.length) {
    container.innerHTML = '<span class="kpi-caption">Nothing opened yet this session</span>';
    return;
  }
  container.innerHTML = list.map((r) => `
    <a class="recent-row" href="${escHtml(r.href)}" target="_blank" style="text-decoration:none;">
      <span class="recent-icon xlsx">${escHtml(r.name.slice(0, 2).toUpperCase())}</span>
      <span class="recent-text">
        <span class="recent-name">${escHtml(r.name)}</span>
        <span class="recent-sub">${timeAgoShort(new Date(r.ts).toISOString())}</span>
      </span>
    </a>`).join('');
}

// Track every sidebar module/sub-module link — plain .sys-subitem[href]
// links (the current pattern every module uses) and any .sys-item[data-url]
// row still around (launchableItems, empty today but kept future-proof).
document.querySelectorAll('.sys-subitem[href]').forEach((el) => {
  el.addEventListener('click', () => {
    trackRecentAccess(el.textContent.trim(), el.getAttribute('href'));
    loadInfoRailRecent();
  });
});
launchableItems.forEach((item) => {
  item.addEventListener('click', () => {
    trackRecentAccess(item.dataset.name || item.querySelector('.sys-code')?.textContent.trim(), item.dataset.url);
    loadInfoRailRecent();
  });
});

loadInfoRailNotifications();
loadInfoRailRecent();

// ─── QUICK LAUNCH (press "/") ─────────────────
// Open any application by typing part of its name instead of counting
// sidebar positions: "/" → type "drp" → Enter. With nothing typed the list
// starts with the apps this device opened most recently (gw-recent-access),
// numbered, so "/" then "1" reopens the last one. Items are read from the
// sidebar's own .sys-subitem links and opened by clicking that link, so the
// port / sign-in handling and Recently Accessed tracking stay exactly as is.
(function () {
  const apps = Array.from(document.querySelectorAll('.sys-subitem[href]')).map((a) => {
    const name = a.textContent.trim();
    let g = a.previousElementSibling;
    while (g && !g.classList.contains('sys-group-label')) g = g.previousElementSibling;
    const group = g ? (g.querySelector('.sgl-text') || g).textContent.trim() : '';
    const dash = name.indexOf(' - ');
    const code = dash > 0 ? name.slice(0, dash) : '';
    const title = dash > 0 ? name.slice(dash + 3) : name;
    const norm = (s) => s.toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const words = norm(title).split(' ').filter(Boolean);
    return { a, name, code, title, group, nCode: norm(code).replace(/ /g, ''), nName: norm(name),
             nGroup: norm(group), words, initials: words.map((w) => w[0]).join('') };
  });
  if (!apps.length) return;

  const overlay = document.createElement('div');
  overlay.className = 'ql-overlay';
  overlay.innerHTML = `
    <div class="ql-box" role="dialog" aria-label="Quick launch">
      <div class="ql-input-row">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input type="text" class="ql-input" placeholder="Type an application — e.g. drp, ssms, mrcs, p&amp;id, stress" autocomplete="off" spellcheck="false">
        <span class="ql-esc">ESC</span>
      </div>
      <ul class="ql-list"></ul>
      <div class="ql-foot"><span><b>↑ ↓</b> move</span><span><b>Enter</b> open</span><span><b>1–9</b> pick (empty box)</span></div>
    </div>`;
  document.body.appendChild(overlay);
  const input = overlay.querySelector('.ql-input');
  const list = overlay.querySelector('.ql-list');
  let shown = [];
  let sel = 0;

  function score(app, q) {
    if (!q) return 1;
    const qs = q.replace(/ /g, '');
    if (app.nCode && app.nCode.startsWith(qs)) return 100;
    if (app.initials.startsWith(qs) && qs.length > 1) return 85;
    if (app.words.some((w) => w.startsWith(qs))) return 70;
    if (app.nName.includes(q)) return 50;
    if (app.nGroup.split(' ').some((w) => w.startsWith(qs)) || app.nGroup.includes(q)) return 30;
    return 0;
  }

  function render() {
    const q = input.value.toLowerCase().replace(/&/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const recent = getRecentAccess().map((r) => r.name);
    const rank = (app) => { const i = recent.indexOf(app.name); return i < 0 ? 99 : i; };
    shown = apps.map((app) => ({ app, s: score(app, q), r: rank(app) }))
      .filter((x) => x.s > 0)
      .sort((x, y) => (y.s - x.s) || (x.r - y.r))
      .map((x) => x.app);
    if (!q) shown.sort((x, y) => rank(x) - rank(y)); // empty box: recent first, then sidebar order
    sel = Math.min(sel, Math.max(shown.length - 1, 0));
    list.innerHTML = shown.length ? shown.map((app, i) => `
      <li class="ql-item${i === sel ? ' active' : ''}" data-i="${i}">
        ${!q && i < 9 ? `<span class="ql-num">${i + 1}</span>` : ''}
        ${app.code ? `<span class="ql-code">${escHtml(app.code)}</span>` : ''}
        <span class="ql-name">${escHtml(app.title)}</span>
        ${rank(app) < 99 ? '<span class="ql-recent">recent</span>' : ''}
        <span class="ql-group">${escHtml(app.group)}</span>
      </li>`).join('') : '<li class="ql-empty">No application matches</li>';
    const act = list.querySelector('.ql-item.active');
    if (act) act.scrollIntoView({ block: 'nearest' });
  }

  function open() {
    input.value = '';
    sel = 0;
    render();
    overlay.classList.add('open');
    input.focus();
  }
  function close() { overlay.classList.remove('open'); input.blur(); }
  function launch(i) {
    const app = shown[i];
    if (!app) return;
    close();
    app.a.click();
  }
  window.__openQuickLaunch = open;

  input.addEventListener('input', () => { sel = 0; render(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, shown.length - 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); render(); }
    else if (e.key === 'Enter') { e.preventDefault(); launch(sel); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (!input.value && /^[1-9]$/.test(e.key)) { e.preventDefault(); launch(parseInt(e.key, 10) - 1); }
  });
  list.addEventListener('mousemove', (e) => {
    const li = e.target.closest('.ql-item');
    if (li && +li.dataset.i !== sel) { sel = +li.dataset.i; render(); }
  });
  list.addEventListener('click', (e) => {
    const li = e.target.closest('.ql-item');
    if (li) launch(+li.dataset.i);
  });
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });

  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return;
    e.preventDefault();
    open();
  });

  const trigger = document.getElementById('quickLaunchHint');
  if (trigger) trigger.addEventListener('click', open);
})();

// ─── COLLAPSED SIDEBAR STRIP — group icons open a small app menu ─────
// When the sidebar is folded to its thin strip, each system group shows only
// its icon. Clicking one opens a menu beside the strip with that group's apps
// (the sidebar's own links are clicked, so ports / sign-in / Recently Accessed
// stay the same). The search icon opens Quick launch.
(function () {
  const layout = document.getElementById('layout');
  const sidebar = document.querySelector('.sidebar');
  if (!layout || !sidebar) return;

  const fly = document.createElement('div');
  fly.className = 'sb-flyout';
  fly.setAttribute('role', 'menu');
  document.body.appendChild(fly);
  let openFor = null;
  let items = [];

  function close() {
    fly.classList.remove('open');
    if (openFor) openFor.classList.remove('flyout-open');
    openFor = null;
  }
  function open(label) {
    items = [];
    let sib = label.nextElementSibling;
    while (sib && sib.classList.contains('sys-subitem')) { items.push(sib); sib = sib.nextElementSibling; }
    fly.innerHTML = `<div class="sb-flyout-title">${escHtml(label.title || label.textContent.trim())}</div>`
      + items.map((el, i) => el.tagName === 'A'
        ? `<button type="button" class="sb-flyout-item" role="menuitem" data-i="${i}">${escHtml(el.textContent.trim())}</button>`
        : `<span class="sb-flyout-item soon" title="Not yet available">${escHtml(el.textContent.trim())}</span>`).join('');
    fly.classList.add('open');
    const r = label.getBoundingClientRect();
    fly.style.left = Math.round(sidebar.getBoundingClientRect().right + 8) + 'px';
    fly.style.top = Math.round(Math.max(8, Math.min(r.top - 6, window.innerHeight - fly.offsetHeight - 8))) + 'px';
    if (openFor) openFor.classList.remove('flyout-open');
    openFor = label;
    label.classList.add('flyout-open');
  }

  // capture phase: in the strip a group click opens the menu instead of folding/unfolding the group
  sidebar.addEventListener('click', (e) => {
    if (!layout.classList.contains('sidebar-collapsed')) return;
    const label = e.target.closest('.sys-group-label');
    if (!label) return;
    e.preventDefault();
    e.stopPropagation();
    if (openFor === label) close(); else open(label);
  }, true);

  fly.addEventListener('click', (e) => {
    const b = e.target.closest('button.sb-flyout-item');
    if (!b) return;
    const a = items[+b.dataset.i];
    close();
    if (a) a.click();
  });
  document.addEventListener('mousedown', (e) => {
    if (fly.classList.contains('open') && !fly.contains(e.target) && !e.target.closest('.sys-group-label')) close();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  window.addEventListener('resize', close);
  new MutationObserver(close).observe(layout, { attributes: true, attributeFilter: ['class'] });

  const search = document.getElementById('sidebarRailSearch');
  if (search) search.addEventListener('click', () => { if (window.__openQuickLaunch) window.__openQuickLaunch(); });
})();
