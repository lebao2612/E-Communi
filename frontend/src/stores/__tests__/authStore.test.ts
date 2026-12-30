import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../api/axios', () => {
  let token: string | null = null;
  return {
    default: {
      get: vi.fn(),
      post: vi.fn(),
    },
    setAccessToken: vi.fn((next: string | null) => {
      token = next;
    }),
    getAccessToken: vi.fn(() => token),
  };
});

import api, { setAccessToken } from '../../api/axios';
import { useAuthStore } from '../authStore';

describe('authStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useAuthStore.setState({
      isLoggedIn: false,
      loading: true,
      user: null,
      initialized: false,
      initializing: false,
    });
  });

  it('initializes auth via refresh-token cookie and loads current user', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: { accessToken: 'fresh-token' } });
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { _id: 'u1', username: 'alice_dev', fullname: 'Alice Dev' },
    });

    await useAuthStore.getState().initializeAuth();

    expect(setAccessToken).toHaveBeenCalledWith('fresh-token');
    expect(useAuthStore.getState().isLoggedIn).toBe(true);
    expect(useAuthStore.getState().user?.username).toBe('alice_dev');
    expect(useAuthStore.getState().initialized).toBe(true);
    expect(useAuthStore.getState().loading).toBe(false);
  });

  it('resets auth state cleanly when refresh-token fails', async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new Error('401 Unauthorized'));

    await useAuthStore.getState().initializeAuth();

    expect(setAccessToken).toHaveBeenCalledWith(null);
    expect(useAuthStore.getState().isLoggedIn).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().initialized).toBe(true);
  });

  it('clears token and user on logout even if API fails', async () => {
    useAuthStore.setState({
      isLoggedIn: true,
      user: { _id: 'u1', username: 'alice_dev', fullname: 'Alice' } as never,
    });
    vi.mocked(api.post).mockRejectedValueOnce(new Error('Network error'));

    await useAuthStore.getState().logout();

    expect(setAccessToken).toHaveBeenCalledWith(null);
    expect(useAuthStore.getState().isLoggedIn).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
