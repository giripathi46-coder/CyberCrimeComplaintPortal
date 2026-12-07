const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error('JWT_SECRET environment variable is not configured securely.');
  }
  return secret;
}

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Missing Bearer token.',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Empty token.',
      });
    }

    const decoded = jwt.verify(token, getJwtSecret());

    const [rows] = await pool.execute(
      `SELECT u.id, u.full_name, u.email, u.mobile, u.role, u.address, u.is_active,
              o.id AS officer_id, o.badge_number, o.department, o.designation, o.status AS officer_status
       FROM users u
       LEFT JOIN officers o ON o.user_id = u.id
       WHERE u.id = ?
       LIMIT 1`,
      [decoded.id]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'User account no longer exists.',
      });
    }

    const user = rows[0];
    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Contact the administrator.',
      });
    }

    req.user = {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      address: user.address,
      officer_id: user.officer_id || null,
      badge_number: user.badge_number || null,
      department: user.department || null,
      designation: user.designation || null,
      officer_status: user.officer_status || null,
    };

    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please log in again.',
      });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid authentication token.',
      });
    }
    return next(err);
  }
}

module.exports = {
  authenticate,
  getJwtSecret,
};
