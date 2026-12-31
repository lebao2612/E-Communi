const crypto = require('crypto');
const { createHttpError } = require('../utils/errorHelpers');

const sha256Buffer = (value) =>
  crypto
    .createHash('sha256')
    .update(String(value || ''))
    .digest();

/**
 * Timing-safe secret authentication middleware for internal cron / maintenance endpoints.
 * Expects CRON_SECRET configured in environment and header `x-cron-secret` (or `Bearer <secret>`).
 */
const cronAuth = (req, res, next) => {
  const configuredSecret = String(process.env.CRON_SECRET || '').trim();
  if (!configuredSecret) {
    return next(createHttpError('CRON_SECRET chưa được cấu hình trên máy chủ', 503));
  }

  const headerSecret = req.headers['x-cron-secret'];
  const authHeader = req.headers.authorization;
  const bearerSecret =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
  const candidate = String(headerSecret || bearerSecret || '').trim();

  if (!candidate) {
    return next(createHttpError('Thiếu khóa xác thực cron (x-cron-secret)', 401));
  }

  const isMatch = crypto.timingSafeEqual(sha256Buffer(candidate), sha256Buffer(configuredSecret));
  if (!isMatch) {
    return next(createHttpError('Khóa xác thực cron không hợp lệ', 401));
  }

  return next();
};

module.exports = cronAuth;
