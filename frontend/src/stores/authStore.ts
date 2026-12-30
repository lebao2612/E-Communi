import { create } from 'zustand';
import api, { setAccessToken } from '../api/axios';
import { User } from '../types/user';
import { setSentryUser } from '../monitoring/sentry';
import { useMessageStore } from './messageStore';
import { useNotificationStore } from './notificationStore';
import { useStoryStore } from './storyStore';

interface AuthState {
  isLoggedIn: boolean;
  loading: boolean;
  user: User | null;
  initialized: boolean;
  initializing: boolean;
  initializeAuth: () => Promise<void>;
  fetchUser: () => Promise<void>;
  setUser: (user: User | null) => void;
  logout: () => Promise<void>;
  markLoggedIn: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  isLoggedIn: false,
  loading: true,
  user: null,
  initialized: false,
  initializing: false,

  fetchUser: async () => {
    try {
      const res = await api.get('/api/users/me');
      set({ user: res.data });
      setSentryUser(res.data);
    } catch (err) {
      console.error('Failed to fetch user:', err);
      set({ user: null });
      setSentryUser(null);
    }
  },

  setUser: (user) => {
    set({ user });
    setSentryUser(user);
  },

  initializeAuth: async () => {
    const { initialized, initializing, fetchUser } = get();

    if (initialized || initializing) {
      return;
    }

    set({ initializing: true, loading: true });

    try {
      // Gọi refresh-token với cookie httpOnly tự động đính kèm
      const res = await api.post('/api/users/refresh-token');
      setAccessToken(res.data.accessToken);
      set({ isLoggedIn: true });
      await fetchUser();
    } catch {
      localStorage.removeItem('refreshToken');
      setAccessToken(null);
      set({ isLoggedIn: false, user: null });
      setSentryUser(null);
    } finally {
      set({ loading: false, initialized: true, initializing: false });
    }
  },

  logout: async () => {
    try {
      await api.post('/api/users/logout');
    } catch (err) {
      console.error('Logout error:', err);
    } finally {
      setAccessToken(null);
      localStorage.removeItem('refreshToken');
      set({ isLoggedIn: false, user: null });
      setSentryUser(null);
      useMessageStore.getState().resetMessageStore();
      useNotificationStore.getState().resetNotifications();
      useStoryStore.getState().resetStories();
    }
  },

  markLoggedIn: () => {
    set({ isLoggedIn: true });
    void get().fetchUser();
  },
}));
