const { pool } = require('../config/db');

async function findByEmail(email, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT id, full_name, email, mobile, password_hash, role, address, is_active, created_at, updated_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

async function findById(id) {
  const [rows] = await pool.execute(
    `SELECT u.id, u.full_name, u.email, u.mobile, u.role, u.address, u.is_active, u.created_at, u.updated_at,
            o.id AS officer_id, o.badge_number, o.department, o.designation, o.specialization, o.jurisdiction, o.status AS officer_status
     FROM users u
     LEFT JOIN officers o ON o.user_id = u.id
     WHERE u.id = ?
     LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function findAuthById(id) {
  const [rows] = await pool.execute(
    `SELECT id, password_hash FROM users WHERE id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
}

async function createUser({ full_name, email, mobile, password_hash, role = 'citizen', address = null }, conn = pool) {
  const [result] = await conn.execute(
    `INSERT INTO users (full_name, email, mobile, password_hash, role, address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [full_name, email, mobile, password_hash, role, address]
  );
  return result.insertId;
}

async function updateProfile(userId, { full_name, mobile, address }) {
  await pool.execute(
    `UPDATE users
     SET full_name = ?, mobile = ?, address = ?
     WHERE id = ?`,
    [full_name, mobile, address, userId]
  );
  return findById(userId);
}

async function updatePassword(userId, password_hash) {
  await pool.execute(
    `UPDATE users SET password_hash = ? WHERE id = ?`,
    [password_hash, userId]
  );
}

async function setUserActiveStatus(userId, isActive) {
  const [result] = await pool.execute(
    `UPDATE users SET is_active = ? WHERE id = ?`,
    [isActive ? 1 : 0, userId]
  );
  return result.affectedRows > 0;
}

async function listUsers({ role, search, page = 1, limit = 10 }) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 10));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (role) {
    conditions.push('u.role = ?');
    params.push(role);
  }
  if (search) {
    conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.mobile LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM users u ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.mobile, u.role, u.address, u.is_active, u.created_at,
            (SELECT COUNT(*) FROM complaints c WHERE c.user_id = u.id) AS complaint_count
     FROM users u
     ${whereClause}
     ORDER BY u.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    users: rows,
    pagination: {
      total: countRows[0].total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(countRows[0].total / safeLimit) || 1,
    },
  };
}

module.exports = {
  findByEmail,
  findById,
  findAuthById,
  createUser,
  updateProfile,
  updatePassword,
  setUserActiveStatus,
  listUsers,
};
