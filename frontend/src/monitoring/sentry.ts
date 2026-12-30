import * as Sentry from '@sentry/react';

const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|set-cookie|password|currentpassword|newpassword|confirmpassword|refreshtoken|accesstoken|token|otp|secret|apikey|api_key)$/i;

const IGNORED_BROWSER_ERRORS: Array<string | RegExp> = [
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications.',
  'Non-Error promise rejection captured',
  /^AbortError/i,
  /^ChunkLoadError/i,
];

let frontendSentryEnabled = false;

export interface InitFrontendSentryOptions {
  dsn?: string;
  environment?: string;
  release?: string;
  tracesSampleRate?: string | number;
  forceEnable?: boolean;
}

export interface SafeSentryUser {
  _id?: string;
  username?: string;
  role?: string;
}

export const parseFrontendSampleRate = (
  rawValue: string | number | undefined,
  fallback = 0.1
): number => {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
    return fallback;
  }
  return parsed;
};

const scrubUnknown = (input: unknown, depth = 0): unknown => {
  if (depth > 5 || input === null || input === undefined) {
    return input;
  }
  if (typeof input === 'string') {
    return input.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [Filtered]');
  }
  if (Array.isArray(input)) {
    return input.map((item) => scrubUnknown(item, depth + 1));
  }
  if (typeof input === 'object') {
    const record = input as Record<string, unknown>;
    const sanitized: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record)) {
      sanitized[key] = SENSITIVE_KEY_PATTERN.test(key)
        ? '[Filtered]'
        : scrubUnknown(value, depth + 1);
    }
    return sanitized;
  }
  return input;
};

export const scrubFrontendEvent = <T extends Sentry.ErrorEvent>(event: T): T => {
  if (!event || typeof event !== 'object') {
    return event;
  }

  if (event.request) {
    if (event.request.headers) {
      event.request.headers = scrubUnknown(event.request.headers) as Record<string, string>;
    }
    if (event.request.data && typeof event.request.data === 'object') {
      event.request.data = scrubUnknown(event.request.data);
    }
  }

  if (event.extra) {
    event.extra = scrubUnknown(event.extra) as Record<string, unknown>;
  }

  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      message:
        typeof crumb.message === 'string' ? (scrubUnknown(crumb.message) as string) : crumb.message,
      data: crumb.data ? (scrubUnknown(crumb.data) as Record<string, unknown>) : crumb.data,
    }));
  }

  return event;
};

const buildTraceTargets = (): Array<string | RegExp> => {
  const targets: Array<string | RegExp> = [/^http:\/\/localhost:\d+/];
  const apiUrl = process.env.REACT_APP_API_URL || '';
  if (apiUrl) {
    try {
      const parsed = new URL(apiUrl);
      targets.push(parsed.origin);
    } catch {
      // Ignore invalid URL strings
    }
  }
  return targets;
};

export const initFrontendSentry = (options: InitFrontendSentryOptions = {}): boolean => {
  if (frontendSentryEnabled) {
    return true;
  }

  const dsn = (options.dsn ?? process.env.REACT_APP_SENTRY_DSN ?? '').trim();
  const isTestMode = process.env.NODE_ENV === 'test';

  if (!dsn || (isTestMode && !options.forceEnable)) {
    return false;
  }

  const environment =
    (options.environment ?? process.env.REACT_APP_SENTRY_ENVIRONMENT ?? '').trim() ||
    process.env.NODE_ENV ||
    'production';

  const release =
    (options.release ?? process.env.REACT_APP_SENTRY_RELEASE ?? '').trim() || undefined;
  const tracesSampleRate = parseFrontendSampleRate(
    options.tracesSampleRate ?? process.env.REACT_APP_SENTRY_TRACES_SAMPLE_RATE,
    0.1
  );

  Sentry.init({
    dsn,
    environment,
    release,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate,
    tracePropagationTargets: buildTraceTargets(),
    ignoreErrors: IGNORED_BROWSER_ERRORS,
    beforeSend: scrubFrontendEvent,
  });

  frontendSentryEnabled = true;
  return true;
};

export const isFrontendSentryEnabled = (): boolean => frontendSentryEnabled;

export const captureFrontendException = (
  error: unknown,
  context?: Record<string, unknown>
): string | null => {
  if (!frontendSentryEnabled || !error) {
    return null;
  }

  let eventId: string | null = null;
  Sentry.withScope((scope) => {
    if (context) {
      const sanitized = scrubUnknown(context) as Record<string, unknown>;
      if (typeof sanitized.requestId === 'string' && sanitized.requestId) {
        scope.setTag('request_id', sanitized.requestId);
      }
      if (typeof sanitized.source === 'string' && sanitized.source) {
        scope.setTag('error_source', sanitized.source);
      }
      scope.setExtras(sanitized);
    }
    eventId = Sentry.captureException(error);
  });

  return eventId;
};

export const setSentryUser = (user: SafeSentryUser | null): void => {
  if (!frontendSentryEnabled) {
    return;
  }

  if (!user || !user._id) {
    Sentry.setUser(null);
    return;
  }

  Sentry.setUser({
    id: String(user._id),
    username: user.username || undefined,
    role: user.role || undefined,
  });
};
