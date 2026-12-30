const bcrypt = require('bcryptjs');

const User = require('../../models/User');
const Otp = require('../../models/Otp');
const { generateAccessToken, generateRefreshToken } = require('../../utils/jwt');
const { createHttpError } = require('../../utils/errorHelpers');
const { sendOtpEmail } = require('../emailService');
const logger = require('../../utils/logger');
const { SAFE_USER_SELECT } = require('./authSessionService');

const verifyEmailOtp = async ({ email, otp }) => {
  if (!email || !otp) {
    throw createHttpError('Vui lòng cung cấp đầy đủ email và mã OTP', 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanOtp = otp.toString().trim();

  if (!/^\d{6}$/.test(cleanOtp)) {
    throw createHttpError('Mã OTP phải bao gồm 6 chữ số', 400);
  }

  const user = await User.findOne({ email: cleanEmail });
  if (!user) {
    throw createHttpError('Không tìm thấy tài khoản với email này', 404);
  }

  if (user.isEmailVerified) {
    throw createHttpError(
      'Tài khoản này đã được kích hoạt trước đó. Vui lòng đăng nhập.',
      400
    );
  }

  const latestOtp = await Otp.findOne({
    email: cleanEmail,
    type: 'VERIFY_EMAIL',
  }).sort({ createdAt: -1 });

  if (!latestOtp) {
    throw createHttpError(
      'Mã xác nhận đã hết hạn hoặc không tồn tại. Vui lòng bấm gửi lại mã mới.',
      400
    );
  }

  const isMatch = await bcrypt.compare(cleanOtp, latestOtp.otp);
  if (!isMatch) {
    throw createHttpError('Mã OTP không chính xác. Vui lòng kiểm tra lại.', 400);
  }

  user.isEmailVerified = true;

  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);
  user.refreshToken = refreshToken;
  await user.save();

  await Otp.deleteMany({ email: cleanEmail, type: 'VERIFY_EMAIL' });

  const safeUser = await User.findById(user._id).select(SAFE_USER_SELECT);

  return {
    message: 'Kích hoạt tài khoản thành công! Chào mừng bạn đến với BChat.',
    accessToken,
    refreshToken,
    user: safeUser,
  };
};

const resendVerificationOtp = async ({ email }) => {
  if (!email || typeof email !== 'string' || !email.trim()) {
    throw createHttpError('Vui lòng cung cấp địa chỉ email', 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: cleanEmail });

  if (!user) {
    throw createHttpError('Không tìm thấy tài khoản với email này', 404);
  }

  if (user.isEmailVerified) {
    throw createHttpError(
      'Tài khoản này đã được kích hoạt trước đó. Vui lòng đăng nhập.',
      400
    );
  }

  const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
  const hashedOtp = await bcrypt.hash(otpCode, 10);

  await Otp.deleteMany({ email: cleanEmail, type: 'VERIFY_EMAIL' });
  await Otp.create({
    email: cleanEmail,
    otp: hashedOtp,
    type: 'VERIFY_EMAIL',
  });

  try {
    await sendOtpEmail(cleanEmail, otpCode, user.fullname || user.username, 'VERIFY_EMAIL');
  } catch (mailError) {
    logger.error({ err: mailError.message }, '[Resend Verification] Failed to send email');
    throw createHttpError('Không thể gửi email lúc này. Vui lòng thử lại sau ít phút.', 500);
  }

  return {
    message: 'Mã xác nhận OTP mới đã được gửi tới email của bạn.',
    email: cleanEmail,
  };
};

module.exports = {
  verifyEmailOtp,
  resendVerificationOtp,
};
