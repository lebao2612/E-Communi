const jwt = require('jsonwebtoken');

/**
 * Best-effort JWT extractor for semi-public endpoints (e.g., profile posts, post detail).
 * Sets req.userId when a valid Bearer token is present; never blocks unauthenticated callers.
 */
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers?.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  const token = authHeader.slice(7).trim();
  if (!token) return next();

  try {
    const payload = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
    if (payload?.userId) {
      req.userId = payload.userId;
      req.sessionId = payload.sessionId || null;
    }
  } catch {
    // Ignore expired/invalid optional token
  }
  return next();
};

module.exports = optionalAuth;
