import { User } from './user';

export interface MessageAttachment {
  url: string;
  type: 'image' | 'video' | 'audio' | 'file';
  name?: string;
  size?: number;
  mimeType?: string;
  duration?: number;
}

export interface MessageReaction {
  userId: string;
  emoji: string;
}

export interface MessageSenderInfo {
  _id: string;
  username: string;
  fullname: string;
  avatar?: string;
  isVerifiedBadge?: boolean;
}

export interface ReplyPreviewMessage {
  _id: string;
  user1: string;
  content?: string;
  messageType?: 'text' | 'media' | 'system';
  isDeleted?: boolean;
  attachments?: MessageAttachment[];
}

export interface StoryReplySnapshot {
  storyId?: string | null;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'text' | '';
  caption?: string;
  backgroundColor?: string;
  ownerId?: string | null;
  expiresAt?: string | null;
}

export interface MessageLinkPreview {
  url: string;
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
}

export interface Message {
  _id?: string;
  user1: string;
  user2?: string | null;
  conversationId?: string | null;
  senderInfo?: MessageSenderInfo | null;
  content: string;
  attachments?: MessageAttachment[];
  messageType?: 'text' | 'media' | 'system';
  replyTo?: string | ReplyPreviewMessage | null;
  storyReply?: StoryReplySnapshot | null;
  linkPreview?: MessageLinkPreview | null;
  reactions?: MessageReaction[];
  isDeleted?: boolean;
  editedAt?: string | null;
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  sentAt?: string;
  isRead?: boolean;
  readAt?: string | null;
  readBy?: string[];
}

export interface ConversationLastMessage {
  _id: string;
  user1: string;
  senderName?: string;
  content: string;
  messageType?: 'text' | 'media' | 'system';
  attachments?: MessageAttachment[];
  isDeleted?: boolean;
  sentAt?: string | null;
}

export interface ConversationItem {
  _id: string;
  type: 'direct' | 'group';
  friendId?: string;
  partner?: User;
  name: string;
  avatar?: string;
  participants?: MessageSenderInfo[];
  admins?: string[];
  createdBy?: string | null;
  lastMessage?: ConversationLastMessage | null;
  lastMessageAt: string;
  unreadCount: number;
}
