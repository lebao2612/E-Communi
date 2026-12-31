import { User } from './user';
import { Post } from './post';

export type NotificationType =
  | 'like'
  | 'comment'
  | 'reply_comment'
  | 'follow'
  | 'follow_request'
  | 'follow_accepted'
  | 'missed_call'
  | 'repost'
  | 'mention'
  | 'story_react'
  | 'group_added'
  | 'group_mention';

export type NotificationFilter = 'all' | 'unread' | 'mentions';

export interface NotificationConversationRef {
  _id: string;
  name?: string;
  avatar?: string;
}

export interface NotificationPreferences {
  likes: boolean;
  comments: boolean;
  follows: boolean;
  mentions: boolean;
  stories: boolean;
  groups: boolean;
}

export interface AppNotification {
  _id: string;
  recipient: string;
  sender: User;
  type: NotificationType;
  post?: Post | null;
  comment?: string | null;
  story?: string | null;
  conversation?: string | NotificationConversationRef | null;
  reactionEmoji?: string | null;
  read: boolean;
  createdAt: string;
  updatedAt: string;
  groupCount?: number;
  groupSenders?: User[];
  groupedIds?: string[];
}

export interface GetNotificationsResponse {
  notifications: AppNotification[];
  unreadCount: number;
  page: number;
  totalPages: number;
  total: number;
  filter?: NotificationFilter;
  grouped?: boolean;
}
