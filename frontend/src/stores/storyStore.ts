import { create } from 'zustand';
import api from '../api/axios';
import { StoryGroup, StoryItem } from '../types/story';

interface StoryStoreState {
  storyGroups: StoryGroup[];
  isLoading: boolean;
  fetchStoryFeed: () => Promise<void>;
  prependOwnStory: (story: StoryItem) => void;
  markStoryViewed: (storyId: string) => Promise<void>;
  reactToStory: (storyId: string, emoji: string) => Promise<void>;
  deleteStory: (storyId: string) => Promise<void>;
  resetStories: () => void;
}

const recomputeGroupUnseen = (group: StoryGroup): StoryGroup => ({
  ...group,
  hasUnseen: group.stories.some((s) => !s.viewedByMe),
});

export const useStoryStore = create<StoryStoreState>((set) => ({
  storyGroups: [],
  isLoading: false,

  fetchStoryFeed: async () => {
    set({ isLoading: true });
    try {
      const res = await api.get('/api/stories/feed');
      set({ storyGroups: res.data?.data || [] });
    } catch (err) {
      console.error('Failed to fetch story feed:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  prependOwnStory: (story) =>
    set((state) => {
      const authorId = story.user._id;
      const existing = state.storyGroups.find((g) => g.author._id === authorId);
      if (existing) {
        const updatedGroup: StoryGroup = {
          ...existing,
          stories: [...existing.stories, story],
          latestAt: story.createdAt,
        };
        return {
          storyGroups: [
            updatedGroup,
            ...state.storyGroups.filter((g) => g.author._id !== authorId),
          ],
        };
      }
      const newGroup: StoryGroup = {
        author: story.user,
        isOwn: true,
        stories: [story],
        hasUnseen: false,
        latestAt: story.createdAt,
      };
      return { storyGroups: [newGroup, ...state.storyGroups] };
    }),

  markStoryViewed: async (storyId) => {
    set((state) => ({
      storyGroups: state.storyGroups.map((group) =>
        recomputeGroupUnseen({
          ...group,
          stories: group.stories.map((s) =>
            s._id === storyId ? { ...s, viewedByMe: true } : s
          ),
        })
      ),
    }));

    try {
      const res = await api.post(`/api/stories/${storyId}/view`);
      const nextCount = res.data?.data?.viewersCount;
      if (typeof nextCount === 'number') {
        set((state) => ({
          storyGroups: state.storyGroups.map((group) => ({
            ...group,
            stories: group.stories.map((s) =>
              s._id === storyId ? { ...s, viewersCount: nextCount } : s
            ),
          })),
        }));
      }
    } catch (err) {
      console.error('Failed to mark story viewed:', err);
    }
  },

  reactToStory: async (storyId, emoji) => {
    try {
      const res = await api.post(`/api/stories/${storyId}/react`, { emoji });
      const { myReaction, reactionsCount } = res.data?.data || {};
      set((state) => ({
        storyGroups: state.storyGroups.map((group) => ({
          ...group,
          stories: group.stories.map((s) =>
            s._id === storyId
              ? {
                  ...s,
                  myReaction: myReaction ?? null,
                  reactionsCount:
                    typeof reactionsCount === 'number' ? reactionsCount : s.reactionsCount,
                }
              : s
          ),
        })),
      }));
    } catch (err) {
      console.error('Failed to react to story:', err);
    }
  },

  deleteStory: async (storyId) => {
    await api.delete(`/api/stories/${storyId}`);
    set((state) => ({
      storyGroups: state.storyGroups
        .map((group) =>
          recomputeGroupUnseen({
            ...group,
            stories: group.stories.filter((s) => s._id !== storyId),
          })
        )
        .filter((group) => group.stories.length > 0),
    }));
  },

  resetStories: () => set({ storyGroups: [], isLoading: false }),
}));
