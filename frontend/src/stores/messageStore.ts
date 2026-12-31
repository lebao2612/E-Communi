import { create } from 'zustand';
import { ConversationItem, Message, MessageReaction } from '../types/message';
import { User } from '../types/user';

const sortByLatest = (items: ConversationItem[]): ConversationItem[] =>
  [...items].sort(
    (a, b) => new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime()
  );

interface MessageStoreState {
  allUsers: User[];
  conversations: ConversationItem[];
  selectedFriendId: string | null;
  selectedGroupId: string | null;
  messagesByFriendId: Record<string, Message[]>;
  nextCursorByFriendId: Record<string, string | null>;
  hasMoreByFriendId: Record<string, boolean>;
  loadingOlderByFriendId: Record<string, boolean>;
  unreadCountByFriendId: Record<string, number>;
  typingByFriendId: Record<string, boolean>;
  messagesByGroupId: Record<string, Message[]>;
  nextCursorByGroupId: Record<string, string | null>;
  hasMoreByGroupId: Record<string, boolean>;
  loadingOlderByGroupId: Record<string, boolean>;
  groupTypingByConvId: Record<string, Record<string, string>>;
  pinnedByScope: Record<string, Message[]>;
  inputText: string;
  friendSearch: string;
  setAllUsers: (users: User[]) => void;
  setConversations: (items: ConversationItem[]) => void;
  upsertConversation: (item: ConversationItem) => void;
  updateGroupConversation: (
    convId: string,
    patch: Partial<Pick<ConversationItem, 'name' | 'avatar' | 'participants' | 'admins'>>
  ) => void;
  removeGroupConversation: (convId: string) => void;
  setSelectedFriendId: (friendId: string | null) => void;
  setSelectedGroupId: (groupId: string | null) => void;
  setInputText: (text: string) => void;
  setFriendSearch: (search: string) => void;
  setConversation: (
    friendId: string,
    messages: Message[],
    nextCursor: string | null,
    hasMore: boolean
  ) => void;
  appendMessage: (friendId: string, message: Message) => void;
  prependOlderMessages: (
    friendId: string,
    olderMessages: Message[],
    nextCursor: string | null,
    hasMore: boolean
  ) => void;
  setLoadingOlder: (friendId: string, value: boolean) => void;
  setGroupMessages: (
    groupId: string,
    messages: Message[],
    nextCursor: string | null,
    hasMore: boolean
  ) => void;
  appendGroupMessage: (groupId: string, message: Message, isActiveRoom?: boolean) => void;
  prependOlderGroupMessages: (
    groupId: string,
    olderMessages: Message[],
    nextCursor: string | null,
    hasMore: boolean
  ) => void;
  setLoadingOlderGroup: (groupId: string, value: boolean) => void;
  resetGroupUnread: (groupId: string) => void;
  setGroupUserTyping: (groupId: string, senderId: string, senderName: string | null) => void;
  incrementUnreadCount: (friendId: string) => void;
  resetUnreadCount: (friendId: string) => void;
  setUnreadCountByFriendId: (data: Record<string, number>) => void;
  resetAllUnreadCounts: () => void;
  resetMessageStore: () => void;
  setFriendTyping: (friendId: string, isTyping: boolean) => void;
  markSentMessagesRead: (friendId: string, currentUserId: string, readAt?: string) => void;
  updateMessageReactions: (
    friendId: string,
    messageId: string,
    reactions: MessageReaction[]
  ) => void;
  markMessageUnsent: (friendId: string, messageId: string) => void;
  updateGroupMessageReactions: (
    groupId: string,
    messageId: string,
    reactions: MessageReaction[]
  ) => void;
  markGroupMessageUnsent: (groupId: string, messageId: string) => void;
  updateMessageContent: (
    friendId: string,
    messageId: string,
    content: string,
    editedAt: string
  ) => void;
  updateGroupMessageContent: (
    groupId: string,
    messageId: string,
    content: string,
    editedAt: string
  ) => void;
  setPinnedMessages: (scopeKey: string, items: Message[]) => void;
}

export const useMessageStore = create<MessageStoreState>((set) => ({
  allUsers: [],
  conversations: [],
  selectedFriendId: null,
  selectedGroupId: null,
  messagesByFriendId: {},
  nextCursorByFriendId: {},
  hasMoreByFriendId: {},
  loadingOlderByFriendId: {},
  unreadCountByFriendId: {},
  typingByFriendId: {},
  messagesByGroupId: {},
  nextCursorByGroupId: {},
  hasMoreByGroupId: {},
  loadingOlderByGroupId: {},
  groupTypingByConvId: {},
  pinnedByScope: {},
  inputText: '',
  friendSearch: '',

  setAllUsers: (users) => set({ allUsers: users }),

  setConversations: (items) => set({ conversations: sortByLatest(items) }),

  upsertConversation: (item) =>
    set((state) => ({
      conversations: sortByLatest([item, ...state.conversations.filter((c) => c._id !== item._id)]),
    })),

  updateGroupConversation: (convId, patch) =>
    set((state) => ({
      conversations: state.conversations.map((c) => (c._id === convId ? { ...c, ...patch } : c)),
    })),

  removeGroupConversation: (convId) =>
    set((state) => ({
      conversations: state.conversations.filter((c) => c._id !== convId),
      selectedGroupId: state.selectedGroupId === convId ? null : state.selectedGroupId,
    })),

  setSelectedFriendId: (friendId) =>
    set({
      selectedFriendId: friendId,
      ...(friendId ? { selectedGroupId: null } : {}),
    }),

  setSelectedGroupId: (groupId) =>
    set({
      selectedGroupId: groupId,
      ...(groupId ? { selectedFriendId: null } : {}),
    }),

  setInputText: (text) => set({ inputText: text }),

  setFriendSearch: (search) => set({ friendSearch: search }),

  setConversation: (friendId, messages, nextCursor, hasMore) =>
    set((state) => ({
      messagesByFriendId: { ...state.messagesByFriendId, [friendId]: messages },
      nextCursorByFriendId: { ...state.nextCursorByFriendId, [friendId]: nextCursor },
      hasMoreByFriendId: { ...state.hasMoreByFriendId, [friendId]: hasMore },
      loadingOlderByFriendId: { ...state.loadingOlderByFriendId, [friendId]: false },
    })),

  appendMessage: (friendId, message) =>
    set((state) => {
      const existing = state.messagesByFriendId[friendId] || [];
      if (message._id && existing.some((m) => m._id === message._id)) {
        return state;
      }
      const sentAt = message.sentAt || new Date().toISOString();
      const directKey = `direct:${friendId}`;
      const existingConv = state.conversations.find((c) => c._id === directKey);
      const partnerUser = existingConv?.partner || state.allUsers.find((u) => u._id === friendId);

      const updatedConversations = partnerUser
        ? sortByLatest([
            {
              _id: directKey,
              type: 'direct' as const,
              friendId,
              partner: partnerUser,
              name: partnerUser.fullname,
              avatar: partnerUser.avatar || '',
              lastMessage: {
                _id: message._id || `${Date.now()}`,
                user1: message.user1,
                content: message.content || '',
                messageType: message.messageType,
                attachments: message.attachments || [],
                isDeleted: message.isDeleted,
                sentAt,
              },
              lastMessageAt: sentAt,
              unreadCount: existingConv?.unreadCount || 0,
            },
            ...state.conversations.filter((c) => c._id !== directKey),
          ])
        : state.conversations;

      return {
        messagesByFriendId: { ...state.messagesByFriendId, [friendId]: [...existing, message] },
        conversations: updatedConversations,
      };
    }),

  prependOlderMessages: (friendId, olderMessages, nextCursor, hasMore) =>
    set((state) => ({
      messagesByFriendId: {
        ...state.messagesByFriendId,
        [friendId]: [...olderMessages, ...(state.messagesByFriendId[friendId] || [])],
      },
      nextCursorByFriendId: { ...state.nextCursorByFriendId, [friendId]: nextCursor },
      hasMoreByFriendId: { ...state.hasMoreByFriendId, [friendId]: hasMore },
    })),

  setLoadingOlder: (friendId, value) =>
    set((state) => ({
      loadingOlderByFriendId: { ...state.loadingOlderByFriendId, [friendId]: value },
    })),

  setGroupMessages: (groupId, messages, nextCursor, hasMore) =>
    set((state) => ({
      messagesByGroupId: { ...state.messagesByGroupId, [groupId]: messages },
      nextCursorByGroupId: { ...state.nextCursorByGroupId, [groupId]: nextCursor },
      hasMoreByGroupId: { ...state.hasMoreByGroupId, [groupId]: hasMore },
      loadingOlderByGroupId: { ...state.loadingOlderByGroupId, [groupId]: false },
    })),

  appendGroupMessage: (groupId, message, isActiveRoom = false) =>
    set((state) => {
      const existing = state.messagesByGroupId[groupId] || [];
      if (message._id && existing.some((m) => m._id === message._id)) {
        return state;
      }
      const sentAt = message.sentAt || new Date().toISOString();
      const updatedConversations = sortByLatest(
        state.conversations.map((conv) => {
          if (conv._id !== groupId) return conv;
          const bumpUnread = !isActiveRoom && message.messageType !== 'system';
          return {
            ...conv,
            lastMessage: {
              _id: message._id || `${Date.now()}`,
              user1: message.user1,
              senderName: message.senderInfo?.fullname || '',
              content: message.content || '',
              messageType: message.messageType,
              attachments: message.attachments || [],
              isDeleted: message.isDeleted,
              sentAt,
            },
            lastMessageAt: sentAt,
            unreadCount: bumpUnread ? (conv.unreadCount || 0) + 1 : conv.unreadCount,
          };
        })
      );

      return {
        messagesByGroupId: { ...state.messagesByGroupId, [groupId]: [...existing, message] },
        conversations: updatedConversations,
      };
    }),

  prependOlderGroupMessages: (groupId, olderMessages, nextCursor, hasMore) =>
    set((state) => ({
      messagesByGroupId: {
        ...state.messagesByGroupId,
        [groupId]: [...olderMessages, ...(state.messagesByGroupId[groupId] || [])],
      },
      nextCursorByGroupId: { ...state.nextCursorByGroupId, [groupId]: nextCursor },
      hasMoreByGroupId: { ...state.hasMoreByGroupId, [groupId]: hasMore },
    })),

  setLoadingOlderGroup: (groupId, value) =>
    set((state) => ({
      loadingOlderByGroupId: { ...state.loadingOlderByGroupId, [groupId]: value },
    })),

  resetGroupUnread: (groupId) =>
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c._id === groupId ? { ...c, unreadCount: 0 } : c
      ),
    })),

  setGroupUserTyping: (groupId, senderId, senderName) =>
    set((state) => {
      const current = { ...(state.groupTypingByConvId[groupId] || {}) };
      if (senderName) {
        current[senderId] = senderName;
      } else {
        delete current[senderId];
      }
      return {
        groupTypingByConvId: {
          ...state.groupTypingByConvId,
          [groupId]: current,
        },
      };
    }),

  incrementUnreadCount: (friendId) =>
    set((state) => ({
      unreadCountByFriendId: {
        ...state.unreadCountByFriendId,
        [friendId]: (state.unreadCountByFriendId[friendId] || 0) + 1,
      },
      conversations: state.conversations.map((c) =>
        c._id === `direct:${friendId}` ? { ...c, unreadCount: (c.unreadCount || 0) + 1 } : c
      ),
    })),

  resetUnreadCount: (friendId) =>
    set((state) => ({
      unreadCountByFriendId: { ...state.unreadCountByFriendId, [friendId]: 0 },
      conversations: state.conversations.map((c) =>
        c._id === `direct:${friendId}` ? { ...c, unreadCount: 0 } : c
      ),
    })),

  setUnreadCountByFriendId: (data) => set({ unreadCountByFriendId: { ...data } }),

  resetAllUnreadCounts: () => set({ unreadCountByFriendId: {} }),

  resetMessageStore: () =>
    set({
      allUsers: [],
      conversations: [],
      selectedFriendId: null,
      selectedGroupId: null,
      messagesByFriendId: {},
      nextCursorByFriendId: {},
      hasMoreByFriendId: {},
      loadingOlderByFriendId: {},
      unreadCountByFriendId: {},
      typingByFriendId: {},
      messagesByGroupId: {},
      nextCursorByGroupId: {},
      hasMoreByGroupId: {},
      loadingOlderByGroupId: {},
      groupTypingByConvId: {},
      pinnedByScope: {},
      inputText: '',
      friendSearch: '',
    }),

  setFriendTyping: (friendId, isTyping) =>
    set((state) => ({
      typingByFriendId: { ...state.typingByFriendId, [friendId]: isTyping },
    })),

  markSentMessagesRead: (friendId, currentUserId, readAt) =>
    set((state) => {
      const existing = state.messagesByFriendId[friendId];
      if (!existing || existing.length === 0) return state;
      const nowIso = readAt || new Date().toISOString();
      return {
        messagesByFriendId: {
          ...state.messagesByFriendId,
          [friendId]: existing.map((m) =>
            m.user1 === currentUserId && !m.isRead ? { ...m, isRead: true, readAt: nowIso } : m
          ),
        },
      };
    }),

  updateMessageReactions: (friendId, messageId, reactions) =>
    set((state) => {
      const existing = state.messagesByFriendId[friendId];
      if (!existing) return state;
      return {
        messagesByFriendId: {
          ...state.messagesByFriendId,
          [friendId]: existing.map((m) => (m._id === messageId ? { ...m, reactions } : m)),
        },
      };
    }),

  markMessageUnsent: (friendId, messageId) =>
    set((state) => {
      const existing = state.messagesByFriendId[friendId];
      const scopeKey = `direct:${friendId}`;
      const existingPinned = state.pinnedByScope[scopeKey];
      return {
        ...(existing
          ? {
              messagesByFriendId: {
                ...state.messagesByFriendId,
                [friendId]: existing.map((m) =>
                  m._id === messageId
                    ? {
                        ...m,
                        isDeleted: true,
                        content: '',
                        attachments: [],
                        reactions: [],
                        pinnedAt: null,
                      }
                    : m
                ),
              },
            }
          : {}),
        ...(existingPinned
          ? {
              pinnedByScope: {
                ...state.pinnedByScope,
                [scopeKey]: existingPinned.filter((m) => m._id !== messageId),
              },
            }
          : {}),
      };
    }),

  updateGroupMessageReactions: (groupId, messageId, reactions) =>
    set((state) => {
      const existing = state.messagesByGroupId[groupId];
      if (!existing) return state;
      return {
        messagesByGroupId: {
          ...state.messagesByGroupId,
          [groupId]: existing.map((m) => (m._id === messageId ? { ...m, reactions } : m)),
        },
      };
    }),

  markGroupMessageUnsent: (groupId, messageId) =>
    set((state) => {
      const existing = state.messagesByGroupId[groupId];
      const scopeKey = `group:${groupId}`;
      const existingPinned = state.pinnedByScope[scopeKey];
      return {
        ...(existing
          ? {
              messagesByGroupId: {
                ...state.messagesByGroupId,
                [groupId]: existing.map((m) =>
                  m._id === messageId
                    ? {
                        ...m,
                        isDeleted: true,
                        content: '',
                        attachments: [],
                        reactions: [],
                        pinnedAt: null,
                      }
                    : m
                ),
              },
            }
          : {}),
        ...(existingPinned
          ? {
              pinnedByScope: {
                ...state.pinnedByScope,
                [scopeKey]: existingPinned.filter((m) => m._id !== messageId),
              },
            }
          : {}),
      };
    }),

  updateMessageContent: (friendId, messageId, content, editedAt) =>
    set((state) => {
      const existing = state.messagesByFriendId[friendId];
      const scopeKey = `direct:${friendId}`;
      const pinned = state.pinnedByScope[scopeKey];
      return {
        ...(existing
          ? {
              messagesByFriendId: {
                ...state.messagesByFriendId,
                [friendId]: existing.map((m) =>
                  m._id === messageId ? { ...m, content, editedAt } : m
                ),
              },
            }
          : {}),
        ...(pinned
          ? {
              pinnedByScope: {
                ...state.pinnedByScope,
                [scopeKey]: pinned.map((m) =>
                  m._id === messageId ? { ...m, content, editedAt } : m
                ),
              },
            }
          : {}),
        conversations: state.conversations.map((c) =>
          c._id === scopeKey && c.lastMessage?._id === messageId
            ? { ...c, lastMessage: { ...c.lastMessage, content } }
            : c
        ),
      };
    }),

  updateGroupMessageContent: (groupId, messageId, content, editedAt) =>
    set((state) => {
      const existing = state.messagesByGroupId[groupId];
      const scopeKey = `group:${groupId}`;
      const pinned = state.pinnedByScope[scopeKey];
      return {
        ...(existing
          ? {
              messagesByGroupId: {
                ...state.messagesByGroupId,
                [groupId]: existing.map((m) =>
                  m._id === messageId ? { ...m, content, editedAt } : m
                ),
              },
            }
          : {}),
        ...(pinned
          ? {
              pinnedByScope: {
                ...state.pinnedByScope,
                [scopeKey]: pinned.map((m) =>
                  m._id === messageId ? { ...m, content, editedAt } : m
                ),
              },
            }
          : {}),
        conversations: state.conversations.map((c) =>
          c._id === groupId && c.lastMessage?._id === messageId
            ? { ...c, lastMessage: { ...c.lastMessage, content } }
            : c
        ),
      };
    }),

  setPinnedMessages: (scopeKey, items) =>
    set((state) => ({
      pinnedByScope: {
        ...state.pinnedByScope,
        [scopeKey]: items,
      },
    })),
}));
