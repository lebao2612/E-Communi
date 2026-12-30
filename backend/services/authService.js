const { register, login, refreshToken, logout } = require('./auth/authSessionService');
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
  forgotPassword,
  verifyOtp,
  resetPassword,
  googleLogin,
  googleCompleteRegistration,
  verifyEmailOtp,
  resendVerificationOtp,
  changePassword,
};
