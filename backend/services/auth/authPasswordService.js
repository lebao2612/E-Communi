const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const User = require('../../models/User');
const Otp = require('../../models/Otp');
const { createHttpError } = require('../../utils/errorHelpers');
const { sendOtpEmail } = require('../emailService');
const logger = require('../../utils/logger');
const { replaceAllSessionsWithCurrent, revokeAllUserSessions } = require('./sessionHelpers');

const forgotPassword = async (identifier) => {
  if (!identifier || typeof identifier !== 'string') {
    throw createHttpError('Vui lòng cung cấp email hoặc tên đăng nhập', 400);
  }
  const cleanId = identifier.trim();
  const user = await User.findOne({
    $or: [{ email: cleanId.toLowerCase() }, { username: cleanId }],
  });

  if (!user) {
    throw createHttpError('Không tìm thấy tài khoản với thông tin đã nhập', 404);
  }

  if (!user.email || !user.email.includes('@')) {
    throw createHttpError(
      'Tài khoản này chưa liên kết email. Vui lòng liên hệ quản trị viên để được hỗ trợ.',
      400
    );
  }

  const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
  const hashedOtp = await bcrypt.hash(otpCode, 10);

  await Otp.deleteMany({ email: user.email.toLowerCase(), type: 'FORGOT_PASSWORD' });
  await Otp.create({
    email: user.email.toLowerCase(),
    otp: hashedOtp,
    type: 'FORGOT_PASSWORD',
  });

  try {
    await sendOtpEmail(user.email, otpCode, user.fullname);
  } catch (mailErr) {
    logger.error({ err: mailErr.message }, 'Failed to send forgot-password OTP email');
    throw createHttpError(
      `Không thể gửi email: ${mailErr.message || 'Lỗi dịch vụ email'}. Vui lòng thử lại sau.`,
      500
    );
  }

  const [userPart, domainPart] = user.email.split('@');
  const maskedUserPart =
    userPart.length > 2
      ? userPart[0] + '*'.repeat(userPart.length - 2) + userPart[userPart.length - 1]
      : userPart[0] + '*';
  const maskedEmail = `${maskedUserPart}@${domainPart}`;

  return {
    message: 'Mã xác nhận OTP đã được gửi đến email của bạn',
    email: user.email,
    maskedEmail,
  };
};

const verifyOtp = async ({ email, otp }) => {
  if (!email || !otp) {
    throw createHttpError('Vui lòng nhập đầy đủ email và mã OTP', 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  const otpRecord = await Otp.findOne({
    email: cleanEmail,
    type: 'FORGOT_PASSWORD',
  }).sort({ createdAt: -1 });

  if (!otpRecord) {
    throw createHttpError('Mã OTP không tồn tại hoặc đã hết hạn (sau 10 phút)', 400);
  }

  const isMatch = await bcrypt.compare(String(otp).trim(), otpRecord.otp);
  if (!isMatch) {
    throw createHttpError('Mã OTP không chính xác. Vui lòng kiểm tra lại', 400);
  }

  const resetToken = jwt.sign(
    { email: cleanEmail, purpose: 'PASSWORD_RESET' },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: '10m' }
  );

  return {
    message: 'Xác thực OTP thành công',
    resetToken,
  };
};

const resetPassword = async ({ email, resetToken, newPassword, confirmPassword }) => {
  if (!email || !resetToken || !newPassword || !confirmPassword) {
    throw createHttpError('Vui lòng điền đầy đủ các thông tin', 400);
  }

  if (newPassword !== confirmPassword) {
    throw createHttpError('Mật khẩu xác nhận không khớp', 400);
  }

  if (newPassword.length < 6) {
    throw createHttpError('Mật khẩu mới phải có ít nhất 6 ký tự', 400);
  }

  const cleanEmail = email.trim().toLowerCase();

  let payload;
  try {
    payload = jwt.verify(resetToken, process.env.ACCESS_TOKEN_SECRET);
  } catch {
    throw createHttpError('Phiên đặt lại mật khẩu đã hết hạn. Vui lòng thực hiện lại từ đầu', 403);
  }

  if (payload.purpose !== 'PASSWORD_RESET' || payload.email !== cleanEmail) {
    throw createHttpError('Token đặt lại mật khẩu không hợp lệ', 403);
  }

  const user = await User.findOne({ email: cleanEmail });
  if (!user) {
    throw createHttpError('Người dùng không tồn tại', 404);
  }

  user.password = await bcrypt.hash(newPassword, 10);
  await revokeAllUserSessions(
    user,
    'Mật khẩu đã được đặt lại. Vui lòng đăng nhập lại bằng mật khẩu mới.'
  );

  await Otp.deleteMany({ email: cleanEmail });

  return {
    message: 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới',
  };
};

const changePassword = async ({
  userId,
  currentPassword,
  newPassword,
  confirmPassword,
  sessionMeta = {},
}) => {
  if (!currentPassword || !newPassword || !confirmPassword) {
    throw createHttpError('Vui lòng điền đầy đủ tất cả các trường', 400);
  }

  if (newPassword.length < 6) {
    throw createHttpError('Mật khẩu mới phải có ít nhất 6 ký tự', 400);
  }

  if (newPassword !== confirmPassword) {
    throw createHttpError('Mật khẩu xác nhận không khớp', 400);
  }

  if (newPassword === currentPassword) {
    throw createHttpError('Mật khẩu mới không được trùng với mật khẩu hiện tại', 400);
  }

  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  if (user.isSuspended) {
    throw createHttpError('Tài khoản của bạn đã bị tạm khóa bởi quản trị viên.', 403);
  }

  const isCurrentMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isCurrentMatch) {
    if (user.authProvider === 'google') {
      throw createHttpError(
        'Tài khoản đăng nhập bằng Google chưa có mật khẩu riêng. Vui lòng dùng tính năng "Quên mật khẩu" để đặt mật khẩu mới.',
        400
      );
    }
    throw createHttpError('Mật khẩu hiện tại không chính xác', 400);
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  user.password = hashedPassword;
  const { accessToken: newAccessToken, refreshToken: newRefreshToken } =
    await replaceAllSessionsWithCurrent(user, sessionMeta);

  return {
    message: 'Đổi mật khẩu thành công! Các phiên đăng nhập trên thiết bị khác đã được thu hồi.',
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
};

module.exports = {
  forgotPassword,
  verifyOtp,
  resetPassword,
  changePassword,
};
