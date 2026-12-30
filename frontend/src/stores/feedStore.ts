import { create } from 'zustand';
import api from '../api/axios';
import { Post } from '../types/post';
import { User } from '../types/user';

const FEED_PAGE_SIZE = 10;

export type FeedType = 'all' | 'following';
export type FeedSortType = 'latest' | 'trending';

interface FeedStoreState {
  allUsers: User[];
  allPosts: Post[];
  feedType: FeedType;
  sortType: FeedSortType;
  nextCursor: string | null;
  hasMore: boolean;
  isLoadingPosts: boolean;
  hasLoadedOnce: boolean;
  fetchSuggestedUsers: (currentUserId: string) => Promise<void>;
  setFeedType: (feedType: FeedType) => Promise<void>;
  setSortType: (sortType: FeedSortType) => Promise<void>;
  fetchNextPage: () => Promise<void>;
  refreshFeed: () => Promise<void>;
  prependNewPost: (post: Post) => void;
  updatePostInFeed: (updatedPost: Post) => void;
  removePostFromFeed: (postId: string) => void;
}

let activeRequestId = 0;

export const useFeedStore = create<FeedStoreState>((set, get) => ({
  allUsers: [],
  allPosts: [],
  feedType: 'all',
  sortType: 'latest',
  nextCursor: null,
  hasMore: true,
  isLoadingPosts: false,
  hasLoadedOnce: false,

  fetchSuggestedUsers: async (currentUserId) => {
    try {
      const res = await api.get('/api/users');
      const users: User[] = res.data.users || res.data || [];
      set({ allUsers: users.filter((u) => u._id !== currentUserId) });
    } catch (error) {
      console.error('Failed to fetch suggested users:', error);
    }
  },

  setFeedType: async (feedType) => {
    if (get().feedType === feedType && get().hasLoadedOnce) return;

    const effectiveSort: FeedSortType = feedType === 'all' ? get().sortType : 'latest';
    const requestId = ++activeRequestId;
    set({
      feedType,
      allPosts: [],
      nextCursor: null,
      hasMore: true,
      isLoadingPosts: true,
    });

    try {
      const res = await api.get(
        `/api/posts/feed?feed=${feedType}&sort=${effectiveSort}&limit=${FEED_PAGE_SIZE}`
      );
      if (requestId !== activeRequestId) return;

      const posts: Post[] = res.data.data || [];
      set({
        allPosts: posts,
        nextCursor: res.data.nextCursor ?? null,
        hasMore: Boolean(res.data.hasMore),
        hasLoadedOnce: true,
      });
    } catch (error) {
      if (requestId !== activeRequestId) return;
      console.error('Error switching feed tab:', error);
      set({ hasMore: false, hasLoadedOnce: true });
    } finally {
      if (requestId === activeRequestId) {
        set({ isLoadingPosts: false });
      }
    }
  },

  setSortType: async (sortType) => {
    if (get().sortType === sortType && get().feedType === 'all' && get().hasLoadedOnce) return;

    const requestId = ++activeRequestId;
    set({
      feedType: 'all',
      sortType,
      allPosts: [],
      nextCursor: null,
      hasMore: true,
      isLoadingPosts: true,
    });

    try {
      const res = await api.get(
        `/api/posts/feed?feed=all&sort=${sortType}&limit=${FEED_PAGE_SIZE}`
      );
      if (requestId !== activeRequestId) return;

      const posts: Post[] = res.data.data || [];
      set({
        allPosts: posts,
        nextCursor: res.data.nextCursor ?? null,
        hasMore: Boolean(res.data.hasMore),
        hasLoadedOnce: true,
      });
    } catch (error) {
      if (requestId !== activeRequestId) return;
      console.error('Error switching sort type:', error);
      set({ hasMore: false, hasLoadedOnce: true });
    } finally {
      if (requestId === activeRequestId) {
        set({ isLoadingPosts: false });
      }
    }
  },

  fetchNextPage: async () => {
    const { isLoadingPosts, hasMore, nextCursor, feedType, sortType, allPosts } = get();
    if (isLoadingPosts || !hasMore) return;

    const effectiveSort: FeedSortType = feedType === 'all' ? sortType : 'latest';
    const requestId = ++activeRequestId;
    set({ isLoadingPosts: true });

    try {
      const params = new URLSearchParams({
        feed: feedType,
        sort: effectiveSort,
        limit: String(FEED_PAGE_SIZE),
      });
      if (nextCursor) {
        params.set('cursor', nextCursor);
      }

      const res = await api.get(`/api/posts/feed?${params.toString()}`);
      if (requestId !== activeRequestId) return;

      const newPosts: Post[] = res.data.data || [];
      const existingIds = new Set(allPosts.map((post) => post._id));
      const uniqueNewPosts = newPosts.filter((post) => !existingIds.has(post._id));

      set({
        allPosts: [...allPosts, ...uniqueNewPosts],
        nextCursor: res.data.nextCursor ?? null,
        hasMore: Boolean(res.data.hasMore),
        hasLoadedOnce: true,
      });
    } catch (error) {
      if (requestId !== activeRequestId) return;
      console.error('Error fetching news feed:', error);
      set({ hasMore: false });
    } finally {
      if (requestId === activeRequestId) {
        set({ isLoadingPosts: false });
      }
    }
  },

  refreshFeed: async () => {
    const { feedType, sortType } = get();
    const effectiveSort: FeedSortType = feedType === 'all' ? sortType : 'latest';
    const requestId = ++activeRequestId;
    set({ isLoadingPosts: true });

    try {
      const res = await api.get(
        `/api/posts/feed?feed=${feedType}&sort=${effectiveSort}&limit=${FEED_PAGE_SIZE}`
      );
      if (requestId !== activeRequestId) return;

      const firstBatch: Post[] = res.data.data || [];
      set({
        allPosts: firstBatch,
        nextCursor: res.data.nextCursor ?? null,
        hasMore: Boolean(res.data.hasMore),
        hasLoadedOnce: true,
      });
    } catch (error) {
      if (requestId !== activeRequestId) return;
      console.error('Error refreshing feed:', error);
    } finally {
      if (requestId === activeRequestId) {
        set({ isLoadingPosts: false });
      }
    }
  },

  prependNewPost: (post) =>
    set((state) => ({
      allPosts: [post, ...state.allPosts.filter((p) => p._id !== post._id)],
    })),

  updatePostInFeed: (updatedPost) =>
    set((state) => ({
      allPosts: state.allPosts.map((p) =>
        p._id === updatedPost._id ? { ...p, ...updatedPost } : p
      ),
    })),

  removePostFromFeed: (postId) =>
    set((state) => ({
      allPosts: state.allPosts.filter((p) => p._id !== postId),
    })),
}));
