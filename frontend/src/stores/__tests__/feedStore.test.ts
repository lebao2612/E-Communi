import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(),
  },
}));

import api from '../../api/axios';
import { useFeedStore } from '../feedStore';
import { Post } from '../../types/post';

const makePost = (id: string, content = `Post ${id}`): Post => ({
  _id: id,
  content,
  likes: [],
  comments: [],
});

describe('feedStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useFeedStore.setState({
      allUsers: [],
      allPosts: [],
      feedType: 'all',
      sortType: 'latest',
      nextCursor: null,
      hasMore: true,
      isLoadingPosts: false,
      hasLoadedOnce: false,
    });
  });

  it('fetches paginated posts and deduplicates on next page', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({
        data: { data: [makePost('p1'), makePost('p2')], nextCursor: 'cursor-1', hasMore: true },
      })
      .mockResolvedValueOnce({
        data: { data: [makePost('p2'), makePost('p3')], nextCursor: null, hasMore: false },
      });

    await useFeedStore.getState().fetchNextPage();
    expect(useFeedStore.getState().allPosts.map((p) => p._id)).toEqual(['p1', 'p2']);
    expect(useFeedStore.getState().nextCursor).toBe('cursor-1');

    await useFeedStore.getState().fetchNextPage();
    expect(useFeedStore.getState().allPosts.map((p) => p._id)).toEqual(['p1', 'p2', 'p3']);
    expect(useFeedStore.getState().hasMore).toBe(false);
  });

  it('supports prependNewPost, updatePostInFeed, and removePostFromFeed', () => {
    useFeedStore.setState({ allPosts: [makePost('p1', 'Old')] });

    useFeedStore.getState().prependNewPost(makePost('p2', 'Newest'));
    expect(useFeedStore.getState().allPosts.map((p) => p._id)).toEqual(['p2', 'p1']);

    useFeedStore.getState().updatePostInFeed(makePost('p1', 'Updated'));
    expect(useFeedStore.getState().allPosts.find((p) => p._id === 'p1')?.content).toBe('Updated');

    useFeedStore.getState().removePostFromFeed('p2');
    expect(useFeedStore.getState().allPosts.map((p) => p._id)).toEqual(['p1']);
  });
});
