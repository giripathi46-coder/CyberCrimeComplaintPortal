const express = require('express');
const adminController = require('../controllers/adminController');
const { authenticate } = require('../middleware/auth');
const { authorizeRoles } = require('../middleware/role');

const router = express.Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/dashboard', adminController.getDashboard);
router.get('/complaints', adminController.getAllComplaints);
router.put('/complaints/:id/status', adminController.updateComplaintStatus);
router.post('/complaints/:id/assign', adminController.assignOfficer);

router.get('/users', adminController.getUsers);
router.patch('/users/:id/status', adminController.toggleUserStatus);

router.get('/officers', adminController.getOfficers);
router.post('/officers', adminController.createOfficer);
router.put('/officers/:id', adminController.updateOfficer);

router.get('/reports', adminController.generateReport);

module.exports = router;
