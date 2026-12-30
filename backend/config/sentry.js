const Sentry = require('@sentry/node');
const logger = require('../utils/logger');

const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|set-cookie|password|currentpassword|newpassword|confirmpassword|refreshtoken|accesstoken|token|otp|secret|apikey|api_key)$/i;

let sentryInitialized = false;

const parseSampleRate = (rawValue, fallback = 0.1) => {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
    return fallback;
  }
  return parsed;
};

const scrubValue = (input, depth = 0) => {
  if (depth > 5 || input === null || input === undefined) {
    return input;
  }
  if (Array.isArray(input)) {
    return input.map((item) => scrubValue(item, depth + 1));
  }
  if (typeof input === 'object') {
    const output = {};
    for (const [key, value] of Object.entries(input)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] = '[Filtered]';
      } else {
        output[key] = scrubValue(value, depth + 1);
      }
    }
    return output;
  }
  return input;
};

const scrubSentryEvent = (event) => {
  if (!event || typeof event !== 'object') {
    return event;
  }

  if (event.request && typeof event.request === 'object') {
    if (event.request.headers) {
      event.request.headers = scrubValue(event.request.headers);
    }
    if (event.request.cookies) {
      event.request.cookies = '[Filtered]';
    }
    if (event.request.data && typeof event.request.data === 'object') {
      event.request.data = scrubValue(event.request.data);
    }
  }

  if (event.extra && typeof event.extra === 'object') {
    event.extra = scrubValue(event.extra);
  }

  return event;
};

const initSentry = (options = {}) => {
  if (sentryInitialized) {
    return true;
  }

  const dsn = (options.dsn ?? process.env.SENTRY_DSN ?? '').trim();
  const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);

  if (!dsn || (isTestEnv && !options.forceEnable)) {
    return false;
  }

  const environment =
    (options.environment ?? process.env.SENTRY_ENVIRONMENT ?? '').trim() ||
    (process.env.RENDER === 'true' ? 'production' : process.env.NODE_ENV || 'development');

  const release =
    (options.release ?? process.env.SENTRY_RELEASE ?? '').trim() ||
    (process.env.npm_package_version
      ? `e-community-backend@${process.env.npm_package_version}`
      : undefined);

  const tracesSampleRate = parseSampleRate(
    options.tracesSampleRate ?? process.env.SENTRY_TRACES_SAMPLE_RATE,
    0.1
  );

  Sentry.init({
    dsn,
    environment,
    release,
    tracesSampleRate,
    sendDefaultPii: false,
    beforeSend: scrubSentryEvent,
  });

  sentryInitialized = true;
  logger.info(
    { environment, tracesSampleRate, release: release || null },
    'Sentry backend error monitoring initialized'
  );

  return true;
};

const isSentryEnabled = () => sentryInitialized;

const attachRequestScope = (req) => {
  if (!sentryInitialized || !req) return;
  try {
    const scope = Sentry.getIsolationScope();
    if (req.requestId) {
      scope.setTag('request_id', req.requestId);
    }
    scope.setTag('http_method', req.method || 'UNKNOWN');
  } catch {
    // Non-fatal: never block HTTP requests if scope attachment fails
  }
};

const captureBackendException = (err, req = null, extraContext = {}) => {
  if (!sentryInitialized || !err) {
    return null;
  }

  let eventId = null;
  Sentry.withScope((scope) => {
    if (req?.requestId) {
      scope.setTag('request_id', req.requestId);
    }
    if (req?.method) {
      scope.setTag('http_method', req.method);
    }
    if (req?.originalUrl || req?.url) {
      scope.setContext('http_request', {
        method: req.method,
        path: req.originalUrl || req.url,
        requestId: req.requestId || null,
      });
    }
    const resolvedUserId = req?.user?.id || req?.user?._id || req?.user?.userId || req?.userId;
    if (resolvedUserId) {
      scope.setUser({
        id: String(resolvedUserId),
        username: req?.user?.username || undefined,
        role: req?.user?.role || undefined,
      });
    }
    if (extraContext && Object.keys(extraContext).length > 0) {
      scope.setExtras(scrubValue(extraContext));
    }

    eventId = Sentry.captureException(err);
  });

  return eventId;
};

const setupSentryExpressErrorHandler = (app) => {
  if (!sentryInitialized || !app) return;
  Sentry.setupExpressErrorHandler(app, {
    shouldHandleError: (error) => {
      const status = Number(error?.statusCode || error?.httpStatus || error?.status || 500);
      return status >= 500;
    },
  });
};

const flushSentry = async (timeoutMs = 2000) => {
  if (!sentryInitialized) return true;
  try {
    return await Sentry.flush(timeoutMs);
  } catch {
    return false;
  }
};

module.exports = {
  initSentry,
  isSentryEnabled,
  attachRequestScope,
  captureBackendException,
  setupSentryExpressErrorHandler,
  flushSentry,
  scrubSentryEvent,
  parseSampleRate,
};
