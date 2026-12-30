const logger = require('../utils/logger');
const sentry = require('../config/sentry');

const errorHandler = (err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    const statusCode = err.statusCode || err.httpStatus || 500;
    const message = err.message || 'Internal server error';
    const requestLogger = req.log || logger;
    let sentryEventId = res.sentry || null;

    if (statusCode >= 500) {
        requestLogger.error({ err, statusCode }, 'Unhandled API error');
        if (!sentryEventId) {
            sentryEventId = sentry.captureBackendException(err, req, { statusCode });
        }
    }

    const payload = {
        error: message,
        message,
    };

    if (req.requestId) {
        payload.requestId = req.requestId;
    }

    if (sentryEventId) {
        payload.sentryEventId = sentryEventId;
    }

    if (err.requireEmailVerification !== undefined) {
        payload.requireEmailVerification = err.requireEmailVerification;
    }
    if (err.email) {
        payload.email = err.email;
    }

    if (err.details && typeof err.details === 'object') {
        Object.assign(payload, err.details);
    }

    return res.status(statusCode).json(payload);
};

module.exports = errorHandler;