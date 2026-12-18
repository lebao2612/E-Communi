const reportService = require('../services/reportService');
const asyncHandler = require('../utils/asyncHandler');

exports.createReport = asyncHandler(async (req, res) => {
    const { targetType, targetId, reason, details } = req.body;
    const result = await reportService.createReport({
        reporterId: req.userId,
        targetType,
        targetId,
        reason,
        details,
    });

    res.status(201).json(result);
});

exports.getMyReports = asyncHandler(async (req, res) => {
    const result = await reportService.getMyReports(req.userId);
    res.status(200).json(result);
});
