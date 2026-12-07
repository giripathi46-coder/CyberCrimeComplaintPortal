const { pool } = require('../config/db');

async function createOfficer(
  { user_id, badge_number, department, designation, specialization = null, jurisdiction = null, status = 'active' },
  conn = pool
) {
  const [result] = await conn.execute(
    `INSERT INTO officers (user_id, badge_number, department, designation, specialization, jurisdiction, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [user_id, badge_number, department, designation, specialization, jurisdiction, status]
  );
  return result.insertId;
}

async function findOfficerById(officerId, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT o.id, o.user_id, o.badge_number, o.department, o.designation, o.specialization, o.jurisdiction, o.status,
            o.created_at, o.updated_at,
            u.full_name, u.email, u.mobile, u.is_active
     FROM officers o
     INNER JOIN users u ON u.id = o.user_id
     WHERE o.id = ?
     LIMIT 1`,
    [officerId]
  );
  return rows[0] || null;
}

async function findOfficerByUserId(userId, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT o.id, o.user_id, o.badge_number, o.department, o.designation, o.specialization, o.jurisdiction, o.status,
            u.full_name, u.email, u.mobile, u.is_active
     FROM officers o
     INNER JOIN users u ON u.id = o.user_id
     WHERE o.user_id = ?
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

async function listOfficers() {
  const [rows] = await pool.query(
    `SELECT o.id, o.user_id, o.badge_number, o.department, o.designation, o.specialization, o.jurisdiction, o.status,
            o.created_at, u.full_name, u.email, u.mobile, u.is_active,
            COUNT(DISTINCT CASE WHEN ca.is_active = 1 THEN ca.complaint_id END) AS assigned_count,
            COUNT(DISTINCT CASE WHEN ca.is_active = 1 AND c.status IN ('Resolved', 'Closed') THEN ca.complaint_id END) AS resolved_count
     FROM officers o
     INNER JOIN users u ON u.id = o.user_id
     LEFT JOIN complaint_assignments ca ON ca.officer_id = o.id
     LEFT JOIN complaints c ON c.complaint_id = ca.complaint_id
     GROUP BY o.id, o.user_id, o.badge_number, o.department, o.designation, o.specialization, o.jurisdiction, o.status,
              o.created_at, u.full_name, u.email, u.mobile, u.is_active
     ORDER BY o.created_at DESC`
  );
  return rows;
}

async function updateOfficer(officerId, { department, designation, specialization, jurisdiction, status, full_name, mobile, is_active }, conn = pool) {
  const officer = await findOfficerById(officerId, conn);
  if (!officer) return null;

  await conn.execute(
    `UPDATE officers
     SET department = ?, designation = ?, specialization = ?, jurisdiction = ?, status = ?
     WHERE id = ?`,
    [
      department ?? officer.department,
      designation ?? officer.designation,
      specialization !== undefined ? specialization : officer.specialization,
      jurisdiction !== undefined ? jurisdiction : officer.jurisdiction,
      status ?? officer.status,
      officerId,
    ]
  );

  await conn.execute(
    `UPDATE users
     SET full_name = ?, mobile = ?, is_active = ?
     WHERE id = ?`,
    [
      full_name ?? officer.full_name,
      mobile ?? officer.mobile,
      is_active !== undefined ? (is_active ? 1 : 0) : officer.is_active,
      officer.user_id,
    ]
  );

  return findOfficerById(officerId, conn);
}

module.exports = {
  createOfficer,
  findOfficerById,
  findOfficerByUserId,
  listOfficers,
  updateOfficer,
};
