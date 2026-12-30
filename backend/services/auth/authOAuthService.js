const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const User = require('../../models/User');
const { generateAccessToken, generateRefreshToken } = require('../../utils/jwt');
const { createHttpError } = require('../../utils/errorHelpers');
const logger = require('../../utils/logger');
const { SAFE_USER_SELECT } = require('./authSessionService');

const verifyGoogleToken = async (idToken) => {
  if (!idToken || typeof idToken !== 'string') {
    throw createHttpError('Google ID Token là bắt buộc', 400);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  let googleData;
  try {
    const response = await fetch(
      'https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken.trim()),
      { signal: controller.signal }
    );

    if (!response.ok) {
      const errorDetails = await response.text();
      logger.error(
        { status: response.status, errorDetails },
        '[Google OAuth] tokeninfo verification failed'
      );
      throw createHttpError('Mã xác thực Google không hợp lệ hoặc đã hết hạn', 401);
    }

    googleData = await response.json();
  } catch (err) {
    if (err.name === 'AbortError') {
      throw createHttpError('Kết nối xác thực Google bị quá thời gian. Vui lòng thử lại.', 504);
    }
    throw err.statusCode
      ? err
      : createHttpError('Không thể xác thực tài khoản Google lúc này', 500);
  } finally {
    clearTimeout(timeoutId);
  }

  const isEmailVerified =
    googleData.email_verified === 'true' || googleData.email_verified === true;
  if (!googleData.email || !isEmailVerified) {
    throw createHttpError('Email Google chưa được xác thực', 400);
  }

  const configuredClientId = process.env.GOOGLE_CLIENT_ID?.trim().replace(/^["']|["']$/g, '');
  if (configuredClientId && googleData.aud !== configuredClientId) {
    logger.error(
      { tokenAud: googleData.aud, configuredClientId },
      '[Google OAuth] Client ID mismatch'
    );
    throw createHttpError('Token Google không khớp với ứng dụng', 401);
  }

  return {
    email: googleData.email.trim().toLowerCase(),
    fullname: googleData.name || googleData.given_name || 'Người dùng Google',
    avatar: googleData.picture || undefined,
    googleId: googleData.sub,
  };
};

const googleLogin = async (idToken) => {
  const googleProfile = await verifyGoogleToken(idToken);
  const { email, fullname, avatar, googleId } = googleProfile;

  const user = await User.findOne({ email });

  if (user) {
    if (user.isSuspended) {
      throw createHttpError('Tài khoản của bạn đã bị tạm khóa bởi quản trị viên.', 403);
    }
    if (!user.googleId) {
      user.googleId = googleId;
    }
    if (!user.avatar && avatar) {
      user.avatar = avatar;
    }
    if (!user.isEmailVerified) {
      user.isEmailVerified = true;
    }

    const accessToken = generateAccessToken(user._id);
    const refreshToken = generateRefreshToken(user._id);
    user.refreshToken = refreshToken;
    await user.save();

    const safeUser = await User.findById(user._id).select(SAFE_USER_SELECT);

    return {
      isNewUser: false,
      message: 'Đăng nhập Google thành công',
      accessToken,
      refreshToken,
      user: safeUser,
    };
  }

  const baseUsername =
    email
      .split('@')[0]
      .replace(/[^a-zA-Z0-9_]/g, '')
      .toLowerCase()
      .slice(0, 15) || 'user';
  let suggestedUsername = baseUsername;
  const existingUsername = await User.findOne({ username: suggestedUsername });
  if (existingUsername) {
    suggestedUsername = `${baseUsername}_${Math.floor(100 + Math.random() * 900)}`;
  }

  const googleSetupToken = jwt.sign(
    {
      email,
      fullname,
      avatar,
      googleId,
      purpose: 'GOOGLE_SETUP',
    },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: '15m' }
  );

  return {
    isNewUser: true,
    message: 'Vui lòng hoàn tất thông tin tài khoản để tham gia BChat',
    googleSetupToken,
    defaultInfo: {
      email,
      fullname,
      avatar,
      suggestedUsername,
    },
  };
};

const googleCompleteRegistration = async ({ googleSetupToken, username, fullname, bio }) => {
  if (!googleSetupToken) {
    throw createHttpError('Thiếu token xác thực Google', 400);
  }

  let payload;
  try {
    payload = jwt.verify(googleSetupToken, process.env.ACCESS_TOKEN_SECRET);
  } catch {
    throw createHttpError(
      'Phiên đăng ký Google đã hết hạn. Vui lòng bấm đăng nhập Google lại',
      403
    );
  }

  if (payload.purpose !== 'GOOGLE_SETUP' || !payload.email || !payload.googleId) {
    throw createHttpError('Token đăng ký Google không hợp lệ', 403);
  }

  if (!username || typeof username !== 'string') {
    throw createHttpError('Tên đăng nhập (username) là bắt buộc', 400);
  }

  const cleanUsername = username.trim().toLowerCase();
  const usernameRegex = /^[a-zA-Z0-9_]{3,30}$/;
  if (!usernameRegex.test(cleanUsername)) {
    throw createHttpError(
      'Tên đăng nhập phải từ 3 đến 30 ký tự, chỉ chứa chữ cái, số và dấu gạch dưới',
      400
    );
  }

  const existingUsername = await User.findOne({ username: cleanUsername });
  if (existingUsername) {
    throw createHttpError('Tên đăng nhập này đã có người sử dụng. Vui lòng chọn tên khác', 400);
  }

  const existingEmail = await User.findOne({ email: payload.email });
  if (existingEmail) {
    throw createHttpError(
      'Email này đã được kích hoạt tài khoản. Vui lòng đăng nhập lại.',
      400
    );
  }

  const randomPassword = crypto.randomBytes(32).toString('hex');
  const hashedPassword = await bcrypt.hash(randomPassword, 10);

  const newUser = new User({
    username: cleanUsername,
    fullname: (fullname || payload.fullname || cleanUsername).trim(),
    email: payload.email,
    password: hashedPassword,
    avatar: payload.avatar || undefined,
    bio: (bio || '').trim(),
    googleId: payload.googleId,
    authProvider: 'google',
    isEmailVerified: true,
  });

  try {
    await newUser.save();
  } catch (err) {
    if (err.code === 11000) {
      throw createHttpError('Thông tin đăng ký (username hoặc email) đã tồn tại', 400);
    }
    throw err;
  }

  const accessToken = generateAccessToken(newUser._id);
  const refreshToken = generateRefreshToken(newUser._id);

  newUser.refreshToken = refreshToken;
  await newUser.save();

  const safeUser = await User.findById(newUser._id).select(SAFE_USER_SELECT);

  return {
    message: 'Hoàn tất đăng ký tài khoản thành công',
    accessToken,
    refreshToken,
    user: safeUser,
  };
};

module.exports = {
  googleLogin,
  googleCompleteRegistration,
};
