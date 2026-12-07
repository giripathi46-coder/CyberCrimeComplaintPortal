const { pool } = require('../config/db');

async function addEvidence(
  { complaint_id, uploaded_by, original_name, stored_name, file_path, mime_type, file_size, sha256_hash },
  conn = pool
) {
  const [result] = await conn.execute(
    `INSERT INTO evidence (
       complaint_id, uploaded_by, original_name, stored_name, file_path, mime_type, file_size, sha256_hash
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [complaint_id, uploaded_by, original_name, stored_name, file_path, mime_type, file_size, sha256_hash]
  );
  return result.insertId;
}

async function listByComplaintId(complaintId, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT e.id, e.complaint_id, e.uploaded_by, e.original_name, e.stored_name,
            e.mime_type, e.file_size, e.sha256_hash, e.created_at,
            u.full_name AS uploaded_by_name, u.role AS uploaded_by_role
     FROM evidence e
     INNER JOIN users u ON u.id = e.uploaded_by
     WHERE e.complaint_id = ?
     ORDER BY e.created_at DESC`,
    [complaintId]
  );
  return rows;
}

async function findById(evidenceId) {
  const [rows] = await pool.execute(
    `SELECT id, complaint_id, uploaded_by, original_name, stored_name, file_path, mime_type, file_size, sha256_hash, created_at
     FROM evidence
     WHERE id = ?
     LIMIT 1`,
    [evidenceId]
  );
  return rows[0] || null;
}

module.exports = {
  addEvidence,
  listByComplaintId,
  findById,
};
