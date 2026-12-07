const { withTransaction } = require('../config/db');
const complaintModel = require('../models/complaintModel');
const complaintUpdateModel = require('../models/complaintUpdateModel');
const assignmentModel = require('../models/assignmentModel');
const officerModel = require('../models/officerModel');
const { sanitizeString } = require('../utils/sanitize');
const { validateStatusUpdate } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

async function getDashboard(req, res, next) {
  try {
    if (!req.user.officer_id) {
      throw new AppError('Officer profile is not linked to this account.', 403);
    }

    const [officer, stats, recent] = await Promise.all([
      officerModel.findOfficerById(req.user.officer_id),
      complaintModel.getStatsForOfficer(req.user.officer_id),
      complaintModel.listComplaints({
        officerId: req.user.officer_id,
        page: 1,
        limit: 8,
        sort: 'newest',
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        officer,
        stats,
        recentComplaints: recent.complaints,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getAssignedComplaints(req, res, next) {
  try {
    if (!req.user.officer_id) {
      throw new AppError('Officer profile is not linked to this account.', 403);
    }

    const {
      search = '',
      status = '',
      category = '',
      sort = 'newest',
      page = 1,
      limit = 10,
    } = req.query;

    const result = await complaintModel.listComplaints({
      officerId: req.user.officer_id,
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

async function assertOfficerAssigned(complaintId, officerId) {
  const complaint = await complaintModel.findByComplaintId(complaintId);
  if (!complaint) {
    throw new AppError(`Complaint ${complaintId} was not found.`, 404);
  }
  const assigned = await assignmentModel.isOfficerAssigned(complaintId, officerId);
  if (!assigned) {
    throw new AppError('Access denied. This complaint is not assigned to you.', 403);
  }
  return complaint;
}

async function updateComplaintStatus(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    await assertOfficerAssigned(complaintId, req.user.officer_id);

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
      message: `Investigation status updated to ${validation.data.status}.`,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function addInvestigationUpdate(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    const existing = await assertOfficerAssigned(complaintId, req.user.officer_id);

    const status = sanitizeString(req.body.status) || existing.status;
    const validation = validateStatusUpdate({
      status,
      remarks: req.body.remarks,
    });

    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const result = await withTransaction(async (conn) => {
      if (validation.data.status !== existing.status) {
        await complaintModel.updateStatus(complaintId, validation.data.status, conn);
      }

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

    return res.status(201).json({
      success: true,
      message: 'Investigation remark added successfully.',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  getAssignedComplaints,
  updateComplaintStatus,
  addInvestigationUpdate,
};
