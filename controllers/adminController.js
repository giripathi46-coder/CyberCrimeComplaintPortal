const bcrypt = require('bcryptjs');
const { withTransaction, pool } = require('../config/db');
const userModel = require('../models/userModel');
const officerModel = require('../models/officerModel');
const complaintModel = require('../models/complaintModel');
const complaintUpdateModel = require('../models/complaintUpdateModel');
const assignmentModel = require('../models/assignmentModel');
const { generateBadgeNumber } = require('../utils/generateId');
const { sanitizeString, optionalString } = require('../utils/sanitize');
const { validateStatusUpdate, validateOfficerCreate } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

async function getDashboard(req, res, next) {
  try {
    const [dashboard, recent, officers] = await Promise.all([
      complaintModel.getAdminDashboardStats(),
      complaintModel.listComplaints({ page: 1, limit: 8, sort: 'newest' }),
      officerModel.listOfficers(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        ...dashboard,
        recentComplaints: recent.complaints,
        officers,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getAllComplaints(req, res, next) {
  try {
    const {
      search = '',
      status = '',
      category = '',
      sort = 'newest',
      page = 1,
      limit = 10,
    } = req.query;

    const result = await complaintModel.listComplaints({
      search: sanitizeString(search) || '',
      status: sanitizeString(status) || '',
      category: sanitizeString(category) || '',
      sort: sort === 'oldest' ? 'oldest' : 'newest',
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateComplaintStatus(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    const existing = await complaintModel.findByComplaintId(complaintId);
    if (!existing) {
      throw new AppError(`Complaint ${complaintId} was not found.`, 404);
    }

    const validation = validateStatusUpdate(req.body);
    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const result = await withTransaction(async (conn) => {
      await complaintModel.updateStatus(complaintId, validation.data.status, conn);
      await complaintUpdateModel.addUpdate(
        {
          complaint_id: complaintId,
          updated_by: req.user.id,
          status: validation.data.status,
          remarks: validation.data.remarks,
        },
        conn
      );
      const [complaint, updates] = await Promise.all([
        complaintModel.findByComplaintId(complaintId, conn),
        complaintUpdateModel.listByComplaintId(complaintId, conn),
      ]);
      return { complaint, updates };
    });

    return res.status(200).json({
      success: true,
      message: `Complaint ${complaintId} status updated to ${validation.data.status}.`,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function assignOfficer(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    const officerId = Number.parseInt(req.body.officer_id ?? req.body.officerId, 10);
    const notes = optionalString(req.body.notes);

    if (!Number.isInteger(officerId) || officerId <= 0) {
      throw new AppError('Please select a valid cybercrime officer.', 400);
    }

    const [complaint, officer] = await Promise.all([
      complaintModel.findByComplaintId(complaintId),
      officerModel.findOfficerById(officerId),
    ]);

    if (!complaint) {
      throw new AppError(`Complaint ${complaintId} was not found.`, 404);
    }
    if (!officer || !officer.is_active) {
      throw new AppError('Selected officer is not active or does not exist.', 404);
    }

    const nextStatus = ['Submitted', 'Pending'].includes(complaint.status)
      ? 'Under Review'
      : complaint.status;

    const result = await withTransaction(async (conn) => {
      await assignmentModel.assignOfficer(
        {
          complaint_id: complaintId,
          officer_id: officerId,
          assigned_by: req.user.id,
          notes,
        },
        conn
      );

      if (nextStatus !== complaint.status) {
        await complaintModel.updateStatus(complaintId, nextStatus, conn);
      }

      const remarks = notes
        ? `Assigned to ${officer.full_name} (${officer.badge_number}). Note: ${notes}`
        : `Case assigned to ${officer.full_name} (${officer.badge_number}) for review.`;

      await complaintUpdateModel.addUpdate(
        {
          complaint_id: complaintId,
          updated_by: req.user.id,
          status: nextStatus,
          remarks,
        },
        conn
      );

      const [updatedComplaint, updates] = await Promise.all([
        complaintModel.findByComplaintId(complaintId, conn),
        complaintUpdateModel.listByComplaintId(complaintId, conn),
      ]);

      return { complaint: updatedComplaint, updates };
    });

    return res.status(200).json({
      success: true,
      message: `Complaint ${complaintId} assigned to ${officer.full_name}.`,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getUsers(req, res, next) {
  try {
    const { role = '', search = '', page = 1, limit = 10 } = req.query;
    const result = await userModel.listUsers({
      role: sanitizeString(role) || '',
      search: sanitizeString(search) || '',
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function toggleUserStatus(req, res, next) {
  try {
    const targetUserId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
      throw new AppError('Invalid user ID.', 400);
    }
    if (targetUserId === req.user.id) {
      throw new AppError('Administrators cannot deactivate their own account.', 400);
    }

    const user = await userModel.findById(targetUserId);
    if (!user) {
      throw new AppError('User not found.', 404);
    }

    const desiredActive =
      req.body.is_active !== undefined ? Boolean(req.body.is_active) : !Boolean(user.is_active);

    await userModel.setUserActiveStatus(targetUserId, desiredActive);
    const updated = await userModel.findById(targetUserId);

    return res.status(200).json({
      success: true,
      message: `User ${updated.full_name} has been ${desiredActive ? 'activated' : 'deactivated'}.`,
      data: { user: updated },
    });
  } catch (err) {
    return next(err);
  }
}

async function getOfficers(req, res, next) {
  try {
    const officers = await officerModel.listOfficers();
    return res.status(200).json({
      success: true,
      data: { officers },
    });
  } catch (err) {
    return next(err);
  }
}

async function createOfficer(req, res, next) {
  try {
    const validation = validateOfficerCreate(req.body);
    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const existing = await userModel.findByEmail(validation.data.email);
    if (existing) {
      throw new AppError('An account with this email address already exists.', 409);
    }

    const password_hash = await bcrypt.hash(validation.data.password, 12);
    const badgeNumber = validation.data.badge_number || generateBadgeNumber();

    const { officerId } = await withTransaction(async (conn) => {
      const userId = await userModel.createUser(
        {
          full_name: validation.data.full_name,
          email: validation.data.email,
          mobile: validation.data.mobile,
          password_hash,
          role: 'officer',
        },
        conn
      );

      const newOfficerId = await officerModel.createOfficer(
        {
          user_id: userId,
          badge_number: badgeNumber,
          department: validation.data.department,
          designation: validation.data.designation,
          specialization: validation.data.specialization,
          jurisdiction: validation.data.jurisdiction,
          status: 'active',
        },
        conn
      );

      return { userId, officerId: newOfficerId };
    });

    const createdOfficer = await officerModel.findOfficerById(officerId);

    return res.status(201).json({
      success: true,
      message: `Officer ${createdOfficer.full_name} (${createdOfficer.badge_number}) created successfully.`,
      data: { officer: createdOfficer },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateOfficer(req, res, next) {
  try {
    const officerId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(officerId) || officerId <= 0) {
      throw new AppError('Invalid officer ID.', 400);
    }

    const allowedStatuses = ['active', 'on_leave', 'inactive'];
    const status = sanitizeString(req.body.status);
    if (status && !allowedStatuses.includes(status)) {
      throw new AppError(`Invalid officer status. Allowed: ${allowedStatuses.join(', ')}`, 400);
    }

    const updated = await withTransaction(async (conn) => {
      return officerModel.updateOfficer(
        officerId,
        {
          full_name: optionalString(req.body.full_name),
          mobile: optionalString(req.body.mobile),
          department: optionalString(req.body.department),
          designation: optionalString(req.body.designation),
          specialization: req.body.specialization !== undefined ? optionalString(req.body.specialization) : undefined,
          jurisdiction: req.body.jurisdiction !== undefined ? optionalString(req.body.jurisdiction) : undefined,
          status: status || undefined,
          is_active: req.body.is_active,
        },
        conn
      );
    });

    if (!updated) {
      throw new AppError('Officer not found.', 404);
    }

    return res.status(200).json({
      success: true,
      message: 'Officer profile updated successfully.',
      data: { officer: updated },
    });
  } catch (err) {
    return next(err);
  }
}

async function generateReport(req, res, next) {
  try {
    const [dashboard, officers, topLossCases] = await Promise.all([
      complaintModel.getAdminDashboardStats(),
      officerModel.listOfficers(),
      pool.query(
        `SELECT complaint_id, title, category, status, financial_loss,
                DATE_FORMAT(incident_date, '%Y-%m-%d') AS incident_date, created_at
         FROM complaints
         ORDER BY COALESCE(financial_loss, 0) DESC, created_at DESC
         LIMIT 25`
      ),
    ]);

    const report = {
      generated_at: new Date().toISOString(),
      generated_by: req.user.full_name,
      summary: dashboard.summary,
      breakdown_by_category: dashboard.charts.byCategory,
      breakdown_by_status: dashboard.charts.byStatus,
      monthly_trend: dashboard.charts.monthly,
      officer_workload: officers.map((o) => ({
        officer_id: o.id,
        full_name: o.full_name,
        badge_number: o.badge_number,
        department: o.department,
        status: o.status,
        assigned_count: Number(o.assigned_count || 0),
        resolved_count: Number(o.resolved_count || 0),
      })),
      cases: topLossCases[0],
    };

    if (req.query.format === 'csv') {
      const headers = ['Complaint ID', 'Title', 'Category', 'Status', 'Financial Loss', 'Incident Date', 'Created At'];
      const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const lines = [
        headers.join(','),
        ...report.cases.map((c) =>
          [
            c.complaint_id,
            c.title,
            c.category,
            c.status,
            c.financial_loss ?? '',
            c.incident_date,
            new Date(c.created_at).toISOString(),
          ]
            .map(escapeCsv)
            .join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="cyber-crime-report.csv"');
      return res.send(lines.join('\n'));
    }

    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  getAllComplaints,
  updateComplaintStatus,
  assignOfficer,
  getUsers,
  toggleUserStatus,
  getOfficers,
  createOfficer,
  updateOfficer,
  generateReport,
};
