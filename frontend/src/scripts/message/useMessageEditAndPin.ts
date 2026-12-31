import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import { Message } from '../../types/message';
import { useMessageStore } from '../../stores/messageStore';
import { toast } from '../../stores/toastStore';
import { getApiErrorMessage } from '../../utils/errorUtils';

interface UseMessageEditAndPinOptions {
  isGroupMode: boolean;
  targetId: string | null;
  setInputText: (text: string) => void;
  setReplyingToMessage: (msg: Message | null) => void;
}

export const useMessageEditAndPin = ({
  isGroupMode,
  targetId,
  setInputText,
  setReplyingToMessage,
}: UseMessageEditAndPinOptions) => {
  const scopeKey = targetId ? `${isGroupMode ? 'group' : 'direct'}:${targetId}` : null;
  const pinnedByScope = useMessageStore((state) => state.pinnedByScope);
  const setPinnedMessages = useMessageStore((state) => state.setPinnedMessages);
  const updateMessageContent = useMessageStore((state) => state.updateMessageContent);
  const updateGroupMessageContent = useMessageStore((state) => state.updateGroupMessageContent);

  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [prevScopeKey, setPrevScopeKey] = useState<string | null>(scopeKey);

  // Clear editing state cleanly when switching conversations (React 19 render-time adjustment)
  if (prevScopeKey !== scopeKey) {
    setPrevScopeKey(scopeKey);
    if (editingMessage) {
      setEditingMessage(null);
    }
  }

  const pinnedMessages = useMemo(
    () => (scopeKey ? pinnedByScope[scopeKey] || [] : []),
    [scopeKey, pinnedByScope]
  );

  const pinnedIdSet = useMemo(
    () => new Set(pinnedMessages.map((m) => m._id).filter(Boolean) as string[]),
    [pinnedMessages]
  );

  useEffect(() => {
    if (!targetId || !scopeKey) return;
    let cancelled = false;
    const url = isGroupMode
      ? `/api/conversations/${encodeURIComponent(targetId)}/pinned`
      : `/api/messages/pinned/${encodeURIComponent(targetId)}`;

    void api
      .get(url)
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.data)) {
          setPinnedMessages(scopeKey, res.data.data);
        }
      })
      .catch(() => {
        // Non-blocking
      });

    return () => {
      cancelled = true;
    };
  }, [isGroupMode, targetId, scopeKey, setPinnedMessages]);

  const startEditingMessage = useCallback(
    (msg: Message) => {
      if (!msg._id || msg.isDeleted || msg.messageType !== 'text') return;
      setReplyingToMessage(null);
      setEditingMessage(msg);
      setInputText(msg.content || '');
    },
    [setInputText, setReplyingToMessage]
  );

  const cancelEditingMessage = useCallback(() => {
    setEditingMessage(null);
    setInputText('');
  }, [setInputText]);

  const submitEditedMessage = useCallback(
    async (rawContent: string) => {
      if (!editingMessage?._id || !targetId) return;
      const trimmed = rawContent.trim();
      if (!trimmed) {
        toast.warning('Nội dung tin nhắn không được để trống.');
        return;
      }
      if (trimmed === (editingMessage.content || '').trim()) {
        setEditingMessage(null);
        setInputText('');
        return;
      }
      try {
        const res = await api.patch(`/api/messages/${editingMessage._id}`, { content: trimmed });
        const editedAt = res.data?.data?.editedAt || new Date().toISOString();
        if (isGroupMode) {
          updateGroupMessageContent(targetId, editingMessage._id, trimmed, editedAt);
        } else {
          updateMessageContent(targetId, editingMessage._id, trimmed, editedAt);
        }
        setEditingMessage(null);
        setInputText('');
        toast.success('Đã chỉnh sửa tin nhắn.');
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Không thể chỉnh sửa tin nhắn này.'));
      }
    },
    [
      editingMessage,
      targetId,
      isGroupMode,
      updateGroupMessageContent,
      updateMessageContent,
      setInputText,
    ]
  );

  const handleTogglePinMessage = useCallback(
    async (msg: Message) => {
      if (!msg._id || !targetId || !scopeKey) return;
      const isCurrentlyPinned = pinnedIdSet.has(msg._id);
      try {
        const url = isGroupMode
          ? `/api/conversations/${encodeURIComponent(targetId)}/pin/${encodeURIComponent(msg._id)}`
          : `/api/messages/${encodeURIComponent(msg._id)}/pin`;
        const res = isCurrentlyPinned ? await api.delete(url) : await api.post(url);
        if (Array.isArray(res.data?.data)) {
          setPinnedMessages(scopeKey, res.data.data);
        }
        toast.success(isCurrentlyPinned ? 'Đã bỏ ghim tin nhắn.' : 'Đã ghim tin nhắn.');
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Không thể cập nhật tin nhắn ghim.'));
      }
    },
    [targetId, scopeKey, isGroupMode, pinnedIdSet, setPinnedMessages]
  );

  const handleUnpinById = useCallback(
    async (messageId: string) => {
      if (!messageId || !targetId || !scopeKey) return;
      try {
        const url = isGroupMode
          ? `/api/conversations/${encodeURIComponent(targetId)}/pin/${encodeURIComponent(messageId)}`
          : `/api/messages/${encodeURIComponent(messageId)}/pin`;
        const res = await api.delete(url);
        if (Array.isArray(res.data?.data)) {
          setPinnedMessages(scopeKey, res.data.data);
        }
        toast.success('Đã bỏ ghim tin nhắn.');
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Không thể bỏ ghim tin nhắn.'));
      }
    },
    [targetId, scopeKey, isGroupMode, setPinnedMessages]
  );

  return {
    editingMessage,
    startEditingMessage,
    cancelEditingMessage,
    submitEditedMessage,
    pinnedMessages,
    pinnedIdSet,
    handleTogglePinMessage,
    handleUnpinById,
  };
};
