const ExcelJS = require("exceljs");
const q = require("../db/queries/pidCommentQueries");

// P&ID comments: anyone signed in can view and add; only the author may
// withdraw their own; there is no closing — comments are a record.

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v));
// Excel keeps no time zone: write the office (server) local time, not UTC
const localForExcel = (v) => { const d = new Date(v); return new Date(d.getTime() - d.getTimezoneOffset() * 60000); };
const frac = (v) => { const n = num(v); return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null; };

// GET /api/pid/master-index/:id/comments
async function listComments(req, res) {
  try {
    const comments = await q.listForMasterIndex(req.params.id);
    res.json({ ok: true, categories: q.CATEGORIES, comments, me: req.session.user.id });
  } catch (err) {
    console.error("listComments error:", err);
    res.status(500).json({ ok: false, error: "Failed to load comments" });
  }
}

// GET /api/pid/comments/counts?jobNo=&unitNo=
async function commentCounts(req, res) {
  try {
    const { jobNo, unitNo } = req.query;
    if (!jobNo || !unitNo) return res.status(400).json({ ok: false, error: "jobNo and unitNo are required" });
    res.json({ ok: true, counts: await q.countsForUnit(jobNo, unitNo) });
  } catch (err) {
    console.error("commentCounts error:", err);
    res.status(500).json({ ok: false, error: "Failed to load comment counts" });
  }
}

// POST /api/pid/master-index/:id/comments
//   { documentId, page, x, y, box: {x,y,w,h} | null, category, comment }
async function addComment(req, res) {
  try {
    const user = req.session.user;
    const masterIndexId = Number(req.params.id);
    const b = req.body || {};
    const text = String(b.comment || "").trim();
    const category = String(b.category || "").trim();
    if (!text) return res.status(400).json({ ok: false, error: "Write the comment first" });
    if (text.length > 4000) return res.status(400).json({ ok: false, error: "The comment is too long (4000 characters at most)" });
    if (!q.CATEGORIES.includes(category)) return res.status(400).json({ ok: false, error: "Choose a category" });
    const x = frac(b.x), y = frac(b.y);
    if (x == null || y == null) return res.status(400).json({ ok: false, error: "The comment needs a position on the drawing" });
    let box = null;
    if (b.box) {
      box = { x: frac(b.box.x), y: frac(b.box.y), w: frac(b.box.w), h: frac(b.box.h) };
      if (Object.values(box).some((v) => v == null) || box.w <= 0 || box.h <= 0) {
        return res.status(400).json({ ok: false, error: "The marked box is not valid" });
      }
    }
    const page = Math.max(1, Math.floor(num(b.page) || 1));

    const row = await q.getMasterIndexRow(masterIndexId);
    if (!row) return res.status(404).json({ ok: false, error: "P&ID not found" });
    // the comment belongs to the revision that was on screen (normally the current one)
    let documentId = b.documentId ? Number(b.documentId) : row.current_doc_id;
    let revLabel = row.current_rev_label;
    if (documentId) {
      const doc = await q.getDocument(documentId);
      if (!doc || doc.master_index_id !== masterIndexId) return res.status(400).json({ ok: false, error: "That revision does not belong to this P&ID" });
      revLabel = doc.rev_label;
    } else {
      return res.status(400).json({ ok: false, error: "This P&ID has no uploaded drawing to comment on" });
    }

    const saved = await q.insertComment({
      masterIndexId, documentId, revLabel, page, x, y, box, category, comment: text, createdBy: user.id,
    });
    res.json({ ok: true, id: saved.id, seq: saved.seq });
  } catch (err) {
    console.error("addComment error:", err);
    res.status(500).json({ ok: false, error: "Failed to save the comment" });
  }
}

// DELETE /api/pid/comments/:id — the author withdraws their own comment (kept, hidden)
async function withdrawComment(req, res) {
  try {
    const user = req.session.user;
    const c = await q.getComment(req.params.id);
    if (!c || c.deleted_at) return res.status(404).json({ ok: false, error: "Comment not found" });
    if (c.created_by !== user.id) return res.status(403).json({ ok: false, error: "Only the person who wrote a comment can withdraw it" });
    await q.withdrawComment(c.id, user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error("withdrawComment error:", err);
    res.status(500).json({ ok: false, error: "Failed to withdraw the comment" });
  }
}

// GET /api/pid/comments/report?jobNo=&unitNo=&category= — Excel list
async function commentsReport(req, res) {
  try {
    const { jobNo, unitNo, category } = req.query;
    if (!jobNo) return res.status(400).json({ ok: false, error: "jobNo is required" });
    const rows = await q.reportRows({ jobNo, unitNo, category });

    const wb = new ExcelJS.Workbook();
    wb.creator = "Piping Gateway";
    const ws = wb.addWorksheet("P&ID comments", { views: [{ state: "frozen", ySplit: 4 }] });
    const title = `P&ID comments — Job ${jobNo}${unitNo ? ` / Unit ${unitNo}` : ""}${category ? ` — ${category}` : ""}`;
    ws.addRow([title]).font = { bold: true, size: 13 };
    ws.addRow([`Extracted ${new Date().toLocaleString("en-GB")} by ${req.session.user.name || req.session.user.id} · ${rows.length} comment${rows.length === 1 ? "" : "s"}`]).font = { italic: true, color: { argb: "FF64748B" } };
    ws.addRow([]);
    const head = ws.addRow(["S.No.", "Job", "Unit", "P&ID", "Description", "Rev", "Comment No.", "Category",
      "Comment", "Marked as", "Location on drawing", "Raised by", "Employee ID", "Date / time"]);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF005EB8" } }; c.alignment = { vertical: "middle", wrapText: true }; });

    rows.forEach((r, i) => {
      const where = `Page ${r.page} · ${Math.round(r.x * 100)}% from left, ${Math.round(r.y * 100)}% from top`;
      ws.addRow([i + 1, r.job_no, r.unit_no, r.pid_name, r.description || "", r.rev_label || "", r.seq, r.category,
        r.comment, r.box_w ? "Box (area)" : "Pin", where, r.created_by_name || "", r.created_by,
        r.created_at ? localForExcel(r.created_at) : ""]);
    });
    const widths = [6, 8, 7, 26, 32, 6, 10, 18, 60, 11, 30, 22, 12, 18];
    widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.getColumn(9).alignment = { wrapText: true, vertical: "top" };
    ws.getColumn(5).alignment = { wrapText: true, vertical: "top" };
    ws.getColumn(14).numFmt = "dd-mmm-yyyy hh:mm";
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: widths.length } };

    const safe = (s) => String(s || "").replace(/[^A-Za-z0-9_-]+/g, "_");
    const d = new Date(), pad = (n) => String(n).padStart(2, "0");   // local date (not UTC)
    const name = `PID_comments_${safe(jobNo)}${unitNo ? "_" + safe(unitNo) : ""}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.xlsx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("commentsReport error:", err);
    if (!res.headersSent) res.status(500).json({ ok: false, error: "Failed to build the report" });
  }
}

module.exports = { listComments, commentCounts, addComment, withdrawComment, commentsReport };
