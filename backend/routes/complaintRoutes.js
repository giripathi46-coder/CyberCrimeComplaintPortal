const express = require('express');
const complaintController = require('../controllers/complaintController');
const evidenceController = require('../controllers/evidenceController');
const { authenticate } = require('../middleware/auth');
const { authorizeRoles } = require('../middleware/role');
const { uploadMiddleware } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate);

// Citizen Dashboard Summary
router.get('/dashboard', authorizeRoles('citizen'), complaintController.getCitizenDashboard);

// Complaints CRUD
router.post(
  '/',
  authorizeRoles('citizen', 'admin'),
  uploadMiddleware.array('evidence', 5),
  complaintController.createComplaint
);
router.get('/', complaintController.getComplaints);
router.get('/:id', complaintController.getComplaintById);
router.put('/:id', authorizeRoles('citizen', 'admin'), complaintController.updateComplaint);

// Complaint Updates Timeline
router.post(
  '/:id/updates',
  authorizeRoles('admin', 'officer'),
  complaintController.addComplaintUpdate
);
router.get('/:id/updates', complaintController.getComplaintUpdates);

// Evidence Management
router.post(
  '/:id/evidence',
  uploadMiddleware.array('evidence', 5),
  evidenceController.uploadEvidence
);
router.get('/:id/evidence', evidenceController.listEvidence);
router.get('/:id/evidence/:evidenceId/download', evidenceController.downloadEvidence);

module.exports = router;
