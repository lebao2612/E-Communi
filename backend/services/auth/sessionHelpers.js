const crypto = require('crypto');
const { generateAccessToken, generateRefreshToken } = require('../../utils/jwt');
const { markSessionsRevoked } = require('./sessionRevocationCache');
const { forceDisconnectSession } = require('../realtimeService');

const MAX_SESSIONS_PER_USER = 10;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const hashRefreshToken = (token) =>
  crypto
    .createHash('sha256')
    .update(String(token || ''))
    .digest('hex');

const parseDeviceName = (userAgent = '') => {
  const ua = String(userAgent || '').trim();
  if (!ua) return 'Thiết bị không xác định';

  let browser = 'Trình duyệt';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\/|CriOS/i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\/|FxiOS/i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (/PostmanRuntime|Insomnia|curl/i.test(ua)) browser = 'API Client';

  let os = 'Thiết bị khác';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} trên ${os}`;
};

const normalizeIp = (rawIp = '') => {
  const first = String(rawIp || '')
    .split(',')[0]
    .trim();
  if (!first) return '';
  return first.replace(/^::ffff:/, '').slice(0, 64);
};

const extractSessionMeta = (req) => {
  const userAgent = String(req?.headers?.['user-agent'] || '').slice(0, 300);
  const rawIp = req?.headers?.['x-forwarded-for'] || req?.ip || req?.socket?.remoteAddress || '';
  return {
    userAgent,
    deviceName: parseDeviceName(userAgent),
    ip: normalizeIp(rawIp),
  };
};

const pruneSessions = (sessions = [], maxKeep = MAX_SESSIONS_PER_USER) => {
  const now = Date.now();
  const active = (Array.isArray(sessions) ? sessions : []).filter(
    (s) => s && s.sessionId && s.tokenHash && new Date(s.expiresAt).getTime() > now
  );

  active.sort(
    (a, b) =>
      new Date(b.lastActiveAt || b.createdAt).getTime() -
      new Date(a.lastActiveAt || a.createdAt).getTime()
  );

  const kept = active.slice(0, Math.max(0, maxKeep));
  const evicted = active.slice(Math.max(0, maxKeep));
  return { kept, evicted };
};

const notifyEvictedSessions = (evicted = [], reason) => {
  if (!Array.isArray(evicted) || evicted.length === 0) return;
  const ids = evicted.map((s) => s.sessionId).filter(Boolean);
  markSessionsRevoked(ids);
  ids.forEach((sid) => forceDisconnectSession(sid, reason));
};

const issueUserSession = async (user, sessionMeta = {}) => {
  const now = new Date();
  const sessionId = crypto.randomUUID();
  const accessToken = generateAccessToken(user._id, sessionId);
  const refreshToken = generateRefreshToken(user._id, sessionId);

  const { kept, evicted } = pruneSessions(user.sessions, MAX_SESSIONS_PER_USER - 1);
  notifyEvictedSessions(
    evicted,
    'Phiên đăng nhập cũ nhất đã bị đăng xuất do đạt giới hạn thiết bị.'
  );

  const nextSession = {
    sessionId,
    tokenHash: hashRefreshToken(refreshToken),
    deviceName: sessionMeta.deviceName || parseDeviceName(sessionMeta.userAgent),
    userAgent: String(sessionMeta.userAgent || '').slice(0, 300),
    ip: normalizeIp(sessionMeta.ip),
    createdAt: now,
    lastActiveAt: now,
    expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
  };

  user.sessions = [nextSession, ...kept];
  user.refreshToken = null;
  await user.save();

  return {
    accessToken,
    refreshToken,
    sessionId,
  };
};

const replaceAllSessionsWithCurrent = async (user, sessionMeta = {}) => {
  const oldSessions = Array.isArray(user.sessions) ? [...user.sessions] : [];
  notifyEvictedSessions(oldSessions, 'Mật khẩu đã được thay đổi. Vui lòng đăng nhập lại.');

  const now = new Date();
  const sessionId = crypto.randomUUID();
  const accessToken = generateAccessToken(user._id, sessionId);
  const refreshToken = generateRefreshToken(user._id, sessionId);

  user.sessions = [
    {
      sessionId,
      tokenHash: hashRefreshToken(refreshToken),
      deviceName: sessionMeta.deviceName || parseDeviceName(sessionMeta.userAgent),
      userAgent: String(sessionMeta.userAgent || '').slice(0, 300),
      ip: normalizeIp(sessionMeta.ip),
      createdAt: now,
      lastActiveAt: now,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    },
  ];
  user.refreshToken = null;
  await user.save();

  return {
    accessToken,
    refreshToken,
    sessionId,
  };
};

const revokeAllUserSessions = async (user, reason = 'Phiên đăng nhập đã được thu hồi.') => {
  const oldSessions = Array.isArray(user.sessions) ? [...user.sessions] : [];
  notifyEvictedSessions(oldSessions, reason);
  user.sessions = [];
  user.refreshToken = null;
  await user.save();
};

module.exports = {
  MAX_SESSIONS_PER_USER,
  SESSION_TTL_MS,
  hashRefreshToken,
  parseDeviceName,
  extractSessionMeta,
  pruneSessions,
  notifyEvictedSessions,
  issueUserSession,
  replaceAllSessionsWithCurrent,
  revokeAllUserSessions,
};
