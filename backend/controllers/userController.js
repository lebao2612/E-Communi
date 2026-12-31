const userService = require('../services/userService');
const authService = require('../services/authService');
const notificationService = require('../services/notificationService');
const accountSecurityService = require('../services/accountSecurityService');
const asyncHandler = require('../utils/asyncHandler');
const { getRefreshTokenCookieOptions } = require('../utils/cookieOptions');
const { extractSessionMeta } = require('../services/auth/sessionHelpers');

// [GET] /api/users/
exports.getAllUsers = asyncHandler(async (req, res) => {
  const users = await userService.getAllUsers({
    currentUserId: req.userId,
    limit: req.query.limit,
    skip: req.query.skip,
  });
  res.json(users);
});

// [GET] /api/users/:username/replies
exports.getUserReplies = asyncHandler(async (req, res) => {
  const result = await userService.getUserReplies(req.validated.username);
  res.json(result);
});

// [GET] /api/users/:username
exports.getUserByUsername = asyncHandler(async (req, res) => {
  const user = await userService.getUserByUsername(req.validated.username);
  res.json(user);
});

// [POST] /api/users/register
exports.register = asyncHandler(async (req, res) => {
  const result = await authService.register({
    username: req.validated.username,
    fullname: req.validated.fullname,
    email: req.validated.email,
    password: req.validated.password,
    confirmPassword: req.validated.confirmPassword,
    avatar: req.validated.avatar,
  });

  res.status(201).json(result);
});

//[POST] /api/users/login
exports.login = asyncHandler(async (req, res) => {
  const result = await authService.login({
    identifier: req.validated.identifier || req.validated.username,
    username: req.validated.username,
    password: req.validated.password,
    sessionMeta: extractSessionMeta(req),
  });

  if (result.requireTwoFactor) {
    return res.json(result);
  }

  // Lưu refresh token vào httpOnly Cookie an toàn
  res.cookie('refreshToken', result.refreshToken, getRefreshTokenCookieOptions());

  res.json(result);
});

// [POST] /api/users/refresh-token
exports.refreshToken = asyncHandler(async (req, res) => {
  const result = await authService.refreshToken(
    req.validated.refreshToken,
    extractSessionMeta(req)
  );

  // Ghi đè cookie refreshToken mới vào trình duyệt (Refresh Token Rotation)
  res.cookie('refreshToken', result.refreshToken, getRefreshTokenCookieOptions());

  res.json({
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
  });
});

// [POST] /api/users/logout
exports.logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken || req.body?.refreshToken;
  const result = await authService.logout(token, req.sessionId || null);

  // Xóa cookie refreshToken
  res.clearCookie('refreshToken', {
    ...getRefreshTokenCookieOptions(),
    maxAge: 0,
  });

  res.json(result);
});

// [GET] /api/users/sessions
exports.getSessions = asyncHandler(async (req, res) => {
  const result = await authService.getActiveSessions({
    userId: req.userId,
    currentSessionId: req.sessionId || null,
  });
  res.json(result);
});

// [DELETE] /api/users/sessions/:sessionId
exports.revokeSession = asyncHandler(async (req, res) => {
  const result = await authService.revokeSession({
    userId: req.userId,
    targetSessionId: req.params.sessionId,
    currentSessionId: req.sessionId || null,
  });
  if (result.isCurrentRevoked) {
    res.clearCookie('refreshToken', {
      ...getRefreshTokenCookieOptions(),
      maxAge: 0,
    });
  }
  res.json(result);
});

// [DELETE] /api/users/sessions
exports.revokeOtherSessions = asyncHandler(async (req, res) => {
  const result = await authService.revokeOtherSessions({
    userId: req.userId,
    currentSessionId: req.sessionId || null,
  });
  res.json(result);
});

// [GET] /api/users/me
exports.getMe = asyncHandler(async (req, res) => {
  const user = await userService.getMe(req.userId);
  res.json(user);
});

// [PUT] /api/users/update
exports.updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUser({ userId: req.userId, updates: req.validated.updates });
  res.json(user);
});

// [POST] /api/users/follow/:id
exports.followUser = asyncHandler(async (req, res) => {
  const result = await userService.followUser({
    currentUserId: req.userId,
    targetUserId: req.validated.userId,
  });

  res.status(200).json(result);
});

// [POST] /api/users/unfollow/:id
exports.unfollowUser = asyncHandler(async (req, res) => {
  const result = await userService.unfollowUser({
    currentUserId: req.userId,
    targetUserId: req.validated.userId,
  });

  res.status(200).json(result);
});

// [GET] /api/users/followers/:id
exports.getFollowers = asyncHandler(async (req, res) => {
  const followers = await userService.getFollowers(req.validated.userId);
  res.json(followers);
});

// [GET] /api/users/following/:id
exports.getFollowing = asyncHandler(async (req, res) => {
  const following = await userService.getFollowing(req.validated.userId);
  res.json(following);
});

// [POST] /api/users/block/:id
exports.blockUser = asyncHandler(async (req, res) => {
  const result = await userService.blockUser({
    currentUserId: req.userId,
    targetUserId: req.validated.userId,
  });
  res.status(200).json(result);
});

// [POST] /api/users/unblock/:id
exports.unblockUser = asyncHandler(async (req, res) => {
  const result = await userService.unblockUser({
    currentUserId: req.userId,
    targetUserId: req.validated.userId,
  });
  res.status(200).json(result);
});

// [POST] /api/users/mute/:id
exports.muteUser = asyncHandler(async (req, res) => {
  const result = await userService.muteUser({
    currentUserId: req.userId,
    targetUserId: req.validated.userId,
  });
  res.status(200).json(result);
});

// [POST] /api/users/unmute/:id
exports.unmuteUser = asyncHandler(async (req, res) => {
  const result = await userService.unmuteUser({
    currentUserId: req.userId,
    targetUserId: req.validated.userId,
  });
  res.status(200).json(result);
});

// [GET] /api/users/safety/lists
exports.getSafetyLists = asyncHandler(async (req, res) => {
  const result = await userService.getSafetyLists(req.userId);
  res.status(200).json(result);
});

// [POST] /api/users/forgot-password
exports.forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(req.validated.identifier);
  res.json(result);
});

// [POST] /api/users/verify-otp
exports.verifyOtp = asyncHandler(async (req, res) => {
  const result = await authService.verifyOtp({
    email: req.validated.email,
    otp: req.validated.otp,
  });
  res.json(result);
});

// [POST] /api/users/reset-password
exports.resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword({
    email: req.validated.email,
    resetToken: req.validated.resetToken,
    newPassword: req.validated.newPassword,
    confirmPassword: req.validated.confirmPassword,
  });

  res.json(result);
});

// [POST] /api/users/google-login
exports.googleLogin = asyncHandler(async (req, res) => {
  const { idToken } = req.body;
  const result = await authService.googleLogin(idToken, extractSessionMeta(req));

  // Nếu là TH1 (đã có tài khoản), set cookie refreshToken và trả về accessToken
  if (!result.isNewUser && result.refreshToken) {
    res.cookie('refreshToken', result.refreshToken, getRefreshTokenCookieOptions());
    return res.json({
      isNewUser: false,
      message: result.message,
      accessToken: result.accessToken,
      user: result.user,
    });
  }

  // Nếu là TH2 (chưa có tài khoản), trả về thông tin để hoàn tất profile
  res.json({
    isNewUser: true,
    message: result.message,
    googleSetupToken: result.googleSetupToken,
    defaultInfo: result.defaultInfo,
  });
});

// [POST] /api/users/google-complete
exports.googleCompleteRegistration = asyncHandler(async (req, res) => {
  const { googleSetupToken, username, fullname, bio } = req.body;
  const result = await authService.googleCompleteRegistration({
    googleSetupToken,
    username,
    fullname,
    bio,
    sessionMeta: extractSessionMeta(req),
  });

  // Set cookie refreshToken
  res.cookie('refreshToken', result.refreshToken, getRefreshTokenCookieOptions());

  res.status(201).json({
    message: result.message,
    accessToken: result.accessToken,
    user: result.user,
  });
});

// [POST] /api/users/verify-email (Kích hoạt email OTP sau khi đăng ký)
exports.verifyEmail = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  const result = await authService.verifyEmailOtp({
    email,
    otp,
    sessionMeta: extractSessionMeta(req),
  });

  // Set cookie refreshToken
  res.cookie('refreshToken', result.refreshToken, getRefreshTokenCookieOptions());

  res.json({
    message: result.message,
    accessToken: result.accessToken,
    user: result.user,
  });
});

// [POST] /api/users/resend-verification-otp (Gửi lại mã OTP kích hoạt)
exports.resendVerificationOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const result = await authService.resendVerificationOtp({ email });

  res.json(result);
});

// [PATCH] /api/users/change-password (Đổi mật khẩu trong Cài đặt - Task 4.2)
exports.changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changePassword({
    userId: req.userId,
    currentPassword: req.validated.currentPassword,
    newPassword: req.validated.newPassword,
    confirmPassword: req.validated.confirmPassword,
    sessionMeta: extractSessionMeta(req),
  });

  // Cập nhật refreshToken mới vào httpOnly cookie (thu hồi phiên cũ trên thiết bị khác)
  res.cookie('refreshToken', result.refreshToken, getRefreshTokenCookieOptions());

  res.json({
    message: result.message,
    accessToken: result.accessToken,
  });
});

// [GET] /api/users/mentions/suggest?q=&limit=8 (Gợi ý username khi gõ @mention)
exports.suggestMentions = asyncHandler(async (req, res) => {
  const result = await userService.suggestMentions({
    currentUserId: req.userId,
    q: req.query.q || '',
    limit: req.query.limit || 8,
  });

  res.json(result);
});

// [GET] /api/users/suggestions?limit=6 (Gợi ý theo dõi dựa trên bạn chung)
exports.getSuggestedUsers = asyncHandler(async (req, res) => {
  const result = await userService.getSuggestedUsers({
    currentUserId: req.userId,
    limit: req.query.limit || 6,
  });

  res.json(result);
});

// [PUT] /api/users/pin-post/:postId (Ghim / Bỏ ghim bài viết trên trang cá nhân)
exports.togglePinPost = asyncHandler(async (req, res) => {
  const result = await userService.togglePinPost({
    currentUserId: req.userId,
    postId: req.params.postId,
  });

  res.json(result);
});

// [GET] /api/users/notification-preferences (Task C1)
exports.getNotificationPreferences = asyncHandler(async (req, res) => {
  const result = await notificationService.getNotificationPreferences(req.userId);
  res.json(result);
});

// [PATCH] /api/users/notification-preferences (Task C1)
exports.updateNotificationPreferences = asyncHandler(async (req, res) => {
  const result = await notificationService.updateNotificationPreferences({
    userId: req.userId,
    preferences: req.body || {},
  });
  res.json(result);
});

// [PATCH] /api/users/privacy (Task C3.1)
exports.updatePrivacy = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.updateAccountPrivacy({
    userId: req.userId,
    isPrivateAccount: req.body?.isPrivateAccount,
  });
  res.json(result);
});

// [GET] /api/users/follow-requests (Task C3.1)
exports.getFollowRequests = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.getFollowRequests(req.userId);
  res.json(result);
});

// [POST] /api/users/follow-requests/:requesterId/accept (Task C3.1)
exports.acceptFollowRequest = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.acceptFollowRequest({
    currentUserId: req.userId,
    requesterId: req.params.requesterId,
  });
  res.json(result);
});

// [POST] /api/users/follow-requests/:requesterId/reject (Task C3.1)
exports.rejectFollowRequest = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.rejectFollowRequest({
    currentUserId: req.userId,
    requesterId: req.params.requesterId,
  });
  res.json(result);
});

// [POST] /api/users/2fa/setup (Task C3.2)
exports.setupTwoFactor = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.setupTwoFactor(req.userId);
  res.json(result);
});

// [POST] /api/users/2fa/verify-enable (Task C3.2)
exports.verifyEnableTwoFactor = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.verifyAndEnableTwoFactor({
    userId: req.userId,
    code: req.body?.code,
  });
  res.json(result);
});

// [POST] /api/users/2fa/disable (Task C3.2)
exports.disableTwoFactor = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.disableTwoFactor({
    userId: req.userId,
    password: req.body?.password || '',
    code: req.body?.code || '',
  });
  res.json(result);
});

// [POST] /api/users/login/2fa (Task C3.2)
exports.verifyTwoFactorLogin = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.verifyTwoFactorLogin({
    twoFactorToken: req.body?.twoFactorToken,
    code: req.body?.code,
    sessionMeta: extractSessionMeta(req),
  });
  res.cookie('refreshToken', result.refreshToken, getRefreshTokenCookieOptions());
  res.json(result);
});

// [DELETE] /api/users/me (Task C3.3)
exports.deleteOwnAccount = asyncHandler(async (req, res) => {
  const result = await accountSecurityService.deleteOwnAccount({
    userId: req.userId,
    password: req.body?.password || '',
    confirmText: req.body?.confirmText || '',
  });
  res.clearCookie('refreshToken', {
    ...getRefreshTokenCookieOptions(),
    maxAge: 0,
  });
  res.json(result);
});
