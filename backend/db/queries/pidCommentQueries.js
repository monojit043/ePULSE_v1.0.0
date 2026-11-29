const { pool } = require("../pool");

// P&ID comments — anyone signed in marks a comment on a P&ID drawing (a pin,
// optionally with a box around an area) and the system records it. There is no
// closing workflow: comments are only recorded; the author may withdraw (soft
// delete) their own. Positions are fractions (0–1) of the page, so they don't
// depend on zoom. Created here on first load, like pid_audit_log, because
// nothing in this app runs *_schema.sql files automatically.
//
// created_by is the employee id; the name is read live from the users view
// (PC-2) when listing — no copy of user data is kept here.
const ready = pool.query(`
  CREATE TABLE IF NOT EXISTS pid_comments (
    id               SERIAL PRIMARY KEY,
    master_index_id  INTEGER NOT NULL REFERENCES pid_master_index(id) ON DELETE CASCADE,
    document_id      INTEGER REFERENCES pid_documents(id) ON DELETE SET NULL,
    rev_label        VARCHAR(10),
    seq              INTEGER NOT NULL,
    page             INTEGER NOT NULL DEFAULT 1,
    x                REAL NOT NULL,
    y                REAL NOT NULL,
    box_x            REAL,
    box_y            REAL,
    box_w            REAL,
    box_h            REAL,
    category         VARCHAR(40) NOT NULL,
    comment          TEXT NOT NULL,
    created_by       VARCHAR(20) NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_by       VARCHAR(20),
    deleted_at       TIMESTAMPTZ,
    UNIQUE (master_index_id, seq)
  );
  CREATE INDEX IF NOT EXISTS idx_pid_comments_master ON pid_comments(master_index_id) WHERE deleted_at IS NULL;
`).catch((err) => console.error("pid_comments self-migrate error:", err));

const CATEGORIES = ["Piping", "Process", "Instrumentation", "Mechanical / Equipment",
  "Civil / Structural", "Electrical", "Safety", "General"];

async function listForMasterIndex(masterIndexId) {
  await ready;
  const { rows } = await pool.query(
    `SELECT c.id, c.master_index_id, c.document_id, c.rev_label, c.seq, c.page, c.x, c.y,
            c.box_x, c.box_y, c.box_w, c.box_h, c.category, c.comment,
            c.created_by, u.name AS created_by_name, c.created_at
     FROM pid_comments c
     LEFT JOIN users u ON u.id = c.created_by
     WHERE c.master_index_id = $1 AND c.deleted_at IS NULL
     ORDER BY c.seq`,
    [masterIndexId]
  );
  return rows;
}

// { master_index_id: count } for one Job / Unit (the table's Comments column)
async function countsForUnit(jobNo, unitNo) {
  await ready;
  const { rows } = await pool.query(
    `SELECT c.master_index_id, COUNT(*)::int AS n
     FROM pid_comments c JOIN pid_master_index m ON m.id = c.master_index_id
     WHERE m.job_no = $1 AND m.unit_no = $2 AND c.deleted_at IS NULL
     GROUP BY c.master_index_id`,
    [jobNo, unitNo]
  );
  return Object.fromEntries(rows.map((r) => [r.master_index_id, r.n]));
}

async function insertComment(c) {
  await ready;
  // the next number on this P&ID; retried once if two people save at the same moment
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { rows } = await pool.query(
        `INSERT INTO pid_comments (master_index_id, document_id, rev_label, seq, page, x, y,
                                   box_x, box_y, box_w, box_h, category, comment, created_by)
         VALUES ($1, $2, $3,
                 (SELECT COALESCE(MAX(seq), 0) + 1 FROM pid_comments WHERE master_index_id = $1),
                 $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         RETURNING id, seq`,
        [c.masterIndexId, c.documentId, c.revLabel, c.page, c.x, c.y,
          c.box ? c.box.x : null, c.box ? c.box.y : null, c.box ? c.box.w : null, c.box ? c.box.h : null,
          c.category, c.comment, c.createdBy]
      );
      return rows[0];
    } catch (err) {
      if (err.code !== "23505" || attempt) throw err;
    }
  }
}

async function getComment(id) {
  await ready;
  const { rows } = await pool.query(`SELECT * FROM pid_comments WHERE id = $1`, [id]);
  return rows[0] || null;
}

async function withdrawComment(id, userId) {
  await ready;
  const { rowCount } = await pool.query(
    `UPDATE pid_comments SET deleted_by = $2, deleted_at = NOW()
     WHERE id = $1 AND created_by = $2 AND deleted_at IS NULL`,
    [id, userId]
  );
  return rowCount > 0;
}

// Report rows for one Job (optionally one Unit / category), newest P&ID order
async function reportRows({ jobNo, unitNo, category }) {
  await ready;
  const params = [jobNo];
  let where = `m.job_no = $1 AND c.deleted_at IS NULL`;
  if (unitNo) { params.push(unitNo); where += ` AND m.unit_no = $${params.length}`; }
  if (category) { params.push(category); where += ` AND c.category = $${params.length}`; }
  const { rows } = await pool.query(
    `SELECT m.job_no, m.unit_no, m.pid_name, m.description, c.rev_label, c.seq, c.category, c.comment,
            c.page, c.x, c.y, c.box_w, c.created_by, u.name AS created_by_name, c.created_at
     FROM pid_comments c
     JOIN pid_master_index m ON m.id = c.master_index_id
     LEFT JOIN users u ON u.id = c.created_by
     WHERE ${where}
     ORDER BY m.unit_no, m.pid_name, c.seq`,
    params
  );
  return rows;
}

async function getMasterIndexRow(id) {
  const { rows } = await pool.query(
    `SELECT m.id, m.job_no, m.unit_no, m.pid_name, m.status,
            d.id AS current_doc_id, d.rev_label AS current_rev_label
     FROM pid_master_index m
     LEFT JOIN pid_documents d ON d.master_index_id = m.id AND d.status = 'current'
     WHERE m.id = $1`,
    [id]
  );
  return rows[0] || null;
}

async function getDocument(id) {
  const { rows } = await pool.query(`SELECT id, master_index_id, rev_label FROM pid_documents WHERE id = $1`, [id]);
  return rows[0] || null;
}

module.exports = {
  CATEGORIES, listForMasterIndex, countsForUnit, insertComment, getComment, withdrawComment,
  reportRows, getMasterIndexRow, getDocument,
};
