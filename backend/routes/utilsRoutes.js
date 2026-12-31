const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const utilsController = require('../controllers/utilsController');

// GET /api/utils/link-preview?url=... (Task C2 - SSRF-safe OpenGraph fetcher)
router.get('/link-preview', authMiddleware, utilsController.getLinkPreview);

module.exports = router;
