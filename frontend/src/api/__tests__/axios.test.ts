import { describe, it, expect, beforeEach, vi } from 'vitest';
import axios from 'axios';
import api, { setAccessToken, getAccessToken } from '../axios';

describe('axios auth client', () => {
  beforeEach(() => {
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it('stores and retrieves access token in memory', () => {
    expect(getAccessToken()).toBeNull();
    setAccessToken('jwt-abc-123');
    expect(getAccessToken()).toBe('jwt-abc-123');
  });

  it('attaches Bearer Authorization header on outgoing requests when token is set', async () => {
    setAccessToken('jwt-secret-token');
    const adapterSpy = vi.fn(async (config) => ({
      data: { ok: true },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }));

    const res = await api.get('/api/users/me', { adapter: adapterSpy });
    expect(res.status).toBe(200);
    expect(adapterSpy).toHaveBeenCalledTimes(1);
    const sentConfig = adapterSpy.mock.calls[0][0];
    expect(sentConfig.headers.Authorization).toBe('Bearer jwt-secret-token');
  });

  it('does NOT trigger refresh-token retry on 401 from public auth routes like /api/users/login', async () => {
    const refreshPostSpy = vi.spyOn(axios, 'post');
    const failingAdapter = vi.fn(async (config) => {
      throw Object.assign(new Error('Unauthorized'), {
        config,
        response: { status: 401, data: { error: 'Sai mật khẩu' } },
      });
    });

    await expect(
      api.post(
        '/api/users/login',
        { email: 'a@b.com', password: 'wrong' },
        { adapter: failingAdapter }
      )
    ).rejects.toThrow('Unauthorized');

    expect(refreshPostSpy).not.toHaveBeenCalled();
  });
});
