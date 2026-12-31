import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../../api/axios';
import { User } from '../../types/user';
import {
  ConversationItem,
  Message,
  MessageAttachment,
  MessageLinkPreview,
} from '../../types/message';
import { useMessageStore } from '../../stores/messageStore';
import { useRealtimeStore } from '../../stores/realtimeStore';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';
import { PendingChatFile } from './usePendingChatFiles';

const PAGE_SIZE = 20;

interface UseGroupChatOptions {
  currentUser: User | null | undefined;
  pendingFiles: PendingChatFile[];
  clearPendingFiles: () => void;
  setIsUploadingFiles: (val: boolean) => void;
  setUploadError: (val: string | null) => void;
  replyingToMessage: Message | null;
  setReplyingToMessage: (msg: Message | null) => void;
  onAutoScroll: (smooth: boolean) => void;
}

export const useGroupChat = ({
  currentUser,
  pendingFiles,
  clearPendingFiles,
  setIsUploadingFiles,
  setUploadError,
  replyingToMessage,
  setReplyingToMessage,
  onAutoScroll,
}: UseGroupChatOptions) => {
  const socket = useRealtimeStore((state) => state.socket);
  const conversations = useMessageStore((state) => state.conversations);
  const selectedGroupId = useMessageStore((state) => state.selectedGroupId);
  const messagesByGroupId = useMessageStore((state) => state.messagesByGroupId);
  const hasMoreByGroupId = useMessageStore((state) => state.hasMoreByGroupId);
  const loadingOlderByGroupId = useMessageStore((state) => state.loadingOlderByGroupId);
  const groupTypingByConvId = useMessageStore((state) => state.groupTypingByConvId);

  const setConversations = useMessageStore((state) => state.setConversations);
  const upsertConversation = useMessageStore((state) => state.upsertConversation);
  const updateGroupConversation = useMessageStore((state) => state.updateGroupConversation);
  const removeGroupConversation = useMessageStore((state) => state.removeGroupConversation);
  const setSelectedGroupId = useMessageStore((state) => state.setSelectedGroupId);
  const setGroupMessages = useMessageStore((state) => state.setGroupMessages);
  const appendGroupMessage = useMessageStore((state) => state.appendGroupMessage);
  const prependOlderGroupMessages = useMessageStore((state) => state.prependOlderGroupMessages);
  const setLoadingOlderGroup = useMessageStore((state) => state.setLoadingOlderGroup);
  const resetGroupUnread = useMessageStore((state) => state.resetGroupUnread);
  const setGroupUserTyping = useMessageStore((state) => state.setGroupUserTyping);
  const updateGroupMessageReactions = useMessageStore((state) => state.updateGroupMessageReactions);
  const markGroupMessageUnsent = useMessageStore((state) => state.markGroupMessageUnsent);

  const location = useLocation();
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const isFetchingGroupRef = useRef(false);
  const handledQueryGroupRef = useRef<string | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remoteGroupTypingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const activeGroup = useMemo<ConversationItem | null>(
    () =>
      selectedGroupId
        ? conversations.find((c) => c.type === 'group' && c._id === selectedGroupId) || null
        : null,
    [conversations, selectedGroupId]
  );

  const groupMessages = useMemo<Message[]>(
    () => (selectedGroupId ? messagesByGroupId[selectedGroupId] || [] : []),
    [selectedGroupId, messagesByGroupId]
  );

  const hasMoreGroupMessages = selectedGroupId ? (hasMoreByGroupId[selectedGroupId] ?? true) : true;
  const isLoadingOlderGroup = selectedGroupId
    ? Boolean(loadingOlderByGroupId[selectedGroupId])
    : false;
  const groupTypingNames = useMemo<string[]>(() => {
    if (!selectedGroupId) return [];
    return Object.values(groupTypingByConvId[selectedGroupId] || {});
  }, [selectedGroupId, groupTypingByConvId]);

  const fetchUnifiedConversations = useCallback(async () => {
    if (!currentUser) return;
    setIsLoadingConversations(true);
    try {
      const res = await api.get('/api/conversations');
      setConversations(res.data?.data || []);
    } catch (err) {
      console.error('Failed to fetch conversations:', err);
    } finally {
      setIsLoadingConversations(false);
    }
  }, [currentUser, setConversations]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void fetchUnifiedConversations();
      }
    });
    return () => {
      active = false;
    };
  }, [fetchUnifiedConversations]);

  // Listen for group typing indicators
  useEffect(() => {
    if (!socket) return;

    const handleGroupTyping = (data: {
      conversationId?: string;
      senderId?: string;
      senderName?: string;
    }) => {
      if (!data?.conversationId || !data?.senderId) return;
      const key = `${data.conversationId}:${data.senderId}`;
      setGroupUserTyping(data.conversationId, data.senderId, data.senderName || 'Ai đó');
      if (remoteGroupTypingTimers.current[key]) clearTimeout(remoteGroupTypingTimers.current[key]);
      remoteGroupTypingTimers.current[key] = setTimeout(() => {
        setGroupUserTyping(data.conversationId!, data.senderId!, null);
        delete remoteGroupTypingTimers.current[key];
      }, 4500);
    };

    const handleGroupStopTyping = (data: { conversationId?: string; senderId?: string }) => {
      if (!data?.conversationId || !data?.senderId) return;
      const key = `${data.conversationId}:${data.senderId}`;
      if (remoteGroupTypingTimers.current[key]) {
        clearTimeout(remoteGroupTypingTimers.current[key]);
        delete remoteGroupTypingTimers.current[key];
      }
      setGroupUserTyping(data.conversationId, data.senderId, null);
    };

    socket.on('group_user_typing', handleGroupTyping);
    socket.on('group_user_stop_typing', handleGroupStopTyping);
    return () => {
      socket.off('group_user_typing', handleGroupTyping);
      socket.off('group_user_stop_typing', handleGroupStopTyping);
      Object.values(remoteGroupTypingTimers.current).forEach(clearTimeout);
      remoteGroupTypingTimers.current = {};
    };
  }, [socket, setGroupUserTyping]);

  const markGroupRead = useCallback(
    async (groupId: string) => {
      resetGroupUnread(groupId);
      try {
        await api.patch(`/api/conversations/${groupId}/read`);
      } catch (err) {
        console.error('Failed to mark group read:', err);
      }
    },
    [resetGroupUnread]
  );

  const selectGroup = useCallback(
    async (groupId: string) => {
      setReplyingToMessage(null);
      setSelectedGroupId(groupId);
      window.history.pushState({}, '', `/message?group=${encodeURIComponent(groupId)}`);
      void markGroupRead(groupId);

      const store = useMessageStore.getState();
      const hydrated = Object.prototype.hasOwnProperty.call(store.hasMoreByGroupId, groupId);
      if (hydrated && (store.messagesByGroupId[groupId] || []).length > 0) {
        onAutoScroll(false);
        return;
      }

      try {
        isFetchingGroupRef.current = true;
        setLoadingOlderGroup(groupId, false);
        const res = await api.get(`/api/conversations/${groupId}/messages?limit=${PAGE_SIZE}`);
        setGroupMessages(
          groupId,
          res.data?.data || [],
          res.data?.pagination?.nextCursor || null,
          Boolean(res.data?.pagination?.hasMore)
        );
        onAutoScroll(false);
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Không thể tải tin nhắn nhóm.'));
      } finally {
        isFetchingGroupRef.current = false;
      }
    },
    [
      setReplyingToMessage,
      setSelectedGroupId,
      markGroupRead,
      setLoadingOlderGroup,
      setGroupMessages,
      onAutoScroll,
    ]
  );

  // Auto-open group when navigating from Home Contacts via /message?group=<id>
  useEffect(() => {
    const queryGroupId = new URLSearchParams(location.search).get('group');
    if (!queryGroupId) {
      handledQueryGroupRef.current = null;
      return;
    }
    if (handledQueryGroupRef.current === queryGroupId) return;
    const exists = conversations.some((c) => c.type === 'group' && c._id === queryGroupId);
    if (!exists) return;

    handledQueryGroupRef.current = queryGroupId;
    queueMicrotask(() => {
      void selectGroup(queryGroupId);
    });
  }, [location.search, conversations, selectGroup]);

  const loadOlderGroupMessages = useCallback(
    async (container: HTMLDivElement | null) => {
      if (!selectedGroupId || isFetchingGroupRef.current) return;
      const store = useMessageStore.getState();
      const nextCursor = store.nextCursorByGroupId[selectedGroupId];
      const canLoad = store.hasMoreByGroupId[selectedGroupId] ?? true;
      if (!nextCursor || !canLoad || !container) return;

      try {
        isFetchingGroupRef.current = true;
        setLoadingOlderGroup(selectedGroupId, true);
        const prevHeight = container.scrollHeight;
        const prevTop = container.scrollTop;

        const res = await api.get(
          `/api/conversations/${selectedGroupId}/messages?limit=${PAGE_SIZE}&before=${nextCursor}`
        );
        const older: Message[] = res.data?.data || [];
        prependOlderGroupMessages(
          selectedGroupId,
          older,
          res.data?.pagination?.nextCursor || null,
          Boolean(res.data?.pagination?.hasMore) && older.length > 0
        );

        requestAnimationFrame(() => {
          container.scrollTop = container.scrollHeight - prevHeight + prevTop;
        });
      } catch (err) {
        console.error('Failed to load older group messages:', err);
      } finally {
        setLoadingOlderGroup(selectedGroupId, false);
        isFetchingGroupRef.current = false;
      }
    },
    [selectedGroupId, setLoadingOlderGroup, prependOlderGroupMessages]
  );

  const emitGroupTyping = useCallback(
    (nextText: string) => {
      if (!socket || !selectedGroupId || !currentUser) return;
      if (!nextText.trim()) {
        socket.emit('group_stop_typing', { conversationId: selectedGroupId });
        return;
      }
      socket.emit('group_typing', {
        conversationId: selectedGroupId,
        senderName: currentUser.fullname,
      });
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      typingTimerRef.current = setTimeout(() => {
        socket.emit('group_stop_typing', { conversationId: selectedGroupId });
      }, 2500);
    },
    [socket, selectedGroupId, currentUser]
  );

  const sendGroupMessage = useCallback(
    async (text: string, clearText: () => void, linkPreview?: MessageLinkPreview | null) => {
      if (!selectedGroupId || (!text.trim() && pendingFiles.length === 0)) return;
      setUploadError(null);
      let uploadedAttachments: MessageAttachment[] = [];

      if (pendingFiles.length > 0) {
        setIsUploadingFiles(true);
        try {
          const formData = new FormData();
          pendingFiles.forEach((item) => formData.append('files', item.file));
          const uploadRes = await api.post('/api/uploads/chat', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          uploadedAttachments = uploadRes.data.attachments || [];
        } catch (err) {
          setUploadError(getApiErrorMessage(err, 'Tải tệp lên thất bại.'));
          setIsUploadingFiles(false);
          return;
        }
      }

      try {
        const res = await api.post(`/api/conversations/${selectedGroupId}/messages`, {
          content: text.trim(),
          attachments: uploadedAttachments,
          messageType: uploadedAttachments.length > 0 ? 'media' : 'text',
          ...(replyingToMessage?._id ? { replyTo: replyingToMessage._id } : {}),
          ...(linkPreview ? { linkPreview } : {}),
        });
        appendGroupMessage(selectedGroupId, res.data.data, true);
        clearText();
        setReplyingToMessage(null);
        clearPendingFiles();
        socket?.emit('group_stop_typing', { conversationId: selectedGroupId });
        onAutoScroll(true);
      } catch (err) {
        setUploadError(getApiErrorMessage(err, 'Gửi tin nhắn nhóm thất bại.'));
      } finally {
        setIsUploadingFiles(false);
      }
    },
    [
      selectedGroupId,
      pendingFiles,
      setUploadError,
      setIsUploadingFiles,
      replyingToMessage,
      appendGroupMessage,
      setReplyingToMessage,
      clearPendingFiles,
      socket,
      onAutoScroll,
    ]
  );

  const reactGroupMessage = useCallback(
    async (messageId: string, emoji: string) => {
      if (!selectedGroupId) return;
      try {
        const res = await api.put(`/api/messages/${messageId}/react`, { emoji });
        updateGroupMessageReactions(selectedGroupId, messageId, res.data?.data?.reactions || []);
      } catch (err) {
        console.error('Group react failed:', err);
      }
    },
    [selectedGroupId, updateGroupMessageReactions]
  );

  const unsendGroupMessage = useCallback(
    async (messageId: string) => {
      if (!selectedGroupId) return;
      try {
        await api.delete(`/api/messages/${messageId}`);
        markGroupMessageUnsent(selectedGroupId, messageId);
      } catch (err) {
        console.error('Group unsend failed:', err);
      }
    },
    [selectedGroupId, markGroupMessageUnsent]
  );

  const createGroup = useCallback(
    async (name: string, participantIds: string[]) => {
      const res = await api.post('/api/conversations/group', { name, participantIds });
      const created: ConversationItem = res.data.data;
      upsertConversation(created);
      toast.success(`Đã tạo nhóm "${created.name}"!`);
      await selectGroup(created._id);
    },
    [upsertConversation, selectGroup]
  );

  const renameGroup = useCallback(
    async (groupId: string, name: string) => {
      const res = await api.patch(`/api/conversations/${groupId}`, { name });
      updateGroupConversation(groupId, res.data.data);
      toast.success('Đã cập nhật tên nhóm!');
    },
    [updateGroupConversation]
  );

  const addMembersToGroup = useCallback(
    async (groupId: string, memberIds: string[]) => {
      const res = await api.post(`/api/conversations/${groupId}/members`, { memberIds });
      updateGroupConversation(groupId, res.data.data);
      toast.success('Đã thêm thành viên vào nhóm!');
    },
    [updateGroupConversation]
  );

  const removeOrLeaveGroup = useCallback(
    async (groupId: string, memberId: string, isSelf: boolean) => {
      const res = await api.delete(`/api/conversations/${groupId}/members/${memberId}`);
      if (isSelf || res.data?.data?.deleted) {
        removeGroupConversation(groupId);
        toast.info('Bạn đã rời khỏi nhóm.');
      } else {
        updateGroupConversation(groupId, res.data.data);
        toast.info('Đã xóa thành viên khỏi nhóm.');
      }
    },
    [removeGroupConversation, updateGroupConversation]
  );

  return {
    conversations,
    isLoadingConversations,
    selectedGroupId,
    activeGroup,
    groupMessages,
    hasMoreGroupMessages,
    isLoadingOlderGroup,
    groupTypingNames,
    selectGroup,
    loadOlderGroupMessages,
    emitGroupTyping,
    sendGroupMessage,
    reactGroupMessage,
    unsendGroupMessage,
    createGroup,
    renameGroup,
    addMembersToGroup,
    removeOrLeaveGroup,
  };
};
