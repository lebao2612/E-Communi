const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Story = require('../models/Story');
const Notification = require('../models/Notification');
const Conversation = require('../models/Conversation');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const {
  generateTotpSecret,
  verifyTotpCode,
  buildOtpAuthUri,
  encryptSecret,
  decryptSecret,
  generateBackupCodes,
} = require('../utils/totpUtils');
const { createNotification } = require('./notificationService');
const { destroyCloudinaryUrls } = require('./cloudinaryCleanupService');
const { forceDisconnectUser } = require('./realtimeService');
const { issueUserSession, revokeAllUserSessions } = require('./auth/sessionHelpers');
const logger = require('../utils/logger');

const REQUESTER_SELECT = '_id username fullname avatar isVerifiedBadge';

/* ---------------------- C3.1: Private Account & Follow Requests ---------------------- */

const updateAccountPrivacy = async ({ userId, isPrivateAccount }) => {
  ensureObjectId(userId, 'userId');
  if (typeof isPrivateAccount !== 'boolean') {
    throw createHttpError('isPrivateAccount phải là giá trị boolean', 400);
  }

  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  user.isPrivateAccount = isPrivateAccount;

  // When switching from Private -> Public, auto-approve pending follow requests so nobody stays stuck
  let autoApprovedCount = 0;
  if (!isPrivateAccount && Array.isArray(user.followRequests) && user.followRequests.length > 0) {
    const pendingIds = [...user.followRequests];
    autoApprovedCount = pendingIds.length;
    user.followRequests = [];
    await user.save();

    await Promise.all([
      User.updateOne({ _id: userId }, { $addToSet: { followers: { $each: pendingIds } } }),
      User.updateMany({ _id: { $in: pendingIds } }, { $addToSet: { following: userId } }),
    ]);
  } else {
    await user.save();
  }

  return {
    message: isPrivateAccount
      ? 'Đã bật chế độ tài khoản riêng tư'
      : 'Đã chuyển tài khoản sang chế độ công khai',
    isPrivateAccount: user.isPrivateAccount,
    autoApprovedCount,
  };
};

const getFollowRequests = async (userId) => {
  ensureObjectId(userId, 'userId');
  const user = await User.findById(userId)
    .select('isPrivateAccount followRequests')
    .populate('followRequests', REQUESTER_SELECT)
    .lean();
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  return {
    isPrivateAccount: Boolean(user.isPrivateAccount),
    requests: user.followRequests || [],
  };
};

const acceptFollowRequest = async ({ currentUserId, requesterId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(requesterId, 'requesterId');

  const updated = await User.updateOne(
    { _id: currentUserId, followRequests: requesterId },
    {
      $pull: { followRequests: requesterId },
      $addToSet: { followers: requesterId },
    }
  );
  if (updated.matchedCount === 0) {
    throw createHttpError('Không tìm thấy yêu cầu theo dõi này', 404);
  }

  await User.updateOne({ _id: requesterId }, { $addToSet: { following: currentUserId } });

  createNotification({
    recipientId: requesterId,
    senderId: currentUserId,
    type: 'follow_accepted',
  }).catch((err) => logger.warn({ err: err.message }, 'follow_accepted notification error'));

  return {
    message: 'Đã chấp nhận yêu cầu theo dõi',
    requesterId: String(requesterId),
  };
};

const rejectFollowRequest = async ({ currentUserId, requesterId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(requesterId, 'requesterId');

  const updated = await User.updateOne(
    { _id: currentUserId, followRequests: requesterId },
    { $pull: { followRequests: requesterId } }
  );
  if (updated.matchedCount === 0) {
    throw createHttpError('Không tìm thấy yêu cầu theo dõi này', 404);
  }

  return {
    message: 'Đã từ chối yêu cầu theo dõi',
    requesterId: String(requesterId),
  };
};

/* ---------------------- C3.2: 2FA (TOTP Authenticator) ---------------------- */

const setupTwoFactor = async (userId) => {
  ensureObjectId(userId, 'userId');
  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }
  if (user.twoFactorEnabled) {
    throw createHttpError('Xác thực 2 lớp (2FA) đã được bật trên tài khoản này', 400);
  }

  const secret = generateTotpSecret();
  user.twoFactorTempSecret = encryptSecret(secret);
  await user.save();

  const otpauthUrl = buildOtpAuthUri({
    secret,
    accountName: user.email || user.username,
    issuer: 'BChat',
  });

  return {
    message: 'Hãy thêm khóa bí mật vào ứng dụng Authenticator và nhập mã 6 số để kích hoạt',
    secret,
    otpauthUrl,
  };
};

const verifyAndEnableTwoFactor = async ({ userId, code }) => {
  ensureObjectId(userId, 'userId');
  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }
  if (!user.twoFactorTempSecret) {
    throw createHttpError('Vui lòng khởi tạo thiết lập 2FA trước khi xác minh', 400);
  }

  const secret = decryptSecret(user.twoFactorTempSecret);
  if (!verifyTotpCode(secret, code)) {
    throw createHttpError('Mã xác thực 6 chữ số không chính xác hoặc đã hết hạn', 400);
  }

  const plainBackupCodes = generateBackupCodes(8);
  const hashedBackupCodes = await Promise.all(plainBackupCodes.map((c) => bcrypt.hash(c, 10)));

  user.twoFactorSecret = user.twoFactorTempSecret;
  user.twoFactorTempSecret = '';
  user.twoFactorEnabled = true;
  user.twoFactorBackupCodes = hashedBackupCodes;
  await user.save();

  return {
    message: 'Đã bật xác thực 2 lớp (2FA) thành công! Hãy lưu lại bộ mã khôi phục bên dưới.',
    twoFactorEnabled: true,
    backupCodes: plainBackupCodes,
  };
};

const disableTwoFactor = async ({ userId, password = '', code = '' }) => {
  ensureObjectId(userId, 'userId');
  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }
  if (!user.twoFactorEnabled) {
    throw createHttpError('Xác thực 2 lớp (2FA) chưa được bật', 400);
  }

  let authorized = false;
  if (password && user.authProvider === 'local') {
    authorized = await bcrypt.compare(password, user.password);
  }
  if (!authorized && code && user.twoFactorSecret) {
    const secret = decryptSecret(user.twoFactorSecret);
    authorized = verifyTotpCode(secret, code);
  }

  if (!authorized) {
    throw createHttpError('Vui lòng nhập đúng mật khẩu hiện tại hoặc mã 2FA 6 số để tắt 2FA', 400);
  }

  user.twoFactorEnabled = false;
  user.twoFactorSecret = '';
  user.twoFactorTempSecret = '';
  user.twoFactorBackupCodes = [];
  await user.save();

  return {
    message: 'Đã tắt xác thực 2 lớp (2FA)',
    twoFactorEnabled: false,
  };
};

const verifyTwoFactorLogin = async ({ twoFactorToken, code, sessionMeta = {} }) => {
  if (!twoFactorToken || !code) {
    throw createHttpError('Vui lòng cung cấp phiên xác thực và mã 2FA', 400);
  }

  let payload;
  try {
    payload = jwt.verify(twoFactorToken, process.env.ACCESS_TOKEN_SECRET);
  } catch {
    throw createHttpError('Phiên xác thực 2 lớp đã hết hạn. Vui lòng đăng nhập lại.', 403);
  }

  if (payload?.purpose !== 'LOGIN_2FA' || !payload?.userId) {
    throw createHttpError('Token xác thực 2 lớp không hợp lệ', 403);
  }

  const user = await User.findById(payload.userId);
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }
  if (user.isSuspended) {
    throw createHttpError('Tài khoản của bạn đã bị tạm khóa bởi quản trị viên.', 403);
  }
  if (!user.twoFactorEnabled || !user.twoFactorSecret) {
    throw createHttpError('Tài khoản này chưa bật xác thực 2 lớp', 400);
  }

  const cleanCode = String(code).trim().toUpperCase();
  const secret = decryptSecret(user.twoFactorSecret);
  let verified = verifyTotpCode(secret, cleanCode);

  // Allow consuming one-time backup recovery code (e.g. ABCD-EF12)
  if (
    !verified &&
    Array.isArray(user.twoFactorBackupCodes) &&
    user.twoFactorBackupCodes.length > 0
  ) {
    for (let i = 0; i < user.twoFactorBackupCodes.length; i += 1) {
      const matched = await bcrypt.compare(cleanCode, user.twoFactorBackupCodes[i]);
      if (matched) {
        user.twoFactorBackupCodes.splice(i, 1);
        verified = true;
        break;
      }
    }
  }

  if (!verified) {
    throw createHttpError('Mã xác thực 2 lớp hoặc mã khôi phục không chính xác', 401);
  }

  const { accessToken, refreshToken } = await issueUserSession(user, sessionMeta);
  return {
    accessToken,
    refreshToken,
  };
};

/* ---------------------- C3.3: Self Account Deletion ---------------------- */

const deleteOwnAccount = async ({ userId, password = '', confirmText = '' }) => {
  ensureObjectId(userId, 'userId');
  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  if (
    String(confirmText || '')
      .trim()
      .toUpperCase() !== 'XOA TAI KHOAN'
  ) {
    throw createHttpError('Vui lòng nhập chính xác "XOA TAI KHOAN" để xác nhận xóa tài khoản', 400);
  }

  if (user.authProvider !== 'google') {
    if (!password) {
      throw createHttpError('Vui lòng nhập mật khẩu hiện tại để xác nhận xóa tài khoản', 400);
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw createHttpError('Mật khẩu không chính xác', 401);
    }
  }

  const [userPosts, userStories] = await Promise.all([
    Post.find({ user: userId }).select('_id images media').lean(),
    Story.find({ user: userId }).select('_id mediaUrl').lean(),
  ]);

  const mediaUrls = [];
  if (user.avatar) mediaUrls.push(user.avatar);
  if (user.coverImage) mediaUrls.push(user.coverImage);
  userPosts.forEach((p) => {
    (p.images || []).forEach((u) => mediaUrls.push(u));
    (p.media || []).forEach((m) => m?.url && mediaUrls.push(m.url));
  });
  userStories.forEach((s) => {
    if (s.mediaUrl) mediaUrls.push(s.mediaUrl);
  });

  await revokeAllUserSessions(user, 'Tài khoản đã bị xóa theo yêu cầu.');
  forceDisconnectUser(userId, 'Tài khoản đã được xóa thành công.');

  const postIds = userPosts.map((p) => p._id);

  await Promise.all([
    Post.deleteMany({ user: userId }),
    Comment.deleteMany({ $or: [{ user: userId }, { postId: { $in: postIds } }] }),
    Story.deleteMany({ user: userId }),
    Notification.deleteMany({ $or: [{ recipient: userId }, { sender: userId }] }),
    User.updateMany(
      {},
      {
        $pull: {
          followers: userId,
          following: userId,
          followRequests: userId,
          blockedUsers: userId,
          blockedBy: userId,
          mutedUsers: userId,
        },
      }
    ),
    Conversation.updateMany(
      { participants: userId },
      { $pull: { participants: userId, admins: userId } }
    ),
    User.deleteOne({ _id: userId }),
  ]);

  if (mediaUrls.length > 0) {
    void destroyCloudinaryUrls(mediaUrls);
  }

  return {
    message: 'Tài khoản và dữ liệu cá nhân của bạn đã được xóa vĩnh viễn',
    deleted: true,
  };
};

module.exports = {
  updateAccountPrivacy,
  getFollowRequests,
  acceptFollowRequest,
  rejectFollowRequest,
  setupTwoFactor,
  verifyAndEnableTwoFactor,
  disableTwoFactor,
  verifyTwoFactorLogin,
  deleteOwnAccount,
};
