const jwt = require('jsonwebtoken');
const { createHttpError } = require('../utils/errorHelpers');
const { isUserSuspended } = require('../services/suspensionGuard');

module.exports = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return next(createHttpError('No authorization header', 401));
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return next(createHttpError('No token provided', 401));
  }

  jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, async (err, payload) => {
    if (err) {
      return next(createHttpError('Invalid token', 403));
    }

    const suspended = await isUserSuspended(payload.userId);
    if (suspended) {
      const suspendedError = createHttpError(
        'Tài khoản của bạn đã bị khóa bởi quản trị viên.',
        403
      );
      suspendedError.details = { code: 'ACCOUNT_SUSPENDED' };
      return next(suspendedError);
    }

    req.userId = payload.userId;
    return next();
  });
};
