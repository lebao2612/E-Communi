const request = require('supertest');
const app = require('../app');
const sentryConfig = require('../config/sentry');
const errorHandler = require('../middleware/errorHandler');

describe('Sentry Backend Observability (Phase 13)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('parseSampleRate clamps invalid values safely to fallback', () => {
    expect(sentryConfig.parseSampleRate(undefined, 0.1)).toBe(0.1);
    expect(sentryConfig.parseSampleRate('', 0.1)).toBe(0.1);
    expect(sentryConfig.parseSampleRate('0.25', 0.1)).toBe(0.25);
    expect(sentryConfig.parseSampleRate('0', 0.1)).toBe(0);
    expect(sentryConfig.parseSampleRate('1.5', 0.1)).toBe(0.1);
    expect(sentryConfig.parseSampleRate('-0.2', 0.1)).toBe(0.1);
    expect(sentryConfig.parseSampleRate('not-a-number', 0.1)).toBe(0.1);
  });

  test('initSentry stays disabled cleanly in test env when DSN is unset', () => {
    expect(sentryConfig.initSentry({ dsn: '' })).toBe(false);
    expect(sentryConfig.isSentryEnabled()).toBe(false);
  });

  test('scrubSentryEvent redacts tokens, cookies, passwords, and OTPs', () => {
    const rawEvent = {
      request: {
        headers: {
          authorization: 'Bearer super-secret-jwt',
          cookie: 'refreshToken=abc123',
          'x-request-id': 'req-123',
        },
        cookies: { refreshToken: 'abc123' },
        data: {
          username: 'lebao',
          password: 'MySecretPassword!',
          otp: '123456',
          nested: { refreshToken: 'xyz999', safeField: 'keep-me' },
        },
      },
      extra: {
        apiKey: 'sk-live-secret',
        statusCode: 500,
      },
    };

    const scrubbed = sentryConfig.scrubSentryEvent(rawEvent);
    expect(scrubbed.request.headers.authorization).toBe('[Filtered]');
    expect(scrubbed.request.headers.cookie).toBe('[Filtered]');
    expect(scrubbed.request.headers['x-request-id']).toBe('req-123');
    expect(scrubbed.request.cookies).toBe('[Filtered]');
    expect(scrubbed.request.data.password).toBe('[Filtered]');
    expect(scrubbed.request.data.otp).toBe('[Filtered]');
    expect(scrubbed.request.data.nested.refreshToken).toBe('[Filtered]');
    expect(scrubbed.request.data.nested.safeField).toBe('keep-me');
    expect(scrubbed.request.data.username).toBe('lebao');
    expect(scrubbed.extra.apiKey).toBe('[Filtered]');
    expect(scrubbed.extra.statusCode).toBe(500);
  });

  test('errorHandler captures 5xx errors and attaches sentryEventId while skipping 4xx errors', () => {
    const captureSpy = jest
      .spyOn(sentryConfig, 'captureBackendException')
      .mockReturnValue('evt-backend-500');

    const makeRes = () => {
      const res = {
        headersSent: false,
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      return res;
    };

    // 1. 400 validation error -> must NOT be sent to Sentry
    const res400 = makeRes();
    const err400 = Object.assign(new Error('Invalid input'), { statusCode: 400 });
    errorHandler(err400, { requestId: 'req-400', log: { error: jest.fn() } }, res400, jest.fn());
    expect(captureSpy).not.toHaveBeenCalled();
    expect(res400.status).toHaveBeenCalledWith(400);

    // 2. 500 crash -> MUST be captured with requestId & statusCode
    const res500 = makeRes();
    const req500 = { requestId: 'req-500', log: { error: jest.fn() } };
    const err500 = new Error('Database exploded');
    errorHandler(err500, req500, res500, jest.fn());
    expect(captureSpy).toHaveBeenCalledTimes(1);
    expect(captureSpy).toHaveBeenCalledWith(err500, req500, { statusCode: 500 });
    expect(res500.json).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: 'req-500',
        sentryEventId: 'evt-backend-500',
      })
    );

    // 3. When res.sentry already populated by Express error handler -> avoid duplicate capture
    captureSpy.mockClear();
    const resAlreadyCaptured = { ...makeRes(), sentry: 'evt-express-already' };
    errorHandler(err500, req500, resAlreadyCaptured, jest.fn());
    expect(captureSpy).not.toHaveBeenCalled();
    expect(resAlreadyCaptured.json).toHaveBeenCalledWith(
      expect.objectContaining({ sentryEventId: 'evt-express-already' })
    );
  });

  test('GET /health/ready exposes sentry enabled status without leaking secrets', async () => {
    const res = await request(app).get('/health/ready');
    expect([200, 503]).toContain(res.statusCode);
    expect(res.body.checks).toHaveProperty('sentry');
    expect(typeof res.body.checks.sentry.enabled).toBe('boolean');
  });

  test('authMiddleware-style req.userId is safely accepted by errorHandler 5xx capture', () => {
    const captureSpy = jest
      .spyOn(sentryConfig, 'captureBackendException')
      .mockReturnValue('evt-auth-uid');
    const res = {
      headersSent: false,
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    const req = {
      requestId: 'req-uid-1',
      userId: '507f1f77bcf86cd799439011',
      log: { error: jest.fn() },
    };
    const err = new Error('Unexpected crash');

    errorHandler(err, req, res, jest.fn());
    expect(captureSpy).toHaveBeenCalledWith(err, req, { statusCode: 500 });
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ sentryEventId: 'evt-auth-uid' })
    );
  });
});
