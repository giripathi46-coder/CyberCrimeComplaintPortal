const path = require('path');
const fs = require('fs');
const { withTransaction } = require('../config/db');
const evidenceModel = require('../models/evidenceModel');
const complaintUpdateModel = require('../models/complaintUpdateModel');
const { assertComplaintAccess } = require('./complaintController');
const { UPLOAD_ROOT, computeFileSha256, cleanupUploadedFiles } = require('../middleware/upload');
const { sanitizeString } = require('../utils/sanitize');
const { AppError } = require('../middleware/errorHandler');

async function uploadEvidence(req, res, next) {
  const uploadedFiles = Array.isArray(req.files) ? req.files : [];
  try {
    const complaintId = sanitizeString(req.params.id);
    const complaint = await assertComplaintAccess(complaintId, req.user);

    if (uploadedFiles.length === 0) {
      throw new AppError('Please select at least one valid evidence file to upload.', 400);
    }

    const insertedEvidence = await withTransaction(async (conn) => {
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

      await complaintUpdateModel.addUpdate(
        {
          complaint_id: complaintId,
          updated_by: req.user.id,
          status: complaint.status,
          remarks: `${uploadedFiles.length} supporting evidence file(s) uploaded by ${req.user.full_name}.`,
        },
        conn
      );

      return evidenceModel.listByComplaintId(complaintId, conn);
    });

    return res.status(201).json({
      success: true,
      message: `${uploadedFiles.length} evidence file(s) uploaded successfully.`,
      data: {
        evidence: insertedEvidence,
      },
    });
  } catch (err) {
    cleanupUploadedFiles(uploadedFiles);
    return next(err);
  }
}

async function listEvidence(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    await assertComplaintAccess(complaintId, req.user);
    const evidence = await evidenceModel.listByComplaintId(complaintId);

    return res.status(200).json({
      success: true,
      data: { evidence },
    });
  } catch (err) {
    return next(err);
  }
}

async function downloadEvidence(req, res, next) {
  try {
    const complaintId = sanitizeString(req.params.id);
    const evidenceId = Number.parseInt(req.params.evidenceId, 10);

    if (!Number.isInteger(evidenceId) || evidenceId <= 0) {
      throw new AppError('Invalid evidence ID.', 400);
    }

    await assertComplaintAccess(complaintId, req.user);

    const record = await evidenceModel.findById(evidenceId);
    if (!record || record.complaint_id !== complaintId) {
      throw new AppError('Evidence record not found for this complaint.', 404);
    }

    const resolvedPath = path.resolve(UPLOAD_ROOT, record.stored_name);
    if (!resolvedPath.startsWith(UPLOAD_ROOT) || !fs.existsSync(resolvedPath)) {
      throw new AppError('Evidence file is unavailable on storage.', 404);
    }

    const isPreview = req.query.preview === '1';
    const disposition = isPreview ? 'inline' : 'attachment';
    const safeFilename = record.original_name.replace(/["\r\n]/g, '_');

    res.setHeader('Content-Type', record.mime_type);
    res.setHeader('Content-Disposition', `${disposition}; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    return res.sendFile(resolvedPath);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  uploadEvidence,
  listEvidence,
  downloadEvidence,
};
