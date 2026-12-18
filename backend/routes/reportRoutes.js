const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const reportController = require('../controllers/reportController');

router.post('/', authMiddleware, reportController.createReport);
router.get('/my', authMiddleware, reportController.getMyReports);

module.exports = router;
