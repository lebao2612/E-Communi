const mongoose = require('mongoose');
const AuditLog = require('../models/AuditLog');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { destroyCloudinaryUrls } = require('./cloudinaryCleanupService');
const { escapeRegex, buildAccentInsensitiveRegex } = require('../utils/textNormalize');
const logger = require('../utils/logger');

const VALID_ACTIONS = new Set([
  'delete_post',
  'suspend_user',
  'unsuspend_user',
  'verify_user',
  'unverify_user',
  'resolve_report',
  'dismiss_report',
]);

const recordAdminAction = async ({
  actorId,
  action,
  targetType,
  targetId,
  reason = '',
  metadata = {},
}) => {
  if (mongoose.connection.readyState !== 1) return null;
  if (!actorId || !targetId || !VALID_ACTIONS.has(action)) return null;
  try {
    return await AuditLog.create({
      actor: actorId,
      action,
      targetType,
      targetId,
      reason: String(reason || '')
        .trim()
        .slice(0, 300),
      metadata,
    });
  } catch (err) {
    logger.warn({ err: err.message, action }, 'Failed to persist admin audit log');
    return null;
  }
};

const getAuditLogs = async ({ action = 'all', limit = 50 } = {}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const filter = {};
  if (action && action !== 'all' && VALID_ACTIONS.has(action)) {
    filter.action = action;
  }

  const logs = await AuditLog.find(filter)
    .populate('actor', '_id username fullname avatar')
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  return { logs };
};

const getAdminPosts = async ({ q = '', limit = 30 } = {}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const trimmed = String(q || '').trim();
  const filter = {};

  if (trimmed) {
    const regex = buildAccentInsensitiveRegex(trimmed) || new RegExp(escapeRegex(trimmed), 'i');
    filter.$or = [{ content: regex }, { quoteText: regex }, { hashtags: regex }];
  }

  const posts = await Post.find(filter)
    .populate('user', '_id username fullname avatar isVerifiedBadge isSuspended')
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  return {
    posts: posts.map((p) => ({
      _id: p._id,
      content: p.content || p.quoteText || '',
      privacy: p.privacy || 'public',
      status: p.status || 'published',
      imagesCount: Array.isArray(p.images) ? p.images.length : 0,
      likesCount: Array.isArray(p.likes) ? p.likes.length : 0,
      commentsCount: Array.isArray(p.comments) ? p.comments.length : 0,
      createdAt: p.createdAt,
      user: p.user || null,
    })),
  };
};

const deletePostAsAdmin = async ({ postId, adminUserId, reason = '' }) => {
  ensureObjectId(postId, 'postId');
  ensureObjectId(adminUserId, 'adminUserId');

  const deletedPost = await Post.findByIdAndDelete(postId);
  if (!deletedPost) {
    throw createHttpError('Không tìm thấy bài viết', 404);
  }

  await Promise.all([
    Comment.deleteMany({ postId }),
    Notification.deleteMany({ post: postId }),
    User.updateMany({ savedPosts: postId }, { $pull: { savedPosts: postId } }),
  ]);

  const orphanUrls = [
    ...(deletedPost.images || []),
    ...(deletedPost.media || []).map((m) => m?.url).filter(Boolean),
  ];
  if (orphanUrls.length > 0) {
    void destroyCloudinaryUrls(orphanUrls);
  }

  await recordAdminAction({
    actorId: adminUserId,
    action: 'delete_post',
    targetType: 'post',
    targetId: deletedPost._id,
    reason: reason || 'Xóa trực tiếp từ bảng quản trị',
    metadata: {
      authorId: deletedPost.user ? String(deletedPost.user) : null,
      snippet: String(deletedPost.content || '').slice(0, 120),
    },
  });

  return {
    message: 'Đã xóa bài viết và ghi nhật ký kiểm duyệt',
    postId: String(deletedPost._id),
  };
};

module.exports = {
  recordAdminAction,
  getAuditLogs,
  getAdminPosts,
  deletePostAsAdmin,
};
