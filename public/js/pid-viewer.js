// ═══ P&ID viewer + comments (pid-index.html) ═════════════════════════════════
// Draws the P&ID inside the page with pdf.js (public/vendor/pdfjs), so comments
// can be marked on it: a numbered pin, optionally with a box around an area.
// Comments are only recorded (no closing); the author may withdraw their own.
// ← → previous / next P&ID in the order of the table the viewer was opened from.
// Positions are stored as fractions (0–1) of the page → independent of zoom.
//
// Uses from pid-index.js: _shown (rows as listed), escHtml(), pidCommentsChanged().

(function () {
  const PDFJS = '/vendor/pdfjs/pdf.min.js';
  const WORKER = '/vendor/pdfjs/pdf.worker.min.js';
  const MAX_CANVAS_PIXELS = 24e6;   // beyond this a page is drawn smaller and stretched (memory)
  let pdfjsLib = null;

  const S = {
    list: [], idx: -1, row: null,
    doc: null, pages: [],            // [{ num, w, h, wrap, canvas, marks }]
    zoom: 'fit', scale: 1,
    mode: 'view',                    // view | pin | box
    comments: [], categories: [], me: null,
    token: 0, renderTimer: null,
    form: null,                      // { page, x, y, box, el }
    lastCategory: '',
    jobIdx: {},                      // job_no → Promise<Map pid_name → row> (whole job, active)
    trail: [],                       // where "Back" returns to: [{ list, idx, zoom, l, t }]
    restore: null,                   // zoom + scroll to put back after a Back
    cameFrom: null,                  // pid_name we jumped from → its connector gets highlighted
  };
  const $ = (id) => document.getElementById(id);
  const esc = (s) => (typeof escHtml === 'function' ? escHtml(s) : String(s == null ? '' : s));
  const fmtWhen = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const pdfUrl = (path) => '/uploads/' + String(path).split('/').map(encodeURIComponent).join('/');

  async function lib() {
    if (!pdfjsLib) {
      pdfjsLib = await import(PDFJS);
      pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER;
    }
    return pdfjsLib;
  }

  // ── open / navigate ─────────────────────────────────────────────────────────
  window.pdfvOpen = function (table, id) {
    S.list = ((typeof _shown !== 'undefined' && _shown[table]) || []).filter((r) => r.current_file_path);
    S.idx = S.list.findIndex((r) => r.id === id);
    if (S.idx < 0) return;
    S.trail = [];
    S.cameFrom = null;
    S.restore = null;
    $('pdfViewer').hidden = false;
    document.body.style.overflow = 'hidden';
    setMode('view');
    show();
  };

  function step(d) {
    const n = S.idx + d;
    if (n < 0 || n >= S.list.length) return;
    if (!confirmDropForm()) return;
    S.idx = n;
    show();
  }

  function close() {
    if (!confirmDropForm()) return;
    S.token++;
    $('pdfViewer').hidden = true;
    $('pdfvPages').innerHTML = '';
    if (S.doc) { S.doc.destroy(); S.doc = null; }
    document.body.style.overflow = '';
  }

  async function show() {
    const r = S.list[S.idx];
    if (!r) return;
    S.row = r;
    const token = ++S.token;
    closeForm();
    const url = pdfUrl(r.current_file_path);
    $('pdfvName').textContent = r.pid_name;
    const when = r.current_uploaded_at ? new Date(r.current_uploaded_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    $('pdfvMeta').textContent = [r.current_rev_label ? 'Rev ' + r.current_rev_label : '', r.description || '', when ? 'uploaded ' + when : ''].filter(Boolean).join('  ·  ');
    $('pdfvPos').textContent = `${S.idx + 1} of ${S.list.length}`;
    $('pdfvOpen').href = url;
    $('pdfvDownload').href = url;
    $('pdfvDownload').setAttribute('download', r.current_file_name || r.pid_name + '.pdf');
    const prev = S.list[S.idx - 1], next = S.list[S.idx + 1];
    document.querySelectorAll('.pdfv-prev').forEach((b) => { b.disabled = !prev; b.title = prev ? 'Previous: ' + prev.pid_name + ' (←)' : 'This is the first P&ID'; });
    document.querySelectorAll('.pdfv-next').forEach((b) => { b.disabled = !next; b.title = next ? 'Next: ' + next.pid_name + ' (→)' : 'This is the last P&ID'; });
    drawTrail();
    $('pdfvLinks').textContent = 'finding links…';

    const pagesEl = $('pdfvPages');
    pagesEl.innerHTML = '<div class="pdfv-loading">Loading drawing…</div>';
    $('pdfvList').innerHTML = '<div class="pdfv-empty">Loading comments…</div>';
    if (S.doc) { S.doc.destroy(); S.doc = null; }
    S.pages = [];

    loadComments(r.id, token);
    try {
      const L = await lib();
      const doc = await L.getDocument({ url }).promise;
      if (token !== S.token) { doc.destroy(); return; }
      S.doc = doc;
      pagesEl.innerHTML = '';
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        if (token !== S.token) return;
        const vp = page.getViewport({ scale: 1 });
        const wrap = document.createElement('div');
        wrap.className = 'pdfv-page';
        wrap.dataset.page = n;
        const canvas = document.createElement('canvas');
        const links = document.createElement('div');
        links.className = 'pdfv-links';
        const marks = document.createElement('div');
        marks.className = 'pdfv-marks';
        wrap.append(canvas, links, marks);
        pagesEl.appendChild(wrap);
        S.pages.push({ num: n, page, w: vp.width, h: vp.height, wrap, canvas, links, marks, drawnScale: 0 });
      }
      const rs = S.restore;
      S.restore = null;
      if (rs) S.zoom = rs.zoom;
      layout();
      const sc = $('pdfvScroll');
      if (rs) { sc.scrollLeft = rs.l; sc.scrollTop = rs.t; } else sc.scrollTo(0, 0);
      drawMarks();
      findLinks(token);
    } catch (e) {
      console.error('P&ID render error:', e);
      if (token === S.token) pagesEl.innerHTML = `<div class="pdfv-loading">This drawing could not be shown here. <a href="${esc(url)}" target="_blank" rel="noopener">Open it in a new tab</a>.</div>`;
    }
  }

  // ── links between P&IDs (off-page connector boxes) ─────────────────────────
  // Every reference like "101-11186" (or the full B862-79-41-101-11186) on the
  // sheet that is a P&ID of the same job in the index becomes a clickable area.
  // Line numbers / tags that merely look alike (101-04501 …) match no P&ID, so
  // the index itself is the filter. Click → that P&ID; Back → where you were.
  const REF = /(?:\b([A-Z]\d{3}-\d{2}-\d{2})-)?\b(\d{3})-(\d{5}[A-Z]?(?:-\d{1,2})?)(?![\w-]*\d{3,})/g;
  const shortName = (n) => String(n).split('-').slice(3).join('-') || n;

  function jobIndex(jobNo) {
    if (!S.jobIdx[jobNo]) {
      S.jobIdx[jobNo] = fetch('/api/pid/master-index/with-status?' + new URLSearchParams({ jobNo, status: 'active' }))
        .then((r) => r.json())
        .then((d) => new Map((d.ok ? d.rows || [] : []).map((r) => [r.pid_name, r])))
        .catch((e) => { delete S.jobIdx[jobNo]; throw e; });
    }
    return S.jobIdx[jobNo];
  }

  // page-fraction rectangle of characters [from, from+len) of a text item (any rotation)
  function textRect(L, vp, it, from, len) {
    const n = Math.max(1, it.str.length);
    const tx = L.Util.transform(vp.transform, it.transform);
    const ang = Math.atan2(tx[1], tx[0]);
    const ux = Math.cos(ang), uy = Math.sin(ang);
    const fh = Math.hypot(tx[2], tx[3]) || 8;
    const s0 = (it.width * from) / n, s1 = (it.width * (from + len)) / n;
    const xs = [], ys = [];
    [s0, s1].forEach((s) => [-0.25 * fh, 1.05 * fh].forEach((h) => {
      xs.push(tx[4] + ux * s + uy * h);
      ys.push(tx[5] + uy * s - ux * h);
    }));
    const pad = 1.5;
    return { x: (Math.min(...xs) - pad) / vp.width, y: (Math.min(...ys) - pad) / vp.height,
             w: (Math.max(...xs) - Math.min(...xs) + 2 * pad) / vp.width, h: (Math.max(...ys) - Math.min(...ys) + 2 * pad) / vp.height };
  }
  const union = (a, b) => {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  };

  function resolveRef(m, prefix, idx) {
    const base = `${m[1] || prefix}-${m[2]}-${m[3]}`;
    if (idx.has(base)) return base;
    const noSuffix = base.replace(/-\d{1,2}$/, '');   // "101-11186-1" written for sheet 1 of 11186
    return noSuffix !== base && idx.has(noSuffix) ? noSuffix : null;
  }

  async function findLinks(token) {
    const row = S.row;
    if (!row) return;
    const prefix = row.pid_name.split('-').slice(0, 3).join('-');
    let idx;
    try { idx = await jobIndex(row.job_no); } catch (e) { $('pdfvLinks').textContent = 'links unavailable'; return; }
    const L = await lib();
    let count = 0;
    const backs = [];
    for (const p of S.pages) {
      const tc = await p.page.getTextContent();
      if (token !== S.token) return;
      const vp = p.page.getViewport({ scale: 1 });
      const items = tc.items.filter((it) => it.str && it.str.trim());
      const found = [];
      const add = (name, rect) => {
        if (name === row.pid_name) return;
        if (found.some((f) => f.name === name && Math.abs(f.rect.x - rect.x) < 0.002 && Math.abs(f.rect.y - rect.y) < 0.002)) return;
        found.push({ name, rect });
      };
      items.forEach((it, i) => {
        for (const m of it.str.matchAll(REF)) {
          const name = resolveRef(m, prefix, idx);
          if (name) add(name, textRect(L, vp, it, m.index, m[0].length));
        }
        // reference split over two text pieces: "101-" + "11186" or "101" + "-11186"
        const nx = items[i + 1];
        if (!nx) return;
        const tail = it.str.match(/(\d{3}-?)\s*$/), head = nx.str.match(/^\s*(-?\d{5}[A-Z]?(?:-\d{1,2})?)/);
        if (!tail || !head || (tail[1].endsWith('-') === head[1].startsWith('-'))) return;
        const joined = (tail[1] + head[1]).replace('--', '-');
        const m = [...joined.matchAll(REF)][0];
        if (!m) return;
        const name = resolveRef(m, prefix, idx);
        if (!name) return;
        const r1 = textRect(L, vp, it, it.str.length - tail[0].length, tail[0].length);
        const r2 = textRect(L, vp, nx, 0, head[0].length);
        if (Math.abs(r1.y - r2.y) > 0.02 && Math.abs(r1.x - r2.x) > 0.02) return;   // not next to each other
        add(name, union(r1, r2));
      });
      p.links.innerHTML = '';
      found.forEach(({ name, rect }) => {
        const t = idx.get(name);
        const a = document.createElement('div');
        a.className = 'pdfv-link' + (t.current_file_path ? '' : ' none') + (name === S.cameFrom ? ' back' : '');
        a.dataset.target = name;
        Object.assign(a.style, { left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.w * 100 + '%', height: rect.h * 100 + '%' });
        a.title = t.current_file_path
          ? `Go to ${name}${t.current_rev_label ? ' (Rev ' + t.current_rev_label + ')' : ''}${t.description ? '\n' + t.description : ''}`
          : `${name} — in the index, but its drawing is not uploaded yet`;
        p.links.appendChild(a);
        if (name === S.cameFrom) backs.push(a);
        count++;
      });
    }
    $('pdfvLinks').textContent = count ? `${count} P&ID link${count === 1 ? '' : 's'}` : 'no P&ID links';
    if (backs.length && !S.keepView) {
      // land on the connector that leads back to the sheet we came from
      setTimeout(() => backs[0].scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }), 150);
    }
    S.cameFrom = null;
    S.keepView = false;
  }

  async function follow(name) {
    let idx;
    try { idx = await jobIndex(S.row.job_no); } catch (e) { return; }
    const t = idx.get(name);
    if (!t) return;
    if (!t.current_file_path) { toast(`${name} is in the P&ID index, but its drawing is not uploaded yet.`); return; }
    if (!confirmDropForm()) return;
    const sc = $('pdfvScroll');
    S.trail.push({ list: S.list, idx: S.idx, zoom: S.zoom, l: sc.scrollLeft, t: sc.scrollTop });
    S.cameFrom = S.row.pid_name;
    let i = S.list.findIndex((r) => r.id === t.id);
    if (i < 0) {
      // not in the list the viewer was opened from (other unit / filtered): browse the whole job
      S.list = [...idx.values()].filter((r) => r.current_file_path)
        .sort((a, b) => a.pid_name.localeCompare(b.pid_name, undefined, { numeric: true }));
      i = S.list.findIndex((r) => r.id === t.id);
    }
    S.idx = i;
    show();
  }

  function goBack() {
    const b = S.trail[S.trail.length - 1];
    if (!b || !confirmDropForm()) return;
    S.trail.pop();
    S.list = b.list;
    S.idx = b.idx;
    S.restore = { zoom: b.zoom, l: b.l, t: b.t };
    S.cameFrom = S.row.pid_name;   // flash the box that was clicked, without moving the view
    S.keepView = true;
    show();
  }

  function drawTrail() {
    const back = $('pdfvBack');
    const last = S.trail[S.trail.length - 1];
    back.hidden = !last;
    if (last) {
      const from = last.list[last.idx];
      back.textContent = '◀ Back to ' + shortName(from ? from.pid_name : '');
      back.title = 'Back to ' + (from ? from.pid_name : '') + ' (Backspace)';
    }
    const path = S.trail.map((b) => b.list[b.idx]).filter(Boolean).map((r) => shortName(r.pid_name));
    $('pdfvTrail').textContent = path.length ? [...path.slice(-3), shortName(S.row.pid_name)].join(' › ') : '';
  }

  let toastTimer = null;
  function toast(msg) {
    const t = $('pdfvToast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
  }

  // ── zoom + render ──────────────────────────────────────────────────────────
  function fitScale() {
    const sc = $('pdfvScroll');
    const first = S.pages[0];
    if (!first) return 1;
    const w = sc.clientWidth - 32, h = sc.clientHeight - 32;
    return Math.max(0.1, Math.min(w / first.w, h / first.h));
  }
  function layout() {
    S.scale = S.zoom === 'fit' ? fitScale() : S.zoom;
    $('pdfvZoomVal').textContent = Math.round(S.scale * 100) + '%';
    S.pages.forEach((p) => {
      p.wrap.style.width = Math.round(p.w * S.scale) + 'px';
      p.wrap.style.height = Math.round(p.h * S.scale) + 'px';
    });
    clearTimeout(S.renderTimer);
    S.renderTimer = setTimeout(renderAll, 120);
  }
  async function renderAll() {
    const token = S.token;
    const dpr = window.devicePixelRatio || 1;
    for (const p of S.pages) {
      let s = S.scale * dpr;
      if (p.w * s * p.h * s > MAX_CANVAS_PIXELS) s = Math.sqrt(MAX_CANVAS_PIXELS / (p.w * p.h));
      if (Math.abs(p.drawnScale - s) < 0.001) continue;
      const vp = p.page.getViewport({ scale: s });
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      try {
        if (p.task) p.task.cancel();
        p.task = p.page.render({ canvasContext: c.getContext('2d'), viewport: vp });
        await p.task.promise;
      } catch (e) {
        if (e && e.name === 'RenderingCancelledException') continue;
        throw e;
      }
      if (token !== S.token) return;
      p.wrap.replaceChild(c, p.canvas);
      p.canvas = c;
      p.drawnScale = s;
    }
  }
  function setZoom(z, anchor) {
    const sc = $('pdfvScroll');
    const old = S.scale;
    const next = z === 'fit' ? 'fit' : Math.max(0.1, Math.min(6, z));
    // keep the point under the mouse (or the centre) in place
    const ax = anchor ? anchor.x : sc.clientWidth / 2, ay = anchor ? anchor.y : sc.clientHeight / 2;
    const cx = (sc.scrollLeft + ax) / old, cy = (sc.scrollTop + ay) / old;
    S.zoom = next;
    layout();
    sc.scrollLeft = cx * S.scale - ax;
    sc.scrollTop = cy * S.scale - ay;
  }

  // ── comments ───────────────────────────────────────────────────────────────
  async function loadComments(masterIndexId, token) {
    try {
      const r = await fetch(`/api/pid/master-index/${masterIndexId}/comments`);
      const d = await r.json();
      if (token !== S.token) return;
      if (!d.ok) throw new Error(d.error || 'failed');
      S.comments = d.comments || [];
      S.categories = d.categories || [];
      S.me = d.me;
    } catch (e) {
      console.error('comments load error:', e);
      if (token !== S.token) return;
      S.comments = [];
      $('pdfvList').innerHTML = '<div class="pdfv-empty">Comments could not be loaded.</div>';
      return;
    }
    drawMarks();
    drawList();
  }

  const onThisDrawing = (c) => S.row && c.document_id === S.row.current_doc_id;

  function drawMarks() {
    S.pages.forEach((p) => { p.marks.innerHTML = ''; });
    S.comments.filter(onThisDrawing).forEach((c) => {
      const p = S.pages.find((pg) => pg.num === c.page) || S.pages[0];
      if (!p) return;
      const tip = `#${c.seq} · ${c.category} — ${c.comment}\n${c.created_by_name || c.created_by} · ${fmtWhen(c.created_at)}`;
      if (c.box_w) {
        const b = document.createElement('div');
        b.className = 'pdfv-box';
        b.dataset.id = c.id;
        Object.assign(b.style, { left: c.box_x * 100 + '%', top: c.box_y * 100 + '%', width: c.box_w * 100 + '%', height: c.box_h * 100 + '%' });
        b.title = tip;
        p.marks.appendChild(b);
      }
      const pin = document.createElement('div');
      pin.className = 'pdfv-pin';
      pin.dataset.id = c.id;
      pin.style.left = c.x * 100 + '%';
      pin.style.top = c.y * 100 + '%';
      pin.textContent = c.seq;
      pin.title = tip;
      p.marks.appendChild(pin);
    });
  }

  function drawList() {
    const here = S.comments.filter(onThisDrawing);
    const older = S.comments.filter((c) => !onThisDrawing(c));
    $('pdfvCount').textContent = S.comments.length;
    const item = (c, old) => `<div class="pdfv-item${old ? ' old' : ''}" data-id="${c.id}">
        <div class="pdfv-item-top"><span class="pdfv-no">${c.seq}</span><span class="pdfv-cat">${esc(c.category)}</span>
          ${old ? `<span class="pdfv-oldrev">on Rev ${esc(c.rev_label || '?')}</span>` : ''}
          ${c.box_w ? '<span class="pdfv-kind">Box</span>' : ''}
          ${c.created_by === S.me ? `<button type="button" class="pdfv-del" data-id="${c.id}" title="Withdraw my comment">Withdraw</button>` : ''}</div>
        <div class="pdfv-text">${esc(c.comment)}</div>
        <div class="pdfv-by">${esc(c.created_by_name || c.created_by)} · ${esc(fmtWhen(c.created_at))}</div>
      </div>`;
    let html = '';
    if (!S.comments.length) html = '<div class="pdfv-empty">No comments on this P&amp;ID yet.<br>Choose <b>Pin</b> or <b>Box</b> above, then click (or drag) on the drawing.</div>';
    html += here.map((c) => item(c, false)).join('');
    if (older.length) html += `<div class="pdfv-sub">On earlier revisions (${older.length})</div>` + older.map((c) => item(c, true)).join('');
    $('pdfvList').innerHTML = html;
  }

  function focusComment(id) {
    const c = S.comments.find((x) => x.id === id);
    if (!c) return;
    document.querySelectorAll('.pdfv-item.on, .pdfv-pin.on, .pdfv-box.on').forEach((e) => e.classList.remove('on'));
    const li = document.querySelector(`.pdfv-item[data-id="${id}"]`);
    if (li) li.classList.add('on');
    if (!onThisDrawing(c)) return;
    const pin = document.querySelector(`.pdfv-pin[data-id="${id}"]`);
    const box = document.querySelector(`.pdfv-box[data-id="${id}"]`);
    [pin, box].forEach((e) => e && e.classList.add('on'));
    if (pin) pin.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }

  // ── marking: pin (click) / box (drag) → form ───────────────────────────────
  function setMode(m) {
    S.mode = m;
    document.querySelectorAll('.pdfv-mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
    $('pdfViewer').dataset.mode = m;
  }
  function pointOn(pageEl, e) {
    const r = pageEl.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  }

  let drag = null;   // box drawing or panning
  function onDown(e) {
    if (e.button !== 0 || e.target.closest('.pdfv-form')) return;
    const pageEl = e.target.closest('.pdfv-page');
    const sc = $('pdfvScroll');
    if (S.mode === 'view' || !pageEl) {
      if (e.target.closest('.pdfv-pin, .pdfv-box, .pdfv-link')) return;
      drag = { pan: true, x: e.clientX, y: e.clientY, l: sc.scrollLeft, t: sc.scrollTop };
      sc.classList.add('panning');
      e.preventDefault();
      return;
    }
    if (S.form && !confirmDropForm()) return;
    closeForm();
    const p0 = pointOn(pageEl, e);
    if (S.mode === 'pin') { openForm(pageEl, p0, null); e.preventDefault(); return; }
    const ghost = document.createElement('div');
    ghost.className = 'pdfv-box ghost';
    pageEl.querySelector('.pdfv-marks').appendChild(ghost);
    drag = { box: true, pageEl, p0, ghost };
    e.preventDefault();
  }
  function onMove(e) {
    if (!drag) return;
    if (drag.pan) {
      const sc = $('pdfvScroll');
      sc.scrollLeft = drag.l - (e.clientX - drag.x);
      sc.scrollTop = drag.t - (e.clientY - drag.y);
      return;
    }
    const p = pointOn(drag.pageEl, e);
    const x = Math.min(drag.p0.x, p.x), y = Math.min(drag.p0.y, p.y);
    Object.assign(drag.ghost.style, { left: x * 100 + '%', top: y * 100 + '%', width: Math.abs(p.x - drag.p0.x) * 100 + '%', height: Math.abs(p.y - drag.p0.y) * 100 + '%' });
  }
  function onUp(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    $('pdfvScroll').classList.remove('panning');
    if (d.pan) return;
    const p = pointOn(d.pageEl, e);
    const box = { x: Math.min(d.p0.x, p.x), y: Math.min(d.p0.y, p.y), w: Math.abs(p.x - d.p0.x), h: Math.abs(p.y - d.p0.y) };
    const rect = d.pageEl.getBoundingClientRect();
    const tiny = box.w * rect.width < 8 || box.h * rect.height < 8;
    if (tiny) { d.ghost.remove(); openForm(d.pageEl, d.p0, null); return; }
    openForm(d.pageEl, { x: box.x, y: box.y }, box, d.ghost);
  }

  function openForm(pageEl, at, box, ghost) {
    const marks = pageEl.querySelector('.pdfv-marks');
    const pin = document.createElement('div');
    pin.className = 'pdfv-pin new';
    pin.style.left = at.x * 100 + '%';
    pin.style.top = at.y * 100 + '%';
    pin.textContent = '+';
    marks.appendChild(pin);
    const f = document.createElement('div');
    f.className = 'pdfv-form';
    f.style.left = at.x * 100 + '%';
    f.style.top = at.y * 100 + '%';
    if (at.x > 0.6) f.classList.add('left');
    if (at.y > 0.6) f.classList.add('up');
    const cats = S.categories.map((c) => `<option${c === S.lastCategory ? ' selected' : ''}>${esc(c)}</option>`).join('');
    f.innerHTML = `<div class="pdfv-form-h">New comment${box ? ' (box)' : ''} on Rev ${esc(S.row.current_rev_label || '')}</div>
      <select class="pdfv-f-cat"><option value="">— category —</option>${cats}</select>
      <textarea class="pdfv-f-text" rows="4" placeholder="Write the comment…"></textarea>
      <div class="pdfv-f-err"></div>
      <div class="pdfv-f-act"><button type="button" class="pdfv-f-cancel">Cancel</button><button type="button" class="pdfv-f-save">Save comment</button></div>`;
    marks.appendChild(f);
    S.form = { page: Number(pageEl.dataset.page), x: at.x, y: at.y, box, el: f, pin, ghost };
    f.addEventListener('mousedown', (e) => e.stopPropagation());
    f.querySelector('.pdfv-f-cancel').addEventListener('click', closeForm);
    f.querySelector('.pdfv-f-save').addEventListener('click', saveForm);
    f.querySelector('.pdfv-f-text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveForm(); });
    setTimeout(() => (S.lastCategory ? f.querySelector('.pdfv-f-text') : f.querySelector('.pdfv-f-cat')).focus(), 0);
  }
  function closeForm() {
    if (!S.form) return;
    ['el', 'pin', 'ghost'].forEach((k) => S.form[k] && S.form[k].remove());
    S.form = null;
  }
  function confirmDropForm() {
    if (!S.form) return true;
    const t = S.form.el.querySelector('.pdfv-f-text').value.trim();
    if (t && !window.confirm('Discard the comment you are writing?')) return false;
    closeForm();
    return true;
  }
  async function saveForm() {
    const f = S.form;
    if (!f) return;
    const category = f.el.querySelector('.pdfv-f-cat').value;
    const comment = f.el.querySelector('.pdfv-f-text').value.trim();
    const err = f.el.querySelector('.pdfv-f-err');
    if (!category) { err.textContent = 'Choose a category.'; return; }
    if (!comment) { err.textContent = 'Write the comment.'; return; }
    const btn = f.el.querySelector('.pdfv-f-save');
    btn.disabled = true;
    try {
      const r = await fetch(`/api/pid/master-index/${S.row.id}/comments`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: S.row.current_doc_id, page: f.page, x: f.x, y: f.y, box: f.box, category, comment }),
      });
      const d = await r.json();
      if (!d.ok) { err.textContent = d.error || 'Could not save.'; btn.disabled = false; return; }
      S.lastCategory = category;
      closeForm();
      await loadComments(S.row.id, S.token);
      focusComment(d.id);
      if (typeof pidCommentsChanged === 'function') pidCommentsChanged();
    } catch (e) {
      err.textContent = 'Network error — not saved.';
      btn.disabled = false;
    }
  }
  async function withdraw(id) {
    const c = S.comments.find((x) => x.id === id);
    if (!c || !window.confirm(`Withdraw your comment #${c.seq}?\n\n"${c.comment.slice(0, 120)}"`)) return;
    try {
      const r = await fetch(`/api/pid/comments/${id}`, { method: 'DELETE' });
      const d = await r.json();
      if (!d.ok) { window.alert(d.error || 'Could not withdraw.'); return; }
      await loadComments(S.row.id, S.token);
      if (typeof pidCommentsChanged === 'function') pidCommentsChanged();
    } catch (e) { window.alert('Network error — not withdrawn.'); }
  }

  // ── wiring ─────────────────────────────────────────────────────────────────
  window.pdfvSetup = function () {
    const v = $('pdfViewer');
    if (!v) return;
    v.querySelectorAll('.pdfv-prev').forEach((b) => b.addEventListener('click', () => step(-1)));
    v.querySelectorAll('.pdfv-next').forEach((b) => b.addEventListener('click', () => step(1)));
    $('pdfvClose').addEventListener('click', close);
    $('pdfvZoomIn').addEventListener('click', () => setZoom(S.scale * 1.25));
    $('pdfvZoomOut').addEventListener('click', () => setZoom(S.scale / 1.25));
    $('pdfvFit').addEventListener('click', () => setZoom('fit'));
    v.querySelectorAll('.pdfv-mode').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
    $('pdfvBack').addEventListener('click', goBack);
    $('pdfvLinksBtn').addEventListener('click', () => v.classList.toggle('hide-links'));
    $('pdfvPanelBtn').addEventListener('click', () => { v.classList.toggle('no-panel'); if (S.zoom === 'fit') layout(); });

    const sc = $('pdfvScroll');
    sc.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    sc.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = sc.getBoundingClientRect();
      setZoom(S.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), { x: e.clientX - r.left, y: e.clientY - r.top });
    }, { passive: false });
    sc.addEventListener('click', (e) => {
      const lk = S.mode === 'view' && e.target.closest('.pdfv-link');
      if (lk) { follow(lk.dataset.target); return; }
      const m = e.target.closest('.pdfv-pin:not(.new), .pdfv-box:not(.ghost)');
      if (m && S.mode === 'view') focusComment(Number(m.dataset.id));
    });
    $('pdfvList').addEventListener('click', (e) => {
      const del = e.target.closest('.pdfv-del');
      if (del) { withdraw(Number(del.dataset.id)); return; }
      const it = e.target.closest('.pdfv-item');
      if (it) focusComment(Number(it.dataset.id));
    });
    window.addEventListener('resize', () => { if (!v.hidden && S.zoom === 'fit') layout(); });

    document.addEventListener('keydown', (e) => {
      if (v.hidden) return;
      const typing = e.target.closest && e.target.closest('input, textarea, select');
      if (e.key === 'Escape') {
        e.preventDefault();
        if (S.form) { if (!typing || confirmDropForm()) closeForm(); return; }
        if (S.mode !== 'view') { setMode('view'); return; }
        close();
        return;
      }
      if (typing) return;
      if (e.key === 'Backspace' || (e.altKey && e.key === 'ArrowLeft')) { e.preventDefault(); goBack(); return; }
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
      else if (e.key === '+' || e.key === '=') setZoom(S.scale * 1.25);
      else if (e.key === '-') setZoom(S.scale / 1.25);
      else if (e.key === '0') setZoom('fit');
      else if (e.key === 'p' || e.key === 'P') setMode(S.mode === 'pin' ? 'view' : 'pin');
      else if (e.key === 'b' || e.key === 'B') setMode(S.mode === 'box' ? 'view' : 'box');
    });
  };
})();
