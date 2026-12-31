import { User } from './user';
import { Comment } from './comment';

export type PostTypeKind = 'original' | 'repost' | 'quote';
export type ReplyPolicy = 'everyone' | 'followers' | 'nobody';

export interface PostMediaItem {
  url: string;
  type: 'image' | 'video';
}

export interface PollOption {
  _id?: string;
  text: string;
  votes: string[];
}

export interface PostPoll {
  options: PollOption[];
  expiresAt?: string | null;
}

export interface PostLinkPreview {
  url: string;
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
}

export interface Post {
  _id: string;
  user?: User;
  image?: string;
  images?: string[];
  media?: PostMediaItem[];
  poll?: PostPoll | null;
  linkPreview?: PostLinkPreview | null;
  status?: 'published' | 'draft' | 'scheduled';
  scheduledAt?: string | null;
  privacy?: string;
  replyPolicy?: ReplyPolicy;
  content?: string;
  postType?: PostTypeKind;
  repostOf?: Post | string | null;
  quoteText?: string;
  repostCount?: number;
  repostedBy?: string[];
  hashtags?: string[];
  createdAt?: string;
  likes?: string[];
  comments?: Array<string | Comment>;
  commentsCount?: number;
}
