const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const User = require('../../models/User');
const Otp = require('../../models/Otp');
const { generateAccessToken, generateRefreshToken } = require('../../utils/jwt');
const { createHttpError } = require('../../utils/errorHelpers');
const { sendOtpEmail } = require('../emailService');
const logger = require('../../utils/logger');

const SAFE_USER_SELECT = '-password -refreshToken';

const register = async ({ username, fullname, email, password, confirmPassword, avatar }) => {
  if (password !== confirmPassword) {
    throw createHttpError('Passwords do not match', 400);
  }

  if (!email || typeof email !== 'string' || !email.trim()) {
    throw createHttpError('Email là bắt buộc', 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(cleanEmail)) {
    throw createHttpError('Định dạng email không hợp lệ', 400);
  }

  const existingUser = await User.findOne({ username });
  if (existingUser) {
    throw createHttpError('Tên đăng nhập đã tồn tại', 400);
  }

  const existingEmail = await User.findOne({ email: cleanEmail });
  if (existingEmail) {
    throw createHttpError('Email đã được sử dụng bởi tài khoản khác', 400);
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const newUser = new User({
    username,
    fullname,
    email: cleanEmail,
    password: hashedPassword,
    avatar: avatar || undefined,
    isEmailVerified: false,
  });

  try {
    await newUser.save();
  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern || {})[0];
      if (field === 'email') {
        throw createHttpError('Email đã được sử dụng bởi tài khoản khác', 400);
      }
      if (field === 'username') {
        throw createHttpError('Tên đăng nhập đã tồn tại', 400);
      }
      throw createHttpError('Thông tin đăng ký bị trùng lặp', 400);
    }
    throw err;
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
    await sendOtpEmail(cleanEmail, otpCode, fullname, 'VERIFY_EMAIL');
  } catch (mailError) {
    logger.error({ err: mailError.message }, '[Register] Failed to send verification OTP email');
  }

  const safeUser = await User.findById(newUser._id).select(SAFE_USER_SELECT);

  return {
    message: 'Đăng ký tài khoản thành công! Vui lòng kiểm tra email để nhận mã OTP kích hoạt.',
    requireEmailVerification: true,
    email: cleanEmail,
    user: safeUser,
  };
};

const login = async ({ identifier, username, password }) => {
  const loginId = (identifier || username || '').trim();
  if (!loginId) {
    throw createHttpError('Vui lòng cung cấp tên đăng nhập hoặc email', 400);
  }

  const user = await User.findOne({
    $or: [{ username: loginId }, { email: loginId.toLowerCase() }],
  });

  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  if (user.isSuspended) {
    throw createHttpError('Tài khoản của bạn đã bị tạm khóa bởi quản trị viên.', 403);
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw createHttpError('Mật khẩu không chính xác', 401);
  }

  if (user.authProvider !== 'google' && user.isEmailVerified === false) {
    throw createHttpError(
      'Tài khoản của bạn chưa được kích hoạt qua email. Vui lòng xác thực mã OTP để tiếp tục.',
      403,
      {
        requireEmailVerification: true,
        email: user.email,
      }
    );
  }

  const accessToken = generateAccessToken(user._id);
  const refreshToken = generateRefreshToken(user._id);

  user.refreshToken = refreshToken;
  await user.save();

  return {
    accessToken,
    refreshToken,
  };
};

const refreshToken = async (inputRefreshToken) => {
  let payload;
  try {
    payload = jwt.verify(inputRefreshToken, process.env.REFRESH_TOKEN_SECRET);
  } catch {
    throw createHttpError(
      'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
      403
    );
  }

  const user = await User.findById(payload.userId);
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  if (user.isSuspended) {
    throw createHttpError('Tài khoản của bạn đã bị tạm khóa bởi quản trị viên.', 403);
  }

  if (user.refreshToken !== inputRefreshToken) {
    user.refreshToken = null;
    await user.save();
    throw createHttpError(
      'Phát hiện token đã bị thu hồi hoặc phiên bị can thiệp. Vui lòng đăng nhập lại.',
      403
    );
  }

  const newAccessToken = generateAccessToken(user._id);
  const newRefreshToken = generateRefreshToken(user._id);

  user.refreshToken = newRefreshToken;
  await user.save();

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
};

const logout = async (inputRefreshToken) => {
  if (inputRefreshToken) {
    try {
      const payload = jwt.verify(inputRefreshToken, process.env.REFRESH_TOKEN_SECRET);
      if (payload?.userId) {
        await User.findByIdAndUpdate(payload.userId, { refreshToken: null });
      }
    } catch {
      // Ignore expired/invalid token during logout
    }
  }
  return {
    message: 'Đăng xuất thành công',
  };
};

module.exports = {
  SAFE_USER_SELECT,
  register,
  login,
  refreshToken,
  logout,
};
