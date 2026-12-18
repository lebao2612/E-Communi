const jwt = require('jsonwebtoken');
const searchService = require('../services/searchService');
const asyncHandler = require('../utils/asyncHandler');

const extractOptionalUserId = (req) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    try {
        const token = authHeader.slice(7).trim();
        const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
        return decoded?.userId || null;
    } catch {
        return null;
    }
};

// @route   GET /api/search
// @desc    Search for users and/or posts
// @access  Public (filters blocked users when authenticated)
exports.search = asyncHandler(async (req, res) => {
    const result = await searchService.search({
        q: req.validated.q,
        type: req.validated.type,
        page: req.validated.page,
        limit: req.validated.limit,
        currentUserId: extractOptionalUserId(req),
    });

    return res.status(200).json(result);
});
