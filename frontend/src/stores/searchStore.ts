import { create } from 'zustand';
import api from '../api/axios';
import { Post } from '../types/post';
import { User } from '../types/user';

export interface SearchHashtagItem {
  tag: string;
  count: number;
}

const RECENT_SEARCHES_KEY = 'bchat_recent_searches';

const loadRecentSearches = (): string[] => {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string').slice(0, 10) : [];
  } catch {
    return [];
  }
};

const saveRecentSearches = (items: string[]) => {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
};

interface SearchStoreState {
  query: string;
  activeTab: 'users' | 'posts' | 'hashtags';
  users: User[];
  posts: Post[];
  hashtags: SearchHashtagItem[];
  loading: boolean;
  recentSearches: string[];
  setQuery: (query: string) => void;
  setActiveTab: (tab: 'users' | 'posts' | 'hashtags') => void;
  fetchUsersOnly: (query: string) => Promise<void>;
  fetchAllResults: (query: string) => Promise<void>;
  addRecentSearch: (query: string) => void;
  removeRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  clearResults: () => void;
}

export const useSearchStore = create<SearchStoreState>((set, get) => ({
  query: '',
  activeTab: 'users',
  users: [],
  posts: [],
  hashtags: [],
  loading: false,
  recentSearches: loadRecentSearches(),

  setQuery: (query) => set({ query }),

  setActiveTab: (tab) => set({ activeTab: tab }),

  fetchUsersOnly: async (query) => {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) {
      set({ users: [], loading: false });
      return;
    }

    set({ loading: true });
    try {
      const response = await api.get('/api/search', {
        params: { q: normalizedQuery, type: 'users' },
      });
      if (response.data?.success) {
        set({ users: response.data.data?.users || [] });
      }
    } catch (error) {
      console.error('Error fetching user search results:', error);
    } finally {
      set({ loading: false });
    }
  },

  fetchAllResults: async (query) => {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) {
      set({ users: [], posts: [], hashtags: [], loading: false });
      return;
    }

    set({ loading: true });
    try {
      const response = await api.get('/api/search', {
        params: { q: normalizedQuery, type: 'all' },
      });
      if (response.data?.success) {
        set({
          users: response.data.data?.users || [],
          posts: response.data.data?.posts || [],
          hashtags: response.data.data?.hashtags || [],
        });
      }
    } catch (error) {
      console.error('Error fetching search results:', error);
    } finally {
      set({ loading: false });
    }
  },

  addRecentSearch: (query) => {
    const normalizedQuery = query.trim();
    if (!normalizedQuery) return;

    const nextRecentSearches = [
      normalizedQuery,
      ...get().recentSearches.filter(
        (value) => value.toLowerCase() !== normalizedQuery.toLowerCase()
      ),
    ].slice(0, 10);

    saveRecentSearches(nextRecentSearches);
    set({ recentSearches: nextRecentSearches });
  },

  removeRecentSearch: (query) => {
    const next = get().recentSearches.filter((item) => item !== query);
    saveRecentSearches(next);
    set({ recentSearches: next });
  },

  clearRecentSearches: () => {
    saveRecentSearches([]);
    set({ recentSearches: [] });
  },

  clearResults: () => set({ users: [], posts: [], hashtags: [] }),
}));
