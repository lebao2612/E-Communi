const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const adminMiddleware = require('../middleware/adminAuth');
const adminController = require('../controllers/adminController');

router.use(authMiddleware, adminMiddleware);

router.get('/stats', adminController.getStats);
router.get('/reports', adminController.getReports);
router.patch('/reports/:id', adminController.resolveReport);
router.get('/users', adminController.getUsers);
router.patch('/users/:id/verify', adminController.toggleUserVerified);
router.patch('/users/:id/suspend', adminController.toggleUserSuspended);
router.get('/posts', adminController.getPosts);
router.delete('/posts/:id', adminController.deletePost);
router.get('/audit-logs', adminController.getAuditLogs);

module.exports = router;
