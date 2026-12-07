const express = require('express');
const officerController = require('../controllers/officerController');
const { authenticate } = require('../middleware/auth');
const { authorizeRoles } = require('../middleware/role');

const router = express.Router();

router.use(authenticate, authorizeRoles('officer'));

router.get('/dashboard', officerController.getDashboard);
router.get('/complaints', officerController.getAssignedComplaints);
router.put('/complaints/:id/status', officerController.updateComplaintStatus);
router.post('/complaints/:id/updates', officerController.addInvestigationUpdate);

module.exports = router;
