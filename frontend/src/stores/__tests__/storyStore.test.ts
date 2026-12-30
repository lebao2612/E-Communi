import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

import api from '../../api/axios';
import { useStoryStore } from '../storyStore';
import { StoryItem } from '../../types/story';

const makeStory = (id: string, authorId = 'u1', viewedByMe = false): StoryItem => ({
  _id: id,
  user: { _id: authorId, username: `user_${authorId}`, fullname: `User ${authorId}` },
  mediaUrl: '',
  mediaType: 'text',
  caption: `Story ${id}`,
  backgroundColor: '#1a1a1a',
  privacy: 'public',
  createdAt: '2026-12-30T10:00:00.000Z',
  expiresAt: '2026-12-31T10:00:00.000Z',
  viewedByMe,
  viewersCount: 0,
  reactionsCount: 0,
  myReaction: null,
});

describe('storyStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useStoryStore.getState().resetStories();
  });

  it('fetches story feed and marks stories viewed updating hasUnseen', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: [
          {
            author: { _id: 'u2', username: 'bob', fullname: 'Bob' },
            isOwn: false,
            stories: [makeStory('s1', 'u2', false)],
            hasUnseen: true,
            latestAt: '2026-12-30T10:00:00.000Z',
          },
        ],
      },
    });
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { data: { storyId: 's1', viewersCount: 3 } },
    });

    await useStoryStore.getState().fetchStoryFeed();
    expect(useStoryStore.getState().storyGroups[0].hasUnseen).toBe(true);

    await useStoryStore.getState().markStoryViewed('s1');
    const updatedGroup = useStoryStore.getState().storyGroups[0];
    expect(updatedGroup.hasUnseen).toBe(false);
    expect(updatedGroup.stories[0].viewersCount).toBe(3);
  });

  it('prepends own story, reacts, and deletes removing empty group', async () => {
    useStoryStore.getState().prependOwnStory(makeStory('s_own', 'me', true));
    expect(useStoryStore.getState().storyGroups).toHaveLength(1);

    vi.mocked(api.post).mockResolvedValueOnce({
      data: { data: { storyId: 's_own', myReaction: '🔥', reactionsCount: 1 } },
    });
    await useStoryStore.getState().reactToStory('s_own', '🔥');
    expect(useStoryStore.getState().storyGroups[0].stories[0].myReaction).toBe('🔥');

    vi.mocked(api.delete).mockResolvedValueOnce({ data: { ok: true } });
    await useStoryStore.getState().deleteStory('s_own');
    expect(useStoryStore.getState().storyGroups).toHaveLength(0);
  });
});
