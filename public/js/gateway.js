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

    const sidebarEl = document.getElementById('sidebarUser');
    if (sidebarEl && me && me.name) sidebarEl.textContent = `${me.name} (${me.id})`.toUpperCase().slice(0, 24);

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

  toggleBtn.addEventListener('click', () => {
    if (isMobile()) {
      layout.classList.toggle('sidebar-open');
    } else {
      layout.classList.toggle('sidebar-collapsed');
    }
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
    return h < 12 ? 'Morning' : h < 18 ? 'Afternoon' : 'Evening';
  }
  function renderProgressHero() {
    if (!heroTitle || !heroSub) return;
    heroTitle.classList.add('hero-title--greeting');
    heroTitle.innerHTML = 'Good <span id="heroGreetPeriod"></span>, <span id="heroGreetName"></span>! <span class="hero-wave">👋</span>';
    document.getElementById('heroGreetPeriod').textContent = getGreetingPeriod();
    document.getElementById('heroGreetName').textContent = greetingName || 'there';
    heroSub.textContent = "Here's what's happening with your projects today.";
  }

  const VIEW_META = {
    pending:    { title: 'PENDING <span class="accent-word">WORKS</span>',
                  sub: 'Open tasks across the project — sample data, not connected to a real queue yet.' },
    monitoring: { title: '<span class="accent-word">MONITORING</span>',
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
      icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>';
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

// ─── PROGRESS SUMMARY — DEMO DATA REVEAL ──────
// Arbitrary illustrative numbers, not a real feed. Populated 2s after load
// so the mosaic reads as a working dashboard for presentation purposes —
// see KPI-connection plan in project memory for the real, one-at-a-time
// backend wiring this will eventually be replaced with.
function setGauge(tileId, percent, circumference, mainText, smallText, captionId, captionText) {
  const tile = document.getElementById(tileId);
  if (!tile) return;
  const sweep = tile.querySelector('.kpi-ring-sweep');
  if (sweep) {
    const arc = +(circumference * percent / 100).toFixed(1);
    const rest = +(circumference - arc).toFixed(1);
    sweep.style.animation = 'none';
    sweep.style.transition = 'none';
    sweep.setAttribute('stroke-dasharray', `${arc} ${rest}`);
  }
  const valueEl = tile.querySelector('.kpi-gauge-value');
  if (valueEl && mainText != null) {
    valueEl.firstChild.textContent = mainText;
    const small = valueEl.querySelector('small');
    if (small && smallText) small.textContent = smallText;
  }
  if (captionId && captionText) {
    const cap = document.getElementById(captionId);
    if (cap) cap.textContent = captionText;
  }
}

function setStackedBars(tileId, buckets) {
  // buckets: [[modelled, total], ...] — bar height reflects each bucket's
  // total (scaled against the largest bucket), split internally into a
  // bright "modelled" segment and a dim "remaining" segment.
  const maxTotal = Math.max(...buckets.map(b => b[1]));
  document.querySelectorAll(`#${tileId} .bar-col`).forEach((col, i) => {
    const bucket = buckets[i];
    if (!bucket) return;
    const [modelled, total] = bucket;
    const remaining = total - modelled;
    const stack = col.querySelector('.bar-stack');
    if (!stack) return;
    stack.style.height = Math.round((total / maxTotal) * 88) + '%';
    stack.querySelector('.bar-remaining').style.height = Math.round((remaining / total) * 100) + '%';
    stack.querySelector('.bar-modelled').style.height = Math.round((modelled / total) * 100) + '%';
    const val = document.createElement('span');
    val.className = 'bar-value';
    val.textContent = `${modelled}/${total}`;
    col.insertBefore(val, stack);
  });
}

function setBarChart(tileId, values, captionId, captionText) {
  const max = Math.max(...values);
  document.querySelectorAll(`#${tileId} .bar-col`).forEach((col, i) => {
    const bar = col.querySelector('.bar');
    if (!bar || values[i] == null) return;
    bar.style.height = Math.round((values[i] / max) * 88) + '%';
    const val = document.createElement('span');
    val.className = 'bar-value';
    val.textContent = values[i];
    col.insertBefore(val, bar);
  });
  if (captionId && captionText) {
    const cap = document.getElementById(captionId);
    if (cap) cap.textContent = captionText;
  }
}

function revealDemoData() {
  setGauge('kpi-special-support', 64, 226.2, '9/14', 'issued', 'kpi-special-support-caption', '64% issued');
  setGauge('kpi-gad', 72, 226.2, '18/25', 'issued', 'kpi-gad-caption', '72% issued');
  setGauge('kpi-nozzle', 91, 226.2, '42/46', 'issued', 'kpi-nozzle-caption', '91% issued');
  setGauge('kpi-clip-drawings', 58, 226.2, '58%', null, 'kpi-clip-drawings-caption', '67 / 115 issued');
  setGauge('kpi-mds-availability', 74, 226.2, '74%', null, 'kpi-mds-availability-caption', '89 / 120 available');
  setGauge('kpi-vendor-drawings', 47, 226.2, '47%', null, 'kpi-vendor-drawings-caption', '38 / 81 received');
  setGauge('kpi-mr-released', 61, 226.2, '11/18', 'released', 'kpi-mr-released-caption', '61% released');

  // Model Review Status — milestone timeline
  const mrBar = document.querySelector('#kpi-model-review .kpi-milestone-bar');
  if (mrBar) {
    mrBar.querySelector('.done').style.width = '30%';
    mrBar.querySelector('.planned').style.width = '30%';
    mrBar.querySelector('.unplanned').style.width = '30%';
  }
  document.getElementById('kpi-mr-done-pct').textContent = '30%';
  document.getElementById('kpi-mr-done-dates').textContent = 'Jan 5 – Apr 18, 2026';
  document.getElementById('kpi-mr-planned-pct').textContent = '60%';
  document.getElementById('kpi-mr-planned-dates').textContent = 'Apr 19 – Sep 30, 2026';
  document.getElementById('kpi-mr-unplanned-pct').textContent = '90%';
  document.getElementById('kpi-mr-unplanned-dates').textContent = 'Dates not yet planned';

  // ISO Issued / Total ISO — revision-wise breakdown (Rev 0..Rev 4+)
  setBarChart('kpi-iso-issued', [41, 27, 12, 4, 2], 'kpi-iso-issued-caption', '86 of 112 total · 77% issued');

  // Line Modelling Status — modelled/total headline + per-size-range stacked bars
  document.getElementById('kpi-lm-fraction').textContent = '493 / 755';
  setStackedBars('kpi-line-modelling', [[93, 142], [203, 310], [134, 205], [63, 98]]);
  const lmCaption = document.getElementById('kpi-line-modelling-caption');
  if (lmCaption) lmCaption.textContent = '65% modelled overall';

  // Other Departments Hold — labels, counts, bar widths
  const deptData = [['Civil', 32, 6], ['Structural', 58, 11], ['Electrical', 20, 4], ['Instrumentation', 46, 9]];
  const deptMax = Math.max(...deptData.map(d => d[1]));
  document.querySelectorAll('#kpi-dept-hold .kpi-hbar-row').forEach((row, i) => {
    const [name, pct, count] = deptData[i] || [];
    if (!name) return;
    const label = document.createElement('span');
    label.className = 'kpi-hbar-label';
    label.textContent = name;
    row.insertBefore(label, row.firstChild);
    const fill = row.querySelector('.kpi-hbar-fill');
    if (fill) fill.style.width = Math.round((pct / deptMax) * 100) + '%';
    const countEl = document.createElement('span');
    countEl.className = 'kpi-hbar-count';
    countEl.textContent = count;
    row.appendChild(countEl);
  });
  const deptCaption = document.getElementById('kpi-dept-hold-caption');
  if (deptCaption) deptCaption.textContent = '30 lines on hold across 4 departments';
}

setTimeout(revealDemoData, 2000);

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
