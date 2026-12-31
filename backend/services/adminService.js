const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Report = require('../models/Report');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { markUserSuspended, markUserActive } = require('./suspensionGuard');
const { forceDisconnectUser } = require('./realtimeService');
const { destroyCloudinaryUrls } = require('./cloudinaryCleanupService');
const { recordAdminAction } = require('./auditLogService');

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildLast7DaysKeys = () => {
  const days = [];
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    const label = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    days.push({ key, label, users: 0, posts: 0 });
  }
  return days;
};

const getDashboardStats = async () => {
  const now = new Date();
  const sevenDaysAgo = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6)
  );

  const [
    totalUsers,
    totalPosts,
    totalComments,
    totalMessages,
    pendingReports,
    verifiedUsers,
    suspendedUsers,
    dailyUsersAgg,
    dailyPostsAgg,
  ] = await Promise.all([
    User.countDocuments({}),
    Post.countDocuments({}),
    Comment.countDocuments({}),
    Message.countDocuments({}),
    Report.countDocuments({ status: 'pending' }),
    User.countDocuments({ isVerifiedBadge: true }),
    User.countDocuments({ isSuspended: true }),
    User.aggregate([
      { $match: { createdAt: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
    Post.aggregate([
      { $match: { createdAt: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const dailyMap = new Map(buildLast7DaysKeys().map((d) => [d.key, d]));
  dailyUsersAgg.forEach((row) => {
    if (dailyMap.has(row._id)) dailyMap.get(row._id).users = row.count;
  });
  dailyPostsAgg.forEach((row) => {
    if (dailyMap.has(row._id)) dailyMap.get(row._id).posts = row.count;
  });

  return {
    overview: {
      totalUsers,
      totalPosts,
      totalComments,
      totalMessages,
      pendingReports,
      verifiedUsers,
      suspendedUsers,
    },
    dailyActivity: Array.from(dailyMap.values()),
  };
};

const getReports = async ({ status = 'pending', limit = 30 } = {}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const filter = {};
  if (
    status &&
    status !== 'all' &&
    ['pending', 'reviewed', 'resolved', 'dismissed'].includes(status)
  ) {
    filter.status = status;
  }

  const reports = await Report.find(filter)
    .populate('reporter', 'username fullname avatar')
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  const postIds = reports.filter((r) => r.targetType === 'post').map((r) => r.targetId);
  const userIds = reports.filter((r) => r.targetType === 'user').map((r) => r.targetId);

  const [posts, users] = await Promise.all([
    postIds.length > 0
      ? Post.find({ _id: { $in: postIds } })
          .select('_id content quoteText images user createdAt')
          .populate('user', 'username fullname avatar')
          .lean()
      : [],
    userIds.length > 0
      ? User.find({ _id: { $in: userIds } })
          .select('_id username fullname avatar isSuspended isVerifiedBadge role')
          .lean()
      : [],
  ]);

  const postMap = new Map(posts.map((p) => [String(p._id), p]));
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  const enriched = reports.map((r) => ({
    ...r,
    targetPreview:
      r.targetType === 'post'
        ? postMap.get(String(r.targetId)) || null
        : userMap.get(String(r.targetId)) || null,
  }));

  return { reports: enriched };
};

const resolveReport = async ({ reportId, adminUserId, action = 'dismiss' }) => {
  ensureObjectId(reportId, 'reportId');

  const report = await Report.findById(reportId);
  if (!report) {
    throw createHttpError('Không tìm thấy báo cáo', 404);
  }

  if (action === 'delete_post') {
    if (report.targetType !== 'post') {
      throw createHttpError('Báo cáo này không phải bài viết', 400);
    }
    const deletedPost = await Post.findByIdAndDelete(report.targetId);
    await Comment.deleteMany({ postId: report.targetId });
    await Notification.deleteMany({ post: report.targetId });
    if (deletedPost) {
      const orphanUrls = [
        ...(deletedPost.images || []),
        ...(deletedPost.media || []).map((m) => m.url),
      ];
      void destroyCloudinaryUrls(orphanUrls);
    }
    report.status = 'resolved';
  } else if (action === 'suspend_user') {
    let targetUserId = report.targetType === 'user' ? report.targetId : null;
    if (!targetUserId && report.targetType === 'post') {
      const targetPost = await Post.findById(report.targetId).select('user').lean();
      targetUserId = targetPost?.user || null;
    }
    if (!targetUserId) {
      throw createHttpError('Không xác định được tài khoản để khóa', 404);
    }
    if (String(targetUserId) === String(adminUserId)) {
      throw createHttpError('Không thể tự khóa tài khoản quản trị của chính mình', 400);
    }
    const targetUser = await User.findById(targetUserId).select('role');
    if (targetUser?.role === 'admin') {
      throw createHttpError('Không thể khóa tài khoản quản trị viên khác', 403);
    }
    await User.findByIdAndUpdate(targetUserId, {
      isSuspended: true,
      refreshToken: null,
      sessions: [],
    });
    markUserSuspended(targetUserId);
    forceDisconnectUser(targetUserId);
    report.status = 'resolved';
  } else if (action === 'resolve') {
    report.status = 'resolved';
  } else {
    report.status = 'dismissed';
  }

  await report.save();

  const auditAction =
    action === 'delete_post'
      ? 'delete_post'
      : action === 'suspend_user'
        ? 'suspend_user'
        : action === 'resolve'
          ? 'resolve_report'
          : 'dismiss_report';
  await recordAdminAction({
    actorId: adminUserId,
    action: auditAction,
    targetType: 'report',
    targetId: report._id,
    reason: `Xử lý báo cáo (${action})`,
    metadata: { reportTargetType: report.targetType, reportTargetId: String(report.targetId) },
  });

  return {
    message: 'Đã xử lý báo cáo thành công',
    report,
  };
};

const getAdminUsers = async ({ q = '', limit = 30 } = {}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const trimmed = String(q || '').trim();
  const filter = {};

  if (trimmed) {
    const regex = new RegExp(escapeRegex(trimmed), 'i');
    filter.$or = [{ username: regex }, { fullname: regex }, { email: regex }];
  }

  const users = await User.find(filter)
    .select(
      '_id username fullname email avatar role isVerifiedBadge isSuspended isEmailVerified createdAt'
    )
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  return { users };
};

const toggleUserVerified = async ({ targetUserId, adminUserId = null }) => {
  ensureObjectId(targetUserId, 'targetUserId');

  const user = await User.findById(targetUserId).select('_id username isVerifiedBadge');
  if (!user) {
    throw createHttpError('Không tìm thấy người dùng', 404);
  }

  user.isVerifiedBadge = !user.isVerifiedBadge;
  await user.save();

  if (adminUserId) {
    await recordAdminAction({
      actorId: adminUserId,
      action: user.isVerifiedBadge ? 'verify_user' : 'unverify_user',
      targetType: 'user',
      targetId: user._id,
      reason: user.isVerifiedBadge
        ? `Cấp tích xanh @${user.username}`
        : `Gỡ tích xanh @${user.username}`,
    });
  }

  return {
    message: user.isVerifiedBadge
      ? `Đã cấp tích xanh cho @${user.username}`
      : `Đã gỡ tích xanh khỏi @${user.username}`,
    user: {
      _id: user._id,
      username: user.username,
      isVerifiedBadge: user.isVerifiedBadge,
    },
  };
};

const toggleUserSuspended = async ({ targetUserId, adminUserId }) => {
  ensureObjectId(targetUserId, 'targetUserId');
  if (String(targetUserId) === String(adminUserId)) {
    throw createHttpError('Không thể tự khóa tài khoản của chính mình', 400);
  }

  const user = await User.findById(targetUserId).select('_id username role isSuspended');
  if (!user) {
    throw createHttpError('Không tìm thấy người dùng', 404);
  }
  if (user.role === 'admin') {
    throw createHttpError('Không thể khóa tài khoản quản trị viên khác', 403);
  }

  const nextSuspended = !user.isSuspended;
  user.isSuspended = nextSuspended;
  if (nextSuspended) {
    user.refreshToken = null;
    user.sessions = [];
  }
  await user.save();

  if (nextSuspended) {
    markUserSuspended(targetUserId);
    forceDisconnectUser(targetUserId);
  } else {
    markUserActive(targetUserId);
  }

  await recordAdminAction({
    actorId: adminUserId,
    action: nextSuspended ? 'suspend_user' : 'unsuspend_user',
    targetType: 'user',
    targetId: user._id,
    reason: nextSuspended
      ? `Khóa tài khoản @${user.username}`
      : `Mở khóa tài khoản @${user.username}`,
    metadata: { username: user.username, isSuspended: nextSuspended },
  });

  return {
    message: nextSuspended
      ? `Đã khóa tài khoản @${user.username}`
      : `Đã mở khóa tài khoản @${user.username}`,
    user: {
      _id: user._id,
      username: user.username,
      isSuspended: user.isSuspended,
    },
  };
};

module.exports = {
  getDashboardStats,
  getReports,
  resolveReport,
  getAdminUsers,
  toggleUserVerified,
  toggleUserSuspended,
};
