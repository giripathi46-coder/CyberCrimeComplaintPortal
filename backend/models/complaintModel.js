const { pool } = require('../config/db');

const COMPLAINT_SELECT_COLUMNS = `
  c.complaint_id,
  c.user_id,
  c.title,
  c.category,
  c.description,
  DATE_FORMAT(c.incident_date, '%Y-%m-%d') AS incident_date,
  c.status,
  c.location,
  c.financial_loss,
  c.transaction_id,
  c.suspect_name,
  c.suspect_contact,
  c.created_at,
  c.updated_at,
  u.full_name AS citizen_name,
  u.email AS citizen_email,
  u.mobile AS citizen_mobile,
  ca.officer_id AS assigned_officer_id,
  ca.assigned_at AS assigned_at,
  o.badge_number AS officer_badge,
  o.department AS officer_department,
  o.designation AS officer_designation,
  ou.full_name AS officer_name,
  ou.email AS officer_email,
  (SELECT COUNT(*) FROM evidence e WHERE e.complaint_id = c.complaint_id) AS evidence_count
`;

const COMPLAINT_JOINS = `
  FROM complaints c
  INNER JOIN users u ON u.id = c.user_id
  LEFT JOIN complaint_assignments ca ON ca.complaint_id = c.complaint_id AND ca.is_active = 1
  LEFT JOIN officers o ON o.id = ca.officer_id
  LEFT JOIN users ou ON ou.id = o.user_id
`;

async function existsByComplaintId(complaintId, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT complaint_id FROM complaints WHERE complaint_id = ? LIMIT 1`,
    [complaintId]
  );
  return rows.length > 0;
}

async function createComplaint(data, conn = pool) {
  await conn.execute(
    `INSERT INTO complaints (
       complaint_id, user_id, title, category, description, incident_date, status,
       location, financial_loss, transaction_id, suspect_name, suspect_contact
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.complaint_id,
      data.user_id,
      data.title,
      data.category,
      data.description,
      data.incident_date,
      data.status || 'Submitted',
      data.location ?? null,
      data.financial_loss !== undefined ? data.financial_loss : null,
      data.transaction_id ?? null,
      data.suspect_name ?? null,
      data.suspect_contact ?? null,
    ]
  );

  return findByComplaintId(data.complaint_id, conn);
}

async function findByComplaintId(complaintId, conn = pool) {
  const [rows] = await conn.execute(
    `SELECT ${COMPLAINT_SELECT_COLUMNS}
     ${COMPLAINT_JOINS}
     WHERE c.complaint_id = ?
     LIMIT 1`,
    [complaintId]
  );
  return rows[0] || null;
}

async function updateComplaintDetails(complaintId, data, conn = pool) {
  await conn.execute(
    `UPDATE complaints
     SET title = ?, category = ?, description = ?, incident_date = ?,
         location = ?, financial_loss = ?, transaction_id = ?, suspect_name = ?, suspect_contact = ?
     WHERE complaint_id = ?`,
    [
      data.title,
      data.category,
      data.description,
      data.incident_date,
      data.location ?? null,
      data.financial_loss !== undefined ? data.financial_loss : null,
      data.transaction_id ?? null,
      data.suspect_name ?? null,
      data.suspect_contact ?? null,
      complaintId,
    ]
  );
  return findByComplaintId(complaintId, conn);
}

async function updateStatus(complaintId, status, conn = pool) {
  const [result] = await conn.execute(
    `UPDATE complaints SET status = ? WHERE complaint_id = ?`,
    [status, complaintId]
  );
  return result.affectedRows > 0;
}

async function listComplaints({
  userId = null,
  officerId = null,
  search = '',
  status = '',
  category = '',
  sort = 'newest',
  page = 1,
  limit = 10,
}) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 10));
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (userId !== null) {
    conditions.push('c.user_id = ?');
    params.push(userId);
  }

  if (officerId !== null) {
    conditions.push('ca.officer_id = ?');
    params.push(officerId);
  }

  if (status) {
    conditions.push('c.status = ?');
    params.push(status);
  }

  if (category) {
    conditions.push('c.category = ?');
    params.push(category);
  }

  if (search) {
    conditions.push(
      '(c.complaint_id LIKE ? OR c.title LIKE ? OR c.category LIKE ? OR c.location LIKE ? OR u.full_name LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy = sort === 'oldest' ? 'c.created_at ASC' : 'c.created_at DESC';

  const [countRows] = await pool.query(
    `SELECT COUNT(*) AS total ${COMPLAINT_JOINS} ${whereClause}`,
    params
  );

  const [rows] = await pool.query(
    `SELECT ${COMPLAINT_SELECT_COLUMNS}
     ${COMPLAINT_JOINS}
     ${whereClause}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    complaints: rows,
    pagination: {
      total: countRows[0].total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(countRows[0].total / safeLimit) || 1,
    },
  };
}

async function getStatsForUser(userId) {
  const [rows] = await pool.execute(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN status IN ('Submitted', 'Pending') THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status = 'Submitted' THEN 1 ELSE 0 END) AS submitted,
       SUM(CASE WHEN status IN ('Under Review', 'Investigation') THEN 1 ELSE 0 END) AS under_review,
       SUM(CASE WHEN status = 'Investigation' THEN 1 ELSE 0 END) AS investigation,
       SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved
     FROM complaints
     WHERE user_id = ?`,
    [userId]
  );
  return normalizeStatsRow(rows[0]);
}

async function getStatsForOfficer(officerId) {
  const [rows] = await pool.execute(
    `SELECT
       COUNT(*) AS total,
       SUM(CASE WHEN c.status IN ('Submitted', 'Pending') THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN c.status = 'Under Review' THEN 1 ELSE 0 END) AS under_review,
       SUM(CASE WHEN c.status = 'Investigation' THEN 1 ELSE 0 END) AS investigation,
       SUM(CASE WHEN c.status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved
     FROM complaints c
     INNER JOIN complaint_assignments ca ON ca.complaint_id = c.complaint_id AND ca.is_active = 1
     WHERE ca.officer_id = ?`,
    [officerId]
  );
  return normalizeStatsRow(rows[0]);
}

async function getAdminDashboardStats() {
  const [complaintTotals] = await pool.query(
    `SELECT
       COUNT(*) AS total_complaints,
       SUM(CASE WHEN status IN ('Submitted', 'Pending') THEN 1 ELSE 0 END) AS pending_complaints,
       SUM(CASE WHEN status = 'Under Review' THEN 1 ELSE 0 END) AS under_review_complaints,
       SUM(CASE WHEN status = 'Investigation' THEN 1 ELSE 0 END) AS investigation_complaints,
       SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_complaints,
       COALESCE(SUM(financial_loss), 0) AS total_financial_loss
     FROM complaints`
  );

  const [userCounts] = await pool.query(
    `SELECT
       SUM(CASE WHEN role = 'citizen' THEN 1 ELSE 0 END) AS total_citizens,
       SUM(CASE WHEN role = 'officer' THEN 1 ELSE 0 END) AS total_officers
     FROM users`
  );

  const [byCategory] = await pool.query(
    `SELECT category, COUNT(*) AS count
     FROM complaints
     GROUP BY category
     ORDER BY count DESC`
  );

  const [byStatus] = await pool.query(
    `SELECT status, COUNT(*) AS count
     FROM complaints
     GROUP BY status
     ORDER BY FIELD(status, 'Submitted', 'Pending', 'Under Review', 'Investigation', 'Resolved', 'Closed')`
  );

  const [monthly] = await pool.query(
    `SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COUNT(*) AS count
     FROM complaints
     GROUP BY DATE_FORMAT(created_at, '%Y-%m')
     ORDER BY month ASC
     LIMIT 12`
  );

  const totals = complaintTotals[0];
  const counts = userCounts[0];

  return {
    summary: {
      total_complaints: Number(totals.total_complaints || 0),
      pending_complaints: Number(totals.pending_complaints || 0),
      under_review_complaints: Number(totals.under_review_complaints || 0),
      investigation_complaints: Number(totals.investigation_complaints || 0),
      resolved_complaints: Number(totals.resolved_complaints || 0),
      total_citizens: Number(counts.total_citizens || 0),
      total_officers: Number(counts.total_officers || 0),
      total_financial_loss: Number(totals.total_financial_loss || 0),
    },
    charts: {
      byCategory: byCategory.map((r) => ({ category: r.category, count: Number(r.count) })),
      byStatus: byStatus.map((r) => ({ status: r.status, count: Number(r.count) })),
      monthly: monthly.map((r) => ({ month: r.month, count: Number(r.count) })),
    },
  };
}

function normalizeStatsRow(row) {
  return {
    total: Number(row?.total || 0),
    pending: Number(row?.pending || 0),
    submitted: Number(row?.submitted || 0),
    under_review: Number(row?.under_review || 0),
    investigation: Number(row?.investigation || 0),
    resolved: Number(row?.resolved || 0),
  };
}

module.exports = {
  existsByComplaintId,
  createComplaint,
  findByComplaintId,
  updateComplaintDetails,
  updateStatus,
  listComplaints,
  getStatsForUser,
  getStatsForOfficer,
  getAdminDashboardStats,
};
