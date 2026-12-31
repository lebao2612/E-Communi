const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const generateAccessToken = (userId, sessionId = null) => {
  const payload = sessionId ? { userId, sessionId } : { userId };
  return jwt.sign(payload, process.env.ACCESS_TOKEN_SECRET, {
    expiresIn: '15m',
    jwtid: crypto.randomUUID(),
  });
};

const generateRefreshToken = (userId, sessionId = null) => {
  const payload = sessionId ? { userId, sessionId } : { userId };
  return jwt.sign(payload, process.env.REFRESH_TOKEN_SECRET, {
    expiresIn: '7d',
    jwtid: crypto.randomUUID(),
  });
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
};
