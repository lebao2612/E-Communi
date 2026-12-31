import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { usePresenceStore } from './presenceStore';
import { playNotificationSound } from '../utils/notificationSound';
import { useMessageStore } from './messageStore';
import { useNotificationStore } from './notificationStore';
import { AppNotification } from '../types/notification';
import { ConversationItem, Message, MessageReaction } from '../types/message';
import { useAuthStore } from './authStore';
import { toast } from './toastStore';
import api from '../api/axios';

interface RealtimeState {
  socket: Socket | null;
  connected: boolean;
  connect: (url: string, token: string) => Socket | null;
  disconnect: () => void;
}

let activeSocket: Socket | null = null;

export const useRealtimeStore = create<RealtimeState>((set) => ({
  socket: null,
  connected: false,

  connect: (url, token) => {
    if (!token) {
      return null;
    }

    if (activeSocket) {
      if (!activeSocket.connected) {
        activeSocket.auth = { token };
        activeSocket.connect();
      }
      set({ socket: activeSocket, connected: activeSocket.connected });
      return activeSocket;
    }

    const socket = io(url, {
      auth: {
        token,
      },
    });

    socket.on('connect', () => {
      socket.emit('join');
      set({ connected: true });

      void useNotificationStore.getState().fetchUnreadCount();

      void api
        .get('/api/messages/unread/summary')
        .then((res) => {
          const summary = res.data?.data || {};
          useMessageStore.getState().setUnreadCountByFriendId(summary);
        })
        .catch((error) => {
          console.error('Failed to hydrate unread summary:', error);
        });
    });

    socket.on('disconnect', () => {
      set({ connected: false });
    });

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message);
    });

    socket.on('payload_error', (payload) => {
      console.error('Socket payload error:', payload);
    });

    socket.on('account_suspended', (payload: { reason?: string }) => {
      toast.error(payload?.reason || 'Tài khoản của bạn đã bị khóa bởi quản trị viên.');
      void useAuthStore.getState().logout();
    });

    socket.on('session_revoked', (payload: { reason?: string }) => {
      toast.error(payload?.reason || 'Phiên đăng nhập này đã bị đăng xuất từ thiết bị khác.');
      void useAuthStore.getState().logout();
    });

    // Realtime notification listener
    socket.on('new_notification', (notification: AppNotification) => {
      console.log('🔔 New notification received:', notification);
      useNotificationStore.getState().addRealtimeNotification(notification);
      playNotificationSound(0.2);
    });

    // Presence events
    socket.on('online_users', (userIds: string[]) => {
      console.log('📋 Online users:', userIds);
      usePresenceStore.getState().setOnlineUsers(userIds);
    });

    socket.on('user_online', (data: { userId: string }) => {
      console.log('🟢 User online:', data.userId);
      usePresenceStore.getState().addOnlineUser(data.userId);
    });

    socket.on('user_offline', (data: { userId: string }) => {
      console.log('⚫ User offline:', data.userId);
      usePresenceStore.getState().removeOnlineUser(data.userId);
    });

    // Global message listener - play notification sound for all incoming messages
    socket.on('receiveMessage', (message: Message) => {
      console.log('📨 Message received:', message);
      const currentUserId = useAuthStore.getState().user?._id;
      const conversationFriendId =
        currentUserId && message.user1 === currentUserId ? message.user2 || '' : message.user1;
      if (!conversationFriendId) return;

      useMessageStore.getState().appendMessage(conversationFriendId, message);

      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      const selectedFriendId = useMessageStore.getState().selectedFriendId;
      const isMessagePage = currentPath.startsWith('/message');
      const isActiveConversation = isMessagePage && selectedFriendId === conversationFriendId;

      const isSystemMessage = message.messageType === 'system';

      if (!isActiveConversation && !isSystemMessage && message.user1 !== currentUserId) {
        useMessageStore.getState().incrementUnreadCount(conversationFriendId);
      }

      if (!isSystemMessage && message.user1 !== currentUserId) {
        playNotificationSound(0.3);
      }
    });

    // Group Chat realtime listeners (Phase 12)
    socket.on('receiveGroupMessage', (message: Message) => {
      const groupId = message.conversationId;
      if (!groupId) return;
      const currentUserId = useAuthStore.getState().user?._id;
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      const isActiveRoom =
        currentPath.startsWith('/message') &&
        useMessageStore.getState().selectedGroupId === groupId;

      useMessageStore
        .getState()
        .appendGroupMessage(groupId, message, isActiveRoom || message.user1 === currentUserId);
      if (message.user1) {
        useMessageStore.getState().setGroupUserTyping(groupId, message.user1, null);
      }
      if (message.messageType !== 'system' && message.user1 !== currentUserId) {
        playNotificationSound(0.3);
      }
    });

    socket.on('group_created', (conv: ConversationItem) => {
      useMessageStore.getState().upsertConversation(conv);
    });

    socket.on('group_updated', (data: Partial<ConversationItem> & { _id: string }) => {
      if (!data?._id) return;
      useMessageStore.getState().updateGroupConversation(data._id, {
        name: data.name,
        avatar: data.avatar,
        participants: data.participants,
        admins: data.admins,
      });
    });

    socket.on('group_removed', (data: { conversationId?: string; removedUserId?: string }) => {
      const currentUserId = useAuthStore.getState().user?._id;
      if (data?.conversationId && data.removedUserId === currentUserId) {
        useMessageStore.getState().removeGroupConversation(data.conversationId);
      }
    });

    // Realtime Read Receipts ("Đã xem")
    socket.on('conversation_read', (data: { readerId?: string; readAt?: string }) => {
      const currentUserId = useAuthStore.getState().user?._id;
      if (!currentUserId || !data?.readerId) return;
      useMessageStore.getState().markSentMessagesRead(data.readerId, currentUserId, data.readAt);
    });

    // Realtime Message Reactions (1-1 & Group)
    socket.on(
      'message_reaction_updated',
      (data: {
        messageId?: string;
        conversationId?: string | null;
        user1?: string;
        user2?: string | null;
        reactions?: MessageReaction[];
      }) => {
        const currentUserId = useAuthStore.getState().user?._id;
        if (!currentUserId || !data?.messageId) return;
        if (data.conversationId) {
          useMessageStore
            .getState()
            .updateGroupMessageReactions(data.conversationId, data.messageId, data.reactions || []);
          return;
        }
        const friendId = data.user1 === currentUserId ? data.user2 : data.user1;
        if (!friendId) return;
        useMessageStore
          .getState()
          .updateMessageReactions(friendId, data.messageId, data.reactions || []);
      }
    );

    // Realtime Message Unsent (1-1 & Group)
    socket.on(
      'message_unsent',
      (data: {
        messageId?: string;
        conversationId?: string | null;
        user1?: string;
        user2?: string | null;
      }) => {
        const currentUserId = useAuthStore.getState().user?._id;
        if (!currentUserId || !data?.messageId) return;
        if (data.conversationId) {
          useMessageStore.getState().markGroupMessageUnsent(data.conversationId, data.messageId);
          return;
        }
        const friendId = data.user1 === currentUserId ? data.user2 : data.user1;
        if (!friendId) return;
        useMessageStore.getState().markMessageUnsent(friendId, data.messageId);
      }
    );

    // Realtime Message Edited (Task B3 - 1-1 & Group)
    socket.on(
      'message_edited',
      (data: {
        messageId?: string;
        conversationId?: string | null;
        user1?: string;
        user2?: string | null;
        content?: string;
        editedAt?: string;
      }) => {
        const currentUserId = useAuthStore.getState().user?._id;
        if (!currentUserId || !data?.messageId || typeof data.content !== 'string') return;
        const editedAt = data.editedAt || new Date().toISOString();
        if (data.conversationId) {
          useMessageStore
            .getState()
            .updateGroupMessageContent(data.conversationId, data.messageId, data.content, editedAt);
          return;
        }
        const friendId = data.user1 === currentUserId ? data.user2 : data.user1;
        if (!friendId) return;
        useMessageStore
          .getState()
          .updateMessageContent(friendId, data.messageId, data.content, editedAt);
      }
    );

    // Realtime Pinned Messages Updated (Task B3 - Group & Direct)
    socket.on(
      'conversation_pinned_updated',
      (data: { conversationId?: string; pinnedMessages?: Message[] }) => {
        if (!data?.conversationId || !Array.isArray(data.pinnedMessages)) return;
        useMessageStore
          .getState()
          .setPinnedMessages(`group:${data.conversationId}`, data.pinnedMessages);
      }
    );

    socket.on(
      'direct_pinned_updated',
      (data: { user1?: string; user2?: string; pinnedMessages?: Message[] }) => {
        const currentUserId = useAuthStore.getState().user?._id;
        if (!currentUserId || !Array.isArray(data?.pinnedMessages)) return;
        const friendId = data.user1 === currentUserId ? data.user2 : data.user1;
        if (!friendId) return;
        useMessageStore.getState().setPinnedMessages(`direct:${friendId}`, data.pinnedMessages);
      }
    );

    activeSocket = socket;
    set({ socket, connected: socket.connected });
    return socket;
  },

  disconnect: () => {
    if (activeSocket) {
      activeSocket.removeAllListeners();
      activeSocket.disconnect();
      activeSocket = null;
    }
    useMessageStore.getState().resetAllUnreadCounts();
    set({ socket: null, connected: false });
  },
}));
