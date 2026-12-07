const { pool } = require('../config/db');

async function addUpdate({ complaint_id, updated_by, status, remarks }, conn = pool) {
  const [result] = await conn.execute(
    `INSERT INTO complaint_updates (complaint_id, updated_by, status, remarks)
     VALUES (?, ?, ?, ?)`,
    [complaint_id, updated_by, status, remarks]
  );
  return result.insertId;
}

async function listByComplaintId(complaintId, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT cu.id, cu.complaint_id, cu.status, cu.remarks, cu.created_at,
            u.id AS updated_by_id, u.full_name AS updated_by_name, u.role AS updated_by_role
     FROM complaint_updates cu
     INNER JOIN users u ON u.id = cu.updated_by
     WHERE cu.complaint_id = ?
     ORDER BY cu.created_at ASC, cu.id ASC`,
    [complaintId]
  );
  return rows;
}

module.exports = {
  addUpdate,
  listByComplaintId,
};
