const {
  register,
  login,
  refreshToken,
  logout,
  getActiveSessions,
  revokeSession,
  revokeOtherSessions,
} = require('./auth/authSessionService');
const {
  forgotPassword,
  verifyOtp,
  resetPassword,
  changePassword,
} = require('./auth/authPasswordService');
const { googleLogin, googleCompleteRegistration } = require('./auth/authOAuthService');
const { verifyEmailOtp, resendVerificationOtp } = require('./auth/authVerificationService');

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  getActiveSessions,
  revokeSession,
  revokeOtherSessions,
  forgotPassword,
  verifyOtp,
  resetPassword,
  changePassword,
  googleLogin,
  googleCompleteRegistration,
  verifyEmailOtp,
  resendVerificationOtp,
};
