const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const User = require('../../models/User');
const Otp = require('../../models/Otp');
const { generateAccessToken, generateRefreshToken } = require('../../utils/jwt');
const { createHttpError } = require('../../utils/errorHelpers');
const { sendOtpEmail } = require('../emailService');
const logger = require('../../utils/logger');
const { markSessionRevoked, markSessionsRevoked } = require('./sessionRevocationCache');
const { forceDisconnectSession } = require('../realtimeService');
const {
  SESSION_TTL_MS,
  hashRefreshToken,
  parseDeviceName,
  pruneSessions,
  issueUserSession,
} = require('./sessionHelpers');

const SAFE_USER_SELECT =
  '-password -refreshToken -sessions -twoFactorSecret -twoFactorTempSecret -twoFactorBackupCodes';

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

const login = async ({ identifier, username, password, sessionMeta = {} }) => {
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

  if (user.twoFactorEnabled && user.twoFactorSecret) {
    const twoFactorToken = jwt.sign(
      { userId: String(user._id), purpose: 'LOGIN_2FA' },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn: '5m' }
    );
    return {
      requireTwoFactor: true,
      twoFactorToken,
      message: 'Vui lòng nhập mã xác thực 2 lớp (6 chữ số) từ ứng dụng Authenticator',
    };
  }

  const { accessToken, refreshToken } = await issueUserSession(user, sessionMeta);

  return {
    accessToken,
    refreshToken,
  };
};

const refreshToken = async (inputRefreshToken, sessionMeta = {}) => {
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

  // Multi-device session path (sessionId embedded in JWT)
  if (payload.sessionId) {
    const incomingHash = hashRefreshToken(inputRefreshToken);
    const sessions = Array.isArray(user.sessions) ? user.sessions : [];
    const matchedSession = sessions.find((s) => s.sessionId === payload.sessionId);

    if (!matchedSession) {
      markSessionRevoked(payload.sessionId);
      forceDisconnectSession(payload.sessionId);
      throw createHttpError(
        'Phiên đăng nhập này đã bị thu hồi hoặc đăng xuất. Vui lòng đăng nhập lại.',
        403
      );
    }

    if (new Date(matchedSession.expiresAt).getTime() <= Date.now()) {
      user.sessions = sessions.filter((s) => s.sessionId !== payload.sessionId);
      await user.save();
      markSessionRevoked(payload.sessionId);
      throw createHttpError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 403);
    }

    if (matchedSession.tokenHash !== incomingHash) {
      // Token Reuse Detection scoped strictly to this compromised session (other devices stay intact)
      user.sessions = sessions.filter((s) => s.sessionId !== payload.sessionId);
      await user.save();
      markSessionRevoked(payload.sessionId);
      forceDisconnectSession(
        payload.sessionId,
        'Phát hiện phiên đăng nhập bất thường. Vui lòng đăng nhập lại.'
      );
      throw createHttpError(
        'Phát hiện token đã bị thu hồi hoặc phiên bị can thiệp. Vui lòng đăng nhập lại.',
        403
      );
    }

    const now = new Date();
    const newAccessToken = generateAccessToken(user._id, payload.sessionId);
    const newRefreshToken = generateRefreshToken(user._id, payload.sessionId);

    matchedSession.tokenHash = hashRefreshToken(newRefreshToken);
    matchedSession.lastActiveAt = now;
    matchedSession.expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    if (sessionMeta.userAgent) {
      matchedSession.userAgent = String(sessionMeta.userAgent).slice(0, 300);
      matchedSession.deviceName = sessionMeta.deviceName || parseDeviceName(sessionMeta.userAgent);
    }
    if (sessionMeta.ip) {
      matchedSession.ip = sessionMeta.ip;
    }

    const { kept } = pruneSessions(user.sessions);
    user.sessions = kept;
    await user.save();

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  }

  // Legacy single-token fallback (seamlessly migrates pre-Phase-16 cookies into sessions[])
  if (!user.refreshToken || user.refreshToken !== inputRefreshToken) {
    user.refreshToken = null;
    await user.save();
    throw createHttpError(
      'Phát hiện token đã bị thu hồi hoặc phiên bị can thiệp. Vui lòng đăng nhập lại.',
      403
    );
  }

  const migrated = await issueUserSession(user, sessionMeta);
  return {
    accessToken: migrated.accessToken,
    refreshToken: migrated.refreshToken,
  };
};

const logout = async (inputRefreshToken, currentSessionId = null) => {
  let targetUserId = null;
  let targetSessionId = currentSessionId || null;

  if (inputRefreshToken) {
    try {
      const payload = jwt.verify(inputRefreshToken, process.env.REFRESH_TOKEN_SECRET);
      if (payload?.userId) {
        targetUserId = payload.userId;
      }
      if (payload?.sessionId) {
        targetSessionId = payload.sessionId;
      }
    } catch {
      // Ignore expired/invalid token during logout
    }
  }

  if (targetUserId && targetSessionId) {
    await User.findByIdAndUpdate(targetUserId, {
      $pull: { sessions: { sessionId: targetSessionId } },
    });
    markSessionRevoked(targetSessionId);
    forceDisconnectSession(targetSessionId, 'Bạn đã đăng xuất khỏi phiên này.');
  } else if (targetUserId) {
    await User.findByIdAndUpdate(targetUserId, { refreshToken: null });
  }

  return {
    message: 'Đăng xuất thành công',
  };
};

const getActiveSessions = async ({ userId, currentSessionId = null }) => {
  const user = await User.findById(userId).select('sessions');
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  const rawSessions = Array.isArray(user.sessions) ? user.sessions : [];
  const { kept } = pruneSessions(rawSessions);
  if (kept.length !== rawSessions.length) {
    user.sessions = kept;
    await user.save();
  }

  const formatted = kept
    .map((session) => ({
      sessionId: session.sessionId,
      deviceName: session.deviceName || parseDeviceName(session.userAgent),
      ip: session.ip || '',
      createdAt: session.createdAt,
      lastActiveAt: session.lastActiveAt,
      expiresAt: session.expiresAt,
      isCurrent: Boolean(currentSessionId && session.sessionId === currentSessionId),
    }))
    .sort((a, b) => {
      if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
      return new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime();
    });

  return {
    sessions: formatted,
    currentSessionId: currentSessionId || null,
  };
};

const revokeSession = async ({ userId, targetSessionId, currentSessionId = null }) => {
  if (!targetSessionId || typeof targetSessionId !== 'string') {
    throw createHttpError('Thiếu mã phiên cần đăng xuất', 400);
  }

  const user = await User.findById(userId).select('sessions');
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  const sessions = Array.isArray(user.sessions) ? user.sessions : [];
  const exists = sessions.some((s) => s.sessionId === targetSessionId);
  if (!exists) {
    throw createHttpError('Không tìm thấy phiên đăng nhập cần thu hồi', 404);
  }

  user.sessions = sessions.filter((s) => s.sessionId !== targetSessionId);
  await user.save();

  markSessionRevoked(targetSessionId);
  forceDisconnectSession(targetSessionId, 'Phiên đăng nhập này đã bị đăng xuất từ thiết bị khác.');

  return {
    message: 'Đã đăng xuất thiết bị thành công',
    revokedSessionId: targetSessionId,
    isCurrentRevoked: Boolean(currentSessionId && targetSessionId === currentSessionId),
  };
};

const revokeOtherSessions = async ({ userId, currentSessionId = null }) => {
  const user = await User.findById(userId).select('sessions');
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  const sessions = Array.isArray(user.sessions) ? user.sessions : [];
  const removed = sessions.filter((s) => !currentSessionId || s.sessionId !== currentSessionId);
  const kept = currentSessionId ? sessions.filter((s) => s.sessionId === currentSessionId) : [];

  user.sessions = kept;
  user.refreshToken = null;
  await user.save();

  const removedIds = removed.map((s) => s.sessionId).filter(Boolean);
  markSessionsRevoked(removedIds);
  removedIds.forEach((sid) =>
    forceDisconnectSession(sid, 'Tất cả phiên khác đã bị đăng xuất từ xa.')
  );

  return {
    message:
      removedIds.length > 0
        ? `Đã đăng xuất ${removedIds.length} thiết bị khác thành công`
        : 'Không có thiết bị khác nào đang đăng nhập',
    revokedCount: removedIds.length,
  };
};

module.exports = {
  SAFE_USER_SELECT,
  register,
  login,
  refreshToken,
  logout,
  getActiveSessions,
  revokeSession,
  revokeOtherSessions,
};
