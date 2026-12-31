const mongoose = require('mongoose');
const User = require('../models/User');
const logger = require('../utils/logger');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { createNotification } = require('./notificationService');
const { destroyCloudinaryUrls } = require('./cloudinaryCleanupService');
const { normalizeSearchText } = require('../utils/textNormalize');

const SAFE_USER_SELECT =
  '-password -refreshToken -sessions -twoFactorSecret -twoFactorTempSecret -twoFactorBackupCodes';

const getAllUsers = async ({ currentUserId = null, limit = 50, skip = 0 } = {}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const safeSkip = Math.max(Number(skip) || 0, 0);

  const filter = { isSuspended: { $ne: true } };
  if (currentUserId && mongoose.Types.ObjectId.isValid(currentUserId)) {
    const viewer = await User.findById(currentUserId).select('blockedUsers blockedBy').lean();
    if (viewer) {
      const blockedIds = [...(viewer.blockedUsers || []), ...(viewer.blockedBy || [])];
      if (blockedIds.length > 0) {
        filter._id = { $nin: blockedIds };
      }
    }
  }

  return User.find(filter)
    .select(SAFE_USER_SELECT)
    .sort({ createdAt: -1 })
    .skip(safeSkip)
    .limit(safeLimit);
};

const getUserByUsername = async (username) => {
  const user = await User.findOne({ username }).select(SAFE_USER_SELECT);
  if (!user) {
    throw createHttpError('User not found', 404);
  }
  return user;
};

const getMe = async (userId) => {
  ensureObjectId(userId, 'userId');

  const user = await User.findById(userId).select(SAFE_USER_SELECT);
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  return user;
};

const updateUser = async ({ userId, updates }) => {
  ensureObjectId(userId, 'userId');

  const allowedUpdates = ['fullname', 'bio', 'avatar', 'coverImage'];
  const actualUpdates = {};

  Object.keys(updates).forEach((key) => {
    if (allowedUpdates.includes(key)) {
      actualUpdates[key] = updates[key];
    }
  });

  if (actualUpdates.fullname !== undefined) {
    actualUpdates.fullnameNormalized = normalizeSearchText(actualUpdates.fullname);
  }

  let previousMedia = null;
  if (actualUpdates.avatar !== undefined || actualUpdates.coverImage !== undefined) {
    previousMedia = await User.findById(userId).select('avatar coverImage').lean();
  }

  const user = await User.findByIdAndUpdate(userId, actualUpdates, { new: true }).select(
    SAFE_USER_SELECT
  );
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  if (previousMedia) {
    const replacedUrls = [];
    if (
      actualUpdates.avatar !== undefined &&
      previousMedia.avatar &&
      previousMedia.avatar !== actualUpdates.avatar
    ) {
      replacedUrls.push(previousMedia.avatar);
    }
    if (
      actualUpdates.coverImage !== undefined &&
      previousMedia.coverImage &&
      previousMedia.coverImage !== actualUpdates.coverImage
    ) {
      replacedUrls.push(previousMedia.coverImage);
    }
    if (replacedUrls.length > 0) {
      void destroyCloudinaryUrls(replacedUrls);
    }
  }

  return user;
};

/**
 * Follow một người dùng với cơ chế Atomic Update và chống Race Condition
 */
const followUser = async ({ currentUserId, targetUserId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(targetUserId, 'targetUserId');

  // 1. Chặn người dùng tự follow chính mình
  if (currentUserId.toString() === targetUserId.toString()) {
    throw createHttpError('Bạn không thể tự theo dõi chính mình', 400);
  }

  // 2. Kiểm tra tài khoản hiện tại và kiểm tra chế độ riêng tư của tài khoản đích (Task C3.1)
  const [currentUserExists, targetUser] = await Promise.all([
    User.exists({ _id: currentUserId }),
    User.findById(targetUserId).select('isPrivateAccount followers followRequests').lean(),
  ]);
  if (!currentUserExists) {
    throw createHttpError('Tài khoản của bạn không tồn tại', 404);
  }
  if (!targetUser) {
    throw createHttpError('Người dùng không tồn tại', 404);
  }

  const alreadyFollowing = (targetUser.followers || []).some(
    (id) => String(id) === String(currentUserId)
  );
  if (alreadyFollowing) {
    throw createHttpError('Bạn đã theo dõi người dùng này rồi', 400);
  }

  if (targetUser.isPrivateAccount) {
    const alreadyRequested = (targetUser.followRequests || []).some(
      (id) => String(id) === String(currentUserId)
    );
    if (alreadyRequested) {
      throw createHttpError('Bạn đã gửi yêu cầu theo dõi người dùng này rồi', 400);
    }

    await User.updateOne({ _id: targetUserId }, { $addToSet: { followRequests: currentUserId } });
    createNotification({
      recipientId: targetUserId,
      senderId: currentUserId,
      type: 'follow_request',
    }).catch((err) => logger.error({ err: err.message }, 'Follow request notification error'));

    return {
      message: 'Đã gửi yêu cầu theo dõi. Chờ người dùng phê duyệt.',
      status: 'requested',
    };
  }

  // 3. Cập nhật Atomic: Dùng $addToSet đảm bảo không bao giờ bị trùng lặp ID
  // Điều kiện followers: { $ne: currentUserId } ngăn chặn ghi đè nếu đã theo dõi
  const updateTarget = await User.updateOne(
    { _id: targetUserId, followers: { $ne: currentUserId } },
    { $addToSet: { followers: currentUserId } }
  );

  // Nếu không khớp document nào (matchedCount === 0), phân loại lỗi cụ thể
  if (updateTarget.matchedCount === 0) {
    throw createHttpError('Bạn đã theo dõi người dùng này rồi', 400);
  }

  // 4. Cập nhật atomic danh sách following của currentUser
  await User.updateOne({ _id: currentUserId }, { $addToSet: { following: targetUserId } });

  // 5. Gửi thông báo realtime (bất đồng bộ ngầm, không chặn phản hồi của client)
  createNotification({
    recipientId: targetUserId,
    senderId: currentUserId,
    type: 'follow',
  }).catch((err) => logger.error({ err: err.message }, 'Follow notification error'));

  return { message: 'Theo dõi người dùng thành công' };
};

/**
 * Hủy theo dõi một người dùng với cơ chế Atomic Update
 */
const unfollowUser = async ({ currentUserId, targetUserId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(targetUserId, 'targetUserId');

  // 1. Chặn người dùng tự hủy follow chính mình
  if (currentUserId.toString() === targetUserId.toString()) {
    throw createHttpError('Bạn không thể tự hủy theo dõi chính mình', 400);
  }

  // 2. Cập nhật Atomic: Chỉ xóa nếu targetUser đang có currentUserId trong followers
  const updateTarget = await User.updateOne(
    { _id: targetUserId, followers: currentUserId },
    { $pull: { followers: currentUserId } }
  );

  if (updateTarget.matchedCount === 0) {
    // Allow cancelling a pending follow request on a private account
    const cancelReq = await User.updateOne(
      { _id: targetUserId, followRequests: currentUserId },
      { $pull: { followRequests: currentUserId } }
    );
    if (cancelReq.matchedCount > 0) {
      return { message: 'Đã hủy yêu cầu theo dõi', status: 'cancelled' };
    }
    const targetExists = await User.exists({ _id: targetUserId });
    if (!targetExists) {
      throw createHttpError('Người dùng không tồn tại', 404);
    }
    throw createHttpError('Bạn chưa theo dõi người dùng này', 400);
  }

  // 3. Cập nhật atomic danh sách following của currentUser
  await User.updateOne({ _id: currentUserId }, { $pull: { following: targetUserId } });

  return { message: 'Hủy theo dõi người dùng thành công' };
};

const getFollowers = async (userId) => {
  ensureObjectId(userId, 'userId');

  const user = await User.findById(userId).populate('followers', 'username fullname avatar');
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  return user.followers;
};

const getFollowing = async (userId) => {
  ensureObjectId(userId, 'userId');

  const user = await User.findById(userId).populate('following', 'username fullname avatar');
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  return user.following;
};

const getUserReplies = async (username) => {
  const user = await User.findOne({ username }).select('_id username fullname avatar');
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  const replies = await Comment.find({ user: user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('user', 'username fullname avatar')
    .populate('replyTo', 'username fullname avatar')
    .populate({
      path: 'postId',
      select: 'content images createdAt user postType',
      populate: { path: 'user', select: 'username fullname avatar' },
    });

  return {
    message: 'Lấy danh sách trả lời thành công',
    data: replies,
  };
};

const blockUser = async ({ currentUserId, targetUserId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(targetUserId, 'targetUserId');

  if (currentUserId.toString() === targetUserId.toString()) {
    throw createHttpError('Bạn không thể tự chặn chính mình', 400);
  }

  const targetExists = await User.exists({ _id: targetUserId });
  if (!targetExists) {
    throw createHttpError('Người dùng không tồn tại', 404);
  }

  // Atomic block + two-way unfollow cleanup
  const [updatedCurrent] = await Promise.all([
    User.findByIdAndUpdate(
      currentUserId,
      {
        $addToSet: { blockedUsers: targetUserId },
        $pull: { following: targetUserId, followers: targetUserId },
      },
      { new: true }
    ).select('blockedUsers following followers'),
    User.updateOne(
      { _id: targetUserId },
      {
        $addToSet: { blockedBy: currentUserId },
        $pull: { following: currentUserId, followers: currentUserId },
      }
    ),
  ]);

  return {
    message: 'Đã chặn người dùng thành công',
    blockedUsers: updatedCurrent ? updatedCurrent.blockedUsers : [],
  };
};

const unblockUser = async ({ currentUserId, targetUserId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(targetUserId, 'targetUserId');

  const [updatedCurrent] = await Promise.all([
    User.findByIdAndUpdate(
      currentUserId,
      { $pull: { blockedUsers: targetUserId } },
      { new: true }
    ).select('blockedUsers'),
    User.updateOne({ _id: targetUserId }, { $pull: { blockedBy: currentUserId } }),
  ]);

  return {
    message: 'Đã bỏ chặn người dùng',
    blockedUsers: updatedCurrent ? updatedCurrent.blockedUsers : [],
  };
};

const muteUser = async ({ currentUserId, targetUserId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(targetUserId, 'targetUserId');

  if (currentUserId.toString() === targetUserId.toString()) {
    throw createHttpError('Bạn không thể tự tắt tiếng chính mình', 400);
  }

  const targetExists = await User.exists({ _id: targetUserId });
  if (!targetExists) {
    throw createHttpError('Người dùng không tồn tại', 404);
  }

  const updatedCurrent = await User.findByIdAndUpdate(
    currentUserId,
    { $addToSet: { mutedUsers: targetUserId } },
    { new: true }
  ).select('mutedUsers');

  return {
    message: 'Đã tắt tiếng người dùng này trên bảng tin của bạn',
    mutedUsers: updatedCurrent ? updatedCurrent.mutedUsers : [],
  };
};

const unmuteUser = async ({ currentUserId, targetUserId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(targetUserId, 'targetUserId');

  const updatedCurrent = await User.findByIdAndUpdate(
    currentUserId,
    { $pull: { mutedUsers: targetUserId } },
    { new: true }
  ).select('mutedUsers');

  return {
    message: 'Đã bật lại bài viết từ người dùng này',
    mutedUsers: updatedCurrent ? updatedCurrent.mutedUsers : [],
  };
};

const getSafetyLists = async (currentUserId) => {
  ensureObjectId(currentUserId, 'currentUserId');

  const user = await User.findById(currentUserId)
    .select('blockedUsers mutedUsers')
    .populate('blockedUsers', 'username fullname avatar')
    .populate('mutedUsers', 'username fullname avatar');

  if (!user) {
    throw createHttpError('User not found', 404);
  }

  return {
    message: 'Lấy danh sách an toàn thành công',
    blockedUsers: user.blockedUsers || [],
    mutedUsers: user.mutedUsers || [],
  };
};

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const suggestMentions = async ({ currentUserId, q = '', limit = 8 }) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 8, 1), 15);
  const cleaned = String(q || '')
    .trim()
    .replace(/^@+/, '')
    .slice(0, 40);

  let excludeIds = [];
  let followingSet = new Set();

  if (currentUserId && mongoose.Types.ObjectId.isValid(currentUserId)) {
    const viewer = await User.findById(currentUserId)
      .select('blockedUsers blockedBy following')
      .lean();
    if (viewer) {
      excludeIds = [...(viewer.blockedUsers || []), ...(viewer.blockedBy || [])];
      followingSet = new Set((viewer.following || []).map((id) => String(id)));
    }
  }

  const filter = {};
  if (excludeIds.length > 0) {
    filter._id = { $nin: excludeIds };
  }

  if (cleaned) {
    const regex = new RegExp(escapeRegex(cleaned), 'i');
    filter.$or = [{ username: regex }, { fullname: regex }];
  }

  // Fetch a slightly wider pool so we can rank prefix + following matches cleanly
  const candidates = await User.find(filter)
    .select('_id username fullname avatar')
    .limit(safeLimit * 4)
    .lean();

  const lowerQ = cleaned.toLowerCase();
  const ranked = candidates
    .map((u) => {
      const uname = String(u.username || '').toLowerCase();
      const fname = String(u.fullname || '').toLowerCase();
      const isFollowing = followingSet.has(String(u._id));
      const isSelf = currentUserId && String(u._id) === String(currentUserId);

      let score = 0;
      if (isFollowing) score += 20;
      if (isSelf) score -= 5;
      if (lowerQ) {
        if (uname === lowerQ) score += 100;
        else if (uname.startsWith(lowerQ)) score += 60;
        else if (fname.startsWith(lowerQ)) score += 40;
        else if (uname.includes(lowerQ)) score += 25;
        else if (fname.includes(lowerQ)) score += 15;
      }
      return {
        _id: u._id,
        username: u.username,
        fullname: u.fullname,
        avatar: u.avatar,
        isFollowing,
        _score: score,
      };
    })
    .sort((a, b) => b._score - a._score || String(a.username).localeCompare(String(b.username)))
    .slice(0, safeLimit)
    .map(({ _score, ...user }) => user);

  return { users: ranked };
};

const togglePinPost = async ({ currentUserId, postId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(postId, 'postId');

  const post = await Post.findById(postId).select('_id user');
  if (!post) {
    throw createHttpError('Bài viết không tồn tại', 404);
  }
  if (String(post.user) !== String(currentUserId)) {
    throw createHttpError('Bạn chỉ có thể ghim bài viết của chính mình', 403);
  }

  const user = await User.findById(currentUserId).select('pinnedPost');
  if (!user) {
    throw createHttpError('User not found', 404);
  }

  const isAlreadyPinned = user.pinnedPost && String(user.pinnedPost) === String(postId);
  const nextPinnedPost = isAlreadyPinned ? null : postId;

  await User.findByIdAndUpdate(currentUserId, { pinnedPost: nextPinnedPost });

  return {
    message: isAlreadyPinned ? 'Đã bỏ ghim bài viết' : 'Đã ghim bài viết lên đầu trang cá nhân',
    pinnedPost: nextPinnedPost,
  };
};

const getSuggestedUsers = async ({ currentUserId, limit = 6 }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  const safeLimit = Math.min(Math.max(Number(limit) || 6, 1), 20);

  const viewer = await User.findById(currentUserId)
    .select('following blockedUsers blockedBy')
    .lean();

  if (!viewer) {
    return { users: [] };
  }

  const followingIds = (viewer.following || []).map((id) => String(id));
  const followingSet = new Set(followingIds);
  const excludeIds = [
    String(currentUserId),
    ...followingIds,
    ...(viewer.blockedUsers || []).map((id) => String(id)),
    ...(viewer.blockedBy || []).map((id) => String(id)),
  ];

  const candidates = await User.find({
    _id: { $nin: excludeIds },
    isSuspended: { $ne: true },
  })
    .select('_id username fullname avatar bio isVerifiedBadge followers')
    .limit(safeLimit * 6)
    .lean();

  const ranked = candidates
    .map((candidate) => {
      const candidateFollowerIds = (candidate.followers || []).map((id) => String(id));
      let mutualCount = 0;
      for (const fId of candidateFollowerIds) {
        if (followingSet.has(fId)) mutualCount += 1;
      }
      return {
        _id: candidate._id,
        username: candidate.username,
        fullname: candidate.fullname,
        avatar: candidate.avatar,
        bio: candidate.bio || '',
        isVerifiedBadge: Boolean(candidate.isVerifiedBadge),
        mutualCount,
        followerCount: candidateFollowerIds.length,
      };
    })
    .sort((a, b) => b.mutualCount - a.mutualCount || b.followerCount - a.followerCount)
    .slice(0, safeLimit)
    .map(({ followerCount: _followerCount, ...rest }) => rest);

  return { users: ranked };
};

module.exports = {
  getAllUsers,
  getUserByUsername,
  getMe,
  updateUser,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
  getUserReplies,
  blockUser,
  unblockUser,
  muteUser,
  unmuteUser,
  getSafetyLists,
  suggestMentions,
  togglePinPost,
  getSuggestedUsers,
};
