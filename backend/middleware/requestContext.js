const crypto = require('crypto');
const logger = require('../utils/logger');
const { attachRequestScope } = require('../config/sentry');

const requestContext = (req, res, next) => {
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' &&
    incomingId.trim().length > 0 &&
    incomingId.trim().length <= 128
      ? incomingId.trim()
      : crypto.randomUUID();

  const startTime = process.hrtime.bigint();

  req.requestId = requestId;
  req.log = logger.child({
    requestId,
    method: req.method,
    path: req.originalUrl || req.url,
  });

  res.setHeader('X-Request-Id', requestId);
  attachRequestScope(req);

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startTime) / 1e6;
    const logPayload = {
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    };

    if (res.statusCode >= 500) {
      req.log.error(logPayload, 'HTTP request failed');
    } else if (res.statusCode >= 400) {
      req.log.warn(logPayload, 'HTTP request client error');
    } else {
      req.log.info(logPayload, 'HTTP request completed');
    }
  });

  next();
};

module.exports = requestContext;
