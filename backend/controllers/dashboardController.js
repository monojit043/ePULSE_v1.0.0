const { pool } = require('../db/pool');

// Gateway "Progress" dashboard — read-only, live from PIMS (PC-2) through the
// projects / project_units / project_sgls / user_role_assignments views (db/linkPc2.js).

// ── GET /api/dashboard/filters ────────────────────────────────────────────────
// The Project / Unit choices of the signed-in user:
//   HOD                 → every active project, all its units
//   SGL of a project    → all units of that project
//   anyone else         → the projects + units where they hold a PIMS role
// → { ok, projects: [{ id, name, units: [{ unitNo, name, parentUnit }] }] }
async function getFilters(req, res) {
  const user = req.session.user;
  try {
    const { rows } = await pool.query(
      `WITH scope AS (
         SELECT p.id AS project_id, NULL::varchar AS unit_no FROM projects p WHERE $2
         UNION
         SELECT project_id, NULL FROM project_sgls WHERE user_id = $1
         UNION
         SELECT project_id, unit_no FROM user_role_assignments WHERE user_id = $1
       )
       SELECT p.id, p.name, pu.unit_no, pu.unit_name, nullif(trim(pu.parent_unit), '') AS parent_unit
       FROM projects p
       JOIN project_units pu ON pu.project_id = p.id
       WHERE EXISTS (SELECT 1 FROM scope s WHERE s.project_id = p.id
                     AND (s.unit_no IS NULL OR s.unit_no = pu.unit_no))
       ORDER BY p.id, pu.unit_no`,
      [user.id, !!user.isHod]
    );
    const byId = new Map();
    for (const r of rows) {
      if (!byId.has(r.id)) byId.set(r.id, { id: r.id, name: r.name, units: [] });
      byId.get(r.id).units.push({ unitNo: r.unit_no, name: r.unit_name || '', parentUnit: r.parent_unit });
    }
    res.json({ ok: true, projects: [...byId.values()] });
  } catch (err) {
    console.error('dashboard getFilters error:', err.message);
    res.status(500).json({ ok: false, message: 'Projects could not be read from PIMS.' });
  }
}

module.exports = { getFilters };
