const pino = require('pino');

const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);

const logger = pino({
  level: process.env.LOG_LEVEL || (isTestEnv ? 'silent' : 'info'),
  base: {
    service: 'ecommunity-backend',
  },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      'refreshToken',
      'accessToken',
    ],
    censor: '[REDACTED]',
  },
});

module.exports = logger;
