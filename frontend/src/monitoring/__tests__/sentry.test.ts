import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type * as Sentry from '@sentry/react';
import * as sentryModule from '../sentry';
import ErrorBoundary from '../../components/ErrorBoundary/ErrorBoundary';

const CrashComponent = (): React.ReactElement => {
  throw new Error('Boom render failure');
};

describe('Frontend Sentry Observability (Phase 13)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parseFrontendSampleRate falls back cleanly on invalid or out-of-range inputs', () => {
    expect(sentryModule.parseFrontendSampleRate(undefined, 0.1)).toBe(0.1);
    expect(sentryModule.parseFrontendSampleRate('0.25', 0.1)).toBe(0.25);
    expect(sentryModule.parseFrontendSampleRate('0', 0.1)).toBe(0);
    expect(sentryModule.parseFrontendSampleRate('2.0', 0.1)).toBe(0.1);
    expect(sentryModule.parseFrontendSampleRate('abc', 0.1)).toBe(0.1);
  });

  it('initFrontendSentry stays safely disabled when DSN is unset or in test mode', () => {
    expect(sentryModule.initFrontendSentry({ dsn: '' })).toBe(false);
    expect(sentryModule.isFrontendSentryEnabled()).toBe(false);
  });

  it('scrubFrontendEvent strips tokens, passwords, and Bearer headers before sending', () => {
    const event = {
      request: {
        headers: {
          authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.secret',
          'x-request-id': 'req-fe-1',
        },
        data: {
          username: 'lebao',
          password: 'secret-password',
          refreshToken: 'rt-secret',
        },
      },
      extra: {
        token: 'jwt-secret',
        status: 500,
      },
      breadcrumbs: [
        {
          message: 'Failed with Bearer abc.def.ghi token',
          data: { password: 'hidden', endpoint: '/api/posts' },
        },
      ],
    } as unknown as Sentry.ErrorEvent;

    const cleaned = sentryModule.scrubFrontendEvent(event);
    expect(cleaned.request?.headers?.authorization).toBe('[Filtered]');
    expect(cleaned.request?.headers?.['x-request-id']).toBe('req-fe-1');
    const cleanedData = cleaned.request?.data as Record<string, unknown>;
    expect(cleanedData.password).toBe('[Filtered]');
    expect(cleanedData.refreshToken).toBe('[Filtered]');
    expect(cleanedData.username).toBe('lebao');
    expect(cleaned.extra?.token).toBe('[Filtered]');
    expect(cleaned.extra?.status).toBe(500);
    expect(cleaned.breadcrumbs?.[0].message).toBe('Failed with Bearer [Filtered] token');
    expect((cleaned.breadcrumbs?.[0].data as Record<string, unknown>).password).toBe('[Filtered]');
  });

  it('ErrorBoundary forwards uncaught render crashes to Sentry and shows incident event ID', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const captureSpy = vi
      .spyOn(sentryModule, 'captureFrontendException')
      .mockReturnValue('evt-fe-crash-99');

    render(React.createElement(ErrorBoundary, null, React.createElement(CrashComponent)));

    expect(captureSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Rất tiếc, đã có sự cố hiển thị/i)).toBeInTheDocument();
    expect(screen.getByText(/Mã sự cố: evt-fe-crash-99/i)).toBeInTheDocument();
  });
});
