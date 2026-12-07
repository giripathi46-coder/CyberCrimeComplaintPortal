const path = require('path');
const { withTransaction } = require('../config/db');
const complaintModel = require('../models/complaintModel');
const complaintUpdateModel = require('../models/complaintUpdateModel');
const evidenceModel = require('../models/evidenceModel');
const assignmentModel = require('../models/assignmentModel');
const { generateComplaintId } = require('../utils/generateId');
const { COMPLAINT_STATUSES, sanitizeString } = require('../utils/sanitize');
const { validateComplaintInput, validateStatusUpdate } = require('../middleware/validate');
const { computeFileSha256, cleanupUploadedFiles } = require('../middleware/upload');
const { AppError } = require('../middleware/errorHandler');

async function assertComplaintAccess(complaintId, user) {
  const complaint = await complaintModel.findByComplaintId(complaintId);
  if (!complaint) {
    throw new AppError(`Complaint ${complaintId} was not found.`, 404);
  }

  if (user.role === 'admin') {
    return complaint;
  }

  if (user.role === 'citizen') {
    if (complaint.user_id !== user.id) {
      throw new AppError('Access denied. You can only access your own complaints.', 403);
    }
    return complaint;
  }

  if (user.role === 'officer') {
    const assigned = await assignmentModel.isOfficerAssigned(complaintId, user.officer_id);
    if (!assigned) {
      throw new AppError('Access denied. This complaint is not assigned to you.', 403);
    }
    return complaint;
  }

  throw new AppError('Access denied.', 403);
}

async function generateUniqueComplaintId(conn) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generateComplaintId();
    const exists = await complaintModel.existsByComplaintId(candidate, conn);
    if (!exists) return candidate;
  }
  throw new AppError('Unable to generate unique complaint ID. Please try again.', 500);
}

async function createComplaint(req, res, next) {
  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  try {
    const validation = validateComplaintInput(req.body);
    if (!validation.isValid) {
      cleanupUploadedFiles(uploadedFiles);
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const result = await withTransaction(async (conn) => {
      const complaintId = await generateUniqueComplaintId(conn);

      const complaint = await complaintModel.createComplaint(
        {
          complaint_id: complaintId,
          user_id: req.user.id,
          ...validation.data,
          status: 'Submitted',
        },
        conn
      );

      await complaintUpdateModel.addUpdate(
        {
          complaint_id: complaintId,
          updated_by: req.user.id,
          status: 'Submitted',
          remarks: 'Complaint filed by citizen and logged in the Cyber Crime Portal.',
        },
        conn
      );

      for (const file of uploadedFiles) {
        const sha256 = await computeFileSha256(file.path);
        await evidenceModel.addEvidence(
          {
            complaint_id: complaintId,
            uploaded_by: req.user.id,
            original_name: path.basename(file.originalname),
            stored_name: file.filename,
            file_path: file.path,
            mime_type: file.mimetype,
            file_size: file.size,
            sha256_hash: sha256,
          },
          conn
        );
      }

      const updates = await complaintUpdateModel.listByComplaintId(complaintId, conn);
      const evidence = await evidenceModel.listByComplaintId(complaintId, conn);
      const refreshed = await complaintModel.findByComplaintId(complaintId, conn);

      return { complaint: refreshed || complaint, updates, evidence };
    });

    return res.status(201).json({
      success: true,
      message: `Complaint ${result.complaint.complaint_id} submitted successfully.`,
      data: result,
    });
  } catch (err) {
    cleanupUploadedFiles(uploadedFiles);
    return next(err);
  }
}

async function getCitizenDashboard(req, res, next) {
  try {
    const stats = await complaintModel.getStatsForUser(req.user.id);
    const recent = await complaintModel.listComplaints({
      userId: req.user.id,
      page: 1,
      limit: 5,
      sort: 'newest',
    });

    return res.status(200).json({
      success: true,
      data: {
        stats,
        recentComplaints: recent.complaints,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getComplaints(req, res, next) {
  try {
    const {
      search = '',
      status = '',
      category = '',
      sort = 'newest',
      page = 1,
      limit = 10,
    } = req.query;

    const filter = {
      search: sanitizeString(search) || '',
      status: sanitizeString(status) || '',
      category: sanitizeString(category) || '',
      sort: sort === 'oldest' ? 'oldest' : 'newest',
      page,
      limit,
    };

    if (req.user.role === 'citizen') {
      filter.userId = req.user.id;
    } else if (req.user.role === 'officer') {
      if (!req.user.officer_id) {
        throw new AppError('Officer profile not linked to this account.', 403);
      }
      filter.officerId = req.user.officer_id;
    }

    const result = await complaintModel.listComplaints(filter);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getComplaintById(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    const complaint = await assertComplaintAccess(complaintId, req.user);
    const [updates, evidence] = await Promise.all([
      complaintUpdateModel.listByComplaintId(complaintId),
      evidenceModel.listByComplaintId(complaintId),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        complaint,
        updates,
        evidence,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateComplaint(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    const existing = await assertComplaintAccess(complaintId, req.user);

    if (req.user.role === 'officer') {
      throw new AppError('Officers cannot alter citizen complaint details; use status/remarks updates instead.', 403);
    }

    if (req.user.role === 'citizen' && !['Submitted', 'Pending'].includes(existing.status)) {
      throw new AppError('Complaints under review or investigation cannot be edited.', 400);
    }

    const validation = validateComplaintInput(req.body);
    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const updated = await withTransaction(async (conn) => {
      const saved = await complaintModel.updateComplaintDetails(complaintId, validation.data, conn);
      await complaintUpdateModel.addUpdate(
        {
          complaint_id: complaintId,
          updated_by: req.user.id,
          status: existing.status,
          remarks: `Complaint details updated by ${req.user.role}.`,
        },
        conn
      );
      return saved;
    });

    return res.status(200).json({
      success: true,
      message: 'Complaint updated successfully.',
      data: { complaint: updated },
    });
  } catch (err) {
    return next(err);
  }
}

async function addComplaintUpdate(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    const existing = await assertComplaintAccess(complaintId, req.user);

    if (!['admin', 'officer'].includes(req.user.role)) {
      throw new AppError('Only cybercrime officers or administrators can post official updates.', 403);
    }

    const requestedStatus = sanitizeString(req.body.status) || existing.status;
    const validation = validateStatusUpdate({
      status: requestedStatus,
      remarks: req.body.remarks,
    });

    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    if (!COMPLAINT_STATUSES.includes(validation.data.status)) {
      throw new AppError('Invalid status value.', 400);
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
      message: 'Complaint update recorded successfully.',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getComplaintUpdates(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    await assertComplaintAccess(complaintId, req.user);
    const updates = await complaintUpdateModel.listByComplaintId(complaintId);

    return res.status(200).json({
      success: true,
      data: { updates },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  assertComplaintAccess,
  createComplaint,
  getCitizenDashboard,
  getComplaints,
  getComplaintById,
  updateComplaint,
  addComplaintUpdate,
  getComplaintUpdates,
};
