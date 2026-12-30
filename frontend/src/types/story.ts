export interface StoryAuthor {
  _id: string;
  username: string;
  fullname: string;
  avatar?: string;
  isVerifiedBadge?: boolean;
}

export interface StoryItem {
  _id: string;
  user: StoryAuthor;
  mediaUrl: string;
  mediaType: 'image' | 'video' | 'text';
  caption: string;
  backgroundColor: string;
  privacy: 'public' | 'followers';
  createdAt: string;
  expiresAt: string;
  viewedByMe: boolean;
  viewersCount: number;
  reactionsCount: number;
  myReaction: string | null;
}

export interface StoryGroup {
  author: StoryAuthor;
  isOwn: boolean;
  stories: StoryItem[];
  hasUnseen: boolean;
  latestAt: string;
}

export interface StoryViewerItem {
  user: StoryAuthor;
  viewedAt: string;
  reaction: string | null;
}
