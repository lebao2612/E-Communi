const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/auth');
const { authLimiter, otpLimiter } = require('../middleware/rateLimiter');
const {
  validateUsernameParam,
  validateRegisterBody,
  validateLoginBody,
  validateRefreshTokenBody,
  validateUpdateUserBody,
  validateUserIdParam,
  validateForgotPasswordBody,
  validateVerifyOtpBody,
  validateResetPasswordBody,
  validateChangePasswordBody,
} = require('../middleware/userValidation');

router.get('/me', authMiddleware, userController.getMe);
router.patch('/me', authMiddleware, validateUpdateUserBody, userController.updateUser);
router.delete('/me', authMiddleware, authLimiter, userController.deleteOwnAccount);
router.put('/update', authMiddleware, validateUpdateUserBody, userController.updateUser);
router.patch(
  '/change-password',
  authMiddleware,
  authLimiter,
  validateChangePasswordBody,
  userController.changePassword
);

// GET /api/users/ (Yêu cầu đăng nhập + hỗ trợ phân trang an toàn)
router.get('/', authMiddleware, userController.getAllUsers);

// POST /api/users/login (Áp dụng authLimiter chống brute-force)
router.post('/login', authLimiter, validateLoginBody, userController.login);

// POST /api/users/login/2fa (Xác thực bước 2 TOTP / Backup code - Task C3.2)
router.post('/login/2fa', authLimiter, userController.verifyTwoFactorLogin);

// POST /api/users/register (Áp dụng authLimiter chống spam đăng ký tài khoản)
router.post('/register', authLimiter, validateRegisterBody, userController.register);

// POST /api/users/refresh-token
router.post('/refresh-token', validateRefreshTokenBody, userController.refreshToken);

// POST /api/users/logout
router.post('/logout', userController.logout);

// Luồng Quên mật khẩu & Đặt lại mật khẩu qua OTP
// POST /api/users/forgot-password
router.post(
  '/forgot-password',
  otpLimiter,
  validateForgotPasswordBody,
  userController.forgotPassword
);

// POST /api/users/verify-otp
router.post('/verify-otp', otpLimiter, validateVerifyOtpBody, userController.verifyOtp);

// POST /api/users/reset-password
router.post(
  '/reset-password',
  authLimiter,
  validateResetPasswordBody,
  userController.resetPassword
);

// Follow system
router.post('/follow/:id', authMiddleware, validateUserIdParam, userController.followUser);
router.post('/unfollow/:id', authMiddleware, validateUserIdParam, userController.unfollowUser);
router.get('/followers/:id', validateUserIdParam, userController.getFollowers);
router.get('/following/:id', validateUserIdParam, userController.getFollowing);

// Multi-device session management (Task A1 - must be declared before /:username)
router.get('/sessions', authMiddleware, userController.getSessions);
router.delete('/sessions/:sessionId', authMiddleware, userController.revokeSession);
router.delete('/sessions', authMiddleware, userController.revokeOtherSessions);

// Notification preferences (Task C1 - must be declared before /:username)
router.get('/notification-preferences', authMiddleware, userController.getNotificationPreferences);
router.patch(
  '/notification-preferences',
  authMiddleware,
  userController.updateNotificationPreferences
);

// Privacy & Follow Requests (Task C3.1 - must be declared before /:username)
router.patch('/privacy', authMiddleware, userController.updatePrivacy);
router.get('/follow-requests', authMiddleware, userController.getFollowRequests);
router.post(
  '/follow-requests/:requesterId/accept',
  authMiddleware,
  userController.acceptFollowRequest
);
router.post(
  '/follow-requests/:requesterId/reject',
  authMiddleware,
  userController.rejectFollowRequest
);

// Two-Factor Authentication TOTP (Task C3.2 - must be declared before /:username)
router.post('/2fa/setup', authMiddleware, userController.setupTwoFactor);
router.post('/2fa/verify-enable', authMiddleware, userController.verifyEnableTwoFactor);
router.post('/2fa/disable', authMiddleware, userController.disableTwoFactor);

// Mention autocomplete & Smart Mutual-Friends Suggestions (must be declared before /:username)
router.get('/mentions/suggest', authMiddleware, userController.suggestMentions);
router.get('/suggestions', authMiddleware, userController.getSuggestedUsers);
router.put('/pin-post/:postId', authMiddleware, userController.togglePinPost);

// Safety system: Block & Mute (Task 8.1)
router.get('/safety/lists', authMiddleware, userController.getSafetyLists);
router.post('/block/:id', authMiddleware, validateUserIdParam, userController.blockUser);
router.post('/unblock/:id', authMiddleware, validateUserIdParam, userController.unblockUser);
router.post('/mute/:id', authMiddleware, validateUserIdParam, userController.muteUser);
router.post('/unmute/:id', authMiddleware, validateUserIdParam, userController.unmuteUser);

// GET /api/users/:username/replies (Task 6.2 - Profile Replies tab)
router.get('/:username/replies', validateUsernameParam, userController.getUserReplies);

// GET /api/users/:username
router.get('/:username', validateUsernameParam, userController.getUserByUsername);

// Google OAuth 2.0 routes
// POST /api/users/google-login
router.post('/google-login', authLimiter, userController.googleLogin);

// POST /api/users/google-complete
router.post('/google-complete', authLimiter, userController.googleCompleteRegistration);

// Xác thực email kích hoạt tài khoản OTP (Task 1.4)
// POST /api/users/verify-email
router.post('/verify-email', otpLimiter, userController.verifyEmail);

// POST /api/users/resend-verification-otp
router.post('/resend-verification-otp', otpLimiter, userController.resendVerificationOtp);

module.exports = router;
