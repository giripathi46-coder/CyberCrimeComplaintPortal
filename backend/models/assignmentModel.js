const { pool } = require('../config/db');

async function assignOfficer({ complaint_id, officer_id, assigned_by, notes = null }, conn = pool) {
  await conn.execute(
    `UPDATE complaint_assignments SET is_active = 0 WHERE complaint_id = ? AND is_active = 1`,
    [complaint_id]
  );

  const [result] = await conn.execute(
    `INSERT INTO complaint_assignments (complaint_id, officer_id, assigned_by, notes, is_active)
     VALUES (?, ?, ?, ?, 1)`,
    [complaint_id, officer_id, assigned_by, notes]
  );

  return result.insertId;
}

async function isOfficerAssigned(complaintId, officerId) {
  if (!officerId) return false;
  const [rows] = await pool.execute(
    `SELECT id FROM complaint_assignments
     WHERE complaint_id = ? AND officer_id = ? AND is_active = 1
     LIMIT 1`,
    [complaintId, officerId]
  );
  return rows.length > 0;
}

module.exports = {
  assignOfficer,
  isOfficerAssigned,
};
