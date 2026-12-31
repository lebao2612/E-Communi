const asyncHandler = require('../utils/asyncHandler');
const adminService = require('../services/adminService');
const auditLogService = require('../services/auditLogService');

exports.getStats = asyncHandler(async (req, res) => {
  const data = await adminService.getDashboardStats();
  res.json(data);
});

exports.getReports = asyncHandler(async (req, res) => {
  const data = await adminService.getReports({
    status: req.query.status || 'pending',
    limit: req.query.limit || 30,
  });
  res.json(data);
});

exports.resolveReport = asyncHandler(async (req, res) => {
  const data = await adminService.resolveReport({
    reportId: req.params.id,
    adminUserId: req.userId,
    action: req.body?.action || 'dismiss',
  });
  res.json(data);
});

exports.getUsers = asyncHandler(async (req, res) => {
  const data = await adminService.getAdminUsers({
    q: req.query.q || '',
    limit: req.query.limit || 30,
  });
  res.json(data);
});

exports.toggleUserVerified = asyncHandler(async (req, res) => {
  const data = await adminService.toggleUserVerified({
    targetUserId: req.params.id,
    adminUserId: req.userId,
  });
  res.json(data);
});

exports.toggleUserSuspended = asyncHandler(async (req, res) => {
  const data = await adminService.toggleUserSuspended({
    targetUserId: req.params.id,
    adminUserId: req.userId,
  });
  res.json(data);
});

exports.getAuditLogs = asyncHandler(async (req, res) => {
  const data = await auditLogService.getAuditLogs({
    action: req.query.action || 'all',
    limit: req.query.limit || 50,
  });
  res.json(data);
});

exports.getPosts = asyncHandler(async (req, res) => {
  const data = await auditLogService.getAdminPosts({
    q: req.query.q || '',
    limit: req.query.limit || 30,
  });
  res.json(data);
});

exports.deletePost = asyncHandler(async (req, res) => {
  const data = await auditLogService.deletePostAsAdmin({
    postId: req.params.id,
    adminUserId: req.userId,
    reason: req.body?.reason || '',
  });
  res.json(data);
});
