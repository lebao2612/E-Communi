import { useRef, useEffect, useState, ChangeEvent, useMemo, useCallback, UIEvent } from 'react';
import { useParams } from "react-router-dom";
import api from "../api/axios";
import { User } from '../types/user';
import { Message, MessageAttachment } from '../types/message';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { useMessageStore } from '../stores/messageStore';
import { useRealtimeStore } from '../stores/realtimeStore';

const PAGE_SIZE = 20;
const MAX_CHAT_FILES = 5;
const MAX_CHAT_FILE_SIZE = 10 * 1024 * 1024; // 10MB for images/docs
const MAX_CHAT_VIDEO_SIZE = 25 * 1024 * 1024; // 25MB for video

export interface PendingChatFile {
    file: File;
    isImage: boolean;
    isVideo: boolean;
    previewUrl?: string;
}

export const useMessageLogic = () => {
    const navigate = useNavigate();


    const { userId: friendId } = useParams(); // sửa tên key cho đồng bộ
    const { user: currentUser } = useAuth(); // Retrieve global current user
    const socket = useRealtimeStore((state) => state.socket);

    const allUsers = useMessageStore((state) => state.allUsers);
    const selectedFriendId = useMessageStore((state) => state.selectedFriendId);
    const messagesByFriendId = useMessageStore((state) => state.messagesByFriendId);
    const hasMoreByFriendId = useMessageStore((state) => state.hasMoreByFriendId);
    const loadingOlderByFriendId = useMessageStore((state) => state.loadingOlderByFriendId);
    const typingByFriendId = useMessageStore((state) => state.typingByFriendId);
    const inputText = useMessageStore((state) => state.inputText);
    const friendSearch = useMessageStore((state) => state.friendSearch);
    const setAllUsers = useMessageStore((state) => state.setAllUsers);
    const setSelectedFriendId = useMessageStore((state) => state.setSelectedFriendId);
    const setInputText = useMessageStore((state) => state.setInputText);
    const setFriendSearch = useMessageStore((state) => state.setFriendSearch);
    const setConversation = useMessageStore((state) => state.setConversation);
    const appendMessage = useMessageStore((state) => state.appendMessage);
    const prependOlderMessages = useMessageStore((state) => state.prependOlderMessages);
    const setLoadingOlder = useMessageStore((state) => state.setLoadingOlder);
    const resetUnreadCount = useMessageStore((state) => state.resetUnreadCount);
    const setFriendTyping = useMessageStore((state) => state.setFriendTyping);

    const chatEndRef = useRef<HTMLDivElement | null>(null);
    const chatContainerRef = useRef<HTMLDivElement | null>(null);
    const isFetchingMessagesRef = useRef(false);
    const activeFriendIdRef = useRef<string | null>(null);
    const shouldAutoScrollRef = useRef(false);
    const scrollBehaviorRef = useRef<'auto' | 'smooth'>('smooth');

    const [pendingFiles, setPendingFiles] = useState<PendingChatFile[]>([]);
    const [isUploadingFiles, setIsUploadingFiles] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const typingStopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastTypingEmitRef = useRef<number>(0);
    const isCurrentlyTypingRef = useRef<boolean>(false);
    const remoteTypingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

    const userChoosen = useMemo(
        () => allUsers.find((user) => user._id === selectedFriendId),
        [allUsers, selectedFriendId]
    );
    const messages = useMemo(
        () => (selectedFriendId ? (messagesByFriendId[selectedFriendId] || []) : []),
        [selectedFriendId, messagesByFriendId]
    );
    const isLoadingOlderMessages = selectedFriendId ? Boolean(loadingOlderByFriendId[selectedFriendId]) : false;
    const hasMoreMessages = selectedFriendId ? (hasMoreByFriendId[selectedFriendId] ?? true) : true;
    const isFriendTyping = selectedFriendId ? Boolean(typingByFriendId[selectedFriendId]) : false;

    const emitStopTyping = useCallback((targetFriendId?: string | null) => {
        const receiverId = targetFriendId ?? activeFriendIdRef.current;
        if (typingStopTimerRef.current) {
            clearTimeout(typingStopTimerRef.current);
            typingStopTimerRef.current = null;
        }
        if (isCurrentlyTypingRef.current && socket && receiverId) {
            socket.emit('stop_typing', { receiverId });
        }
        isCurrentlyTypingRef.current = false;
    }, [socket]);

    const handleInputTextChange = useCallback((nextText: string) => {
        setInputText(nextText);

        const receiverId = activeFriendIdRef.current;
        if (!socket || !receiverId) return;

        if (!nextText.trim()) {
            emitStopTyping(receiverId);
            return;
        }

        const now = Date.now();
        if (!isCurrentlyTypingRef.current || now - lastTypingEmitRef.current > 1500) {
            socket.emit('typing', { receiverId });
            isCurrentlyTypingRef.current = true;
            lastTypingEmitRef.current = now;
        }

        if (typingStopTimerRef.current) {
            clearTimeout(typingStopTimerRef.current);
        }
        typingStopTimerRef.current = setTimeout(() => {
            emitStopTyping(receiverId);
        }, 2500);
    }, [socket, setInputText, emitStopTyping]);

    const scrollToBottom = useCallback((smooth = true) => {
        const container = chatContainerRef.current;
        if (!container) return;

        container.scrollTo({
            top: container.scrollHeight,
            behavior: smooth ? 'smooth' : 'auto'
        });
    }, []);

    const markConversationAsRead = useCallback(async (targetFriendId: string) => {
        if (!currentUser) return;

        resetUnreadCount(targetFriendId);

        try {
            console.log('Calling markConversationAsRead API for friendId:', targetFriendId);
            const response = await api.patch(`/api/messages/read/${targetFriendId}`);
            console.log('markConversationAsRead response:', response.data);
        } catch (error: any) {
            console.error('Error marking conversation as read:', error?.response?.data || error?.message || error);
        }
    }, [currentUser, resetUnreadCount]);


    const fetchMessages = useCallback(async (friendId: string, force = false) => {
        if (!currentUser) return;

        void markConversationAsRead(friendId);
        const storeState = useMessageStore.getState();
        const cachedMessages = storeState.messagesByFriendId[friendId] || [];
        const hasHydratedConversation = Object.prototype.hasOwnProperty.call(
            storeState.hasMoreByFriendId,
            friendId
        );

        if (!force && cachedMessages.length > 0 && hasHydratedConversation) {
            shouldAutoScrollRef.current = true;
            scrollBehaviorRef.current = 'auto';
            return;
        }

        try {
            isFetchingMessagesRef.current = true;
            setLoadingOlder(friendId, false);

            const res = await api.get(`/api/messages/${friendId}?limit=${PAGE_SIZE}`);
            const initialMessages: Message[] = res.data.data || [];
            const nextCursor = res.data?.pagination?.nextCursor || null;
            const hasMore = Boolean(res.data?.pagination?.hasMore);

            setConversation(friendId, initialMessages, nextCursor, hasMore);
            shouldAutoScrollRef.current = true;
            scrollBehaviorRef.current = 'auto';
        } catch (err) {
            console.error("Error fetching messages:", err);
        } finally {
            isFetchingMessagesRef.current = false;
        }
    }, [currentUser, markConversationAsRead, setConversation, setLoadingOlder]);

    const loadOlderMessages = useCallback(async () => {
        const activeFriendId = activeFriendIdRef.current;
        if (!currentUser || !activeFriendId) return;

        const nextCursor = useMessageStore.getState().nextCursorByFriendId[activeFriendId];
        const canLoadMore = useMessageStore.getState().hasMoreByFriendId[activeFriendId] ?? true;

        if (!nextCursor || isFetchingMessagesRef.current || !canLoadMore) return;

        const container = chatContainerRef.current;
        if (!container) return;

        try {
            isFetchingMessagesRef.current = true;
            setLoadingOlder(activeFriendId, true);

            const previousScrollHeight = container.scrollHeight;
            const previousScrollTop = container.scrollTop;

            const res = await api.get(
                `/api/messages/${activeFriendId}?limit=${PAGE_SIZE}&before=${nextCursor}`
            );

            const olderMessages: Message[] = res.data.data || [];
            const nextCursorValue = res.data?.pagination?.nextCursor || null;
            const hasMoreValue = Boolean(res.data?.pagination?.hasMore);

            if (olderMessages.length > 0) {
                prependOlderMessages(activeFriendId, olderMessages, nextCursorValue, hasMoreValue && olderMessages.length > 0);

                requestAnimationFrame(() => {
                    if (!chatContainerRef.current) return;
                    const newScrollHeight = chatContainerRef.current.scrollHeight;
                    chatContainerRef.current.scrollTop = (newScrollHeight - previousScrollHeight) + previousScrollTop;
                });
            } else {
                prependOlderMessages(activeFriendId, [], nextCursorValue, false);
            }
        } catch (err) {
            console.error("Error loading older messages:", err);
        } finally {
            setLoadingOlder(activeFriendId, false);
            isFetchingMessagesRef.current = false;
        }
    }, [currentUser, prependOlderMessages, setLoadingOlder]);

    const handleChatScroll = useCallback((e: UIEvent<HTMLDivElement>) => {
        const target = e.currentTarget;
        if (target.scrollTop <= 20) {
            loadOlderMessages();
        }
    }, [loadOlderMessages]);


    useEffect(() => {
        if (!currentUser || !socket) return;

        const handleReceiveMessage = (message: Message) => {
            const activeFriendId = activeFriendIdRef.current;
            const inCurrentConversation = Boolean(
                activeFriendId &&
                ((message.user1 === currentUser._id && message.user2 === activeFriendId) ||
                    (message.user2 === currentUser._id && message.user1 === activeFriendId))
            );

            if (inCurrentConversation) {
                shouldAutoScrollRef.current = true;
                scrollBehaviorRef.current = 'smooth';
            }
            if (message.user1) {
                setFriendTyping(message.user1, false);
            }
        };

        const handleUserTyping = (data: { senderId?: string }) => {
            const senderId = data?.senderId;
            if (!senderId) return;
            setFriendTyping(senderId, true);

            if (remoteTypingTimersRef.current[senderId]) {
                clearTimeout(remoteTypingTimersRef.current[senderId]);
            }
            // Safety fallback: auto-clear after 5s if stop_typing packet is lost
            remoteTypingTimersRef.current[senderId] = setTimeout(() => {
                setFriendTyping(senderId, false);
                delete remoteTypingTimersRef.current[senderId];
            }, 5000);
        };

        const handleUserStopTyping = (data: { senderId?: string }) => {
            const senderId = data?.senderId;
            if (!senderId) return;
            if (remoteTypingTimersRef.current[senderId]) {
                clearTimeout(remoteTypingTimersRef.current[senderId]);
                delete remoteTypingTimersRef.current[senderId];
            }
            setFriendTyping(senderId, false);
        };

        socket.on("receiveMessage", handleReceiveMessage);
        socket.on("user_typing", handleUserTyping);
        socket.on("user_stop_typing", handleUserStopTyping);

        return () => {
            socket.off("receiveMessage", handleReceiveMessage);
            socket.off("user_typing", handleUserTyping);
            socket.off("user_stop_typing", handleUserStopTyping);
            Object.values(remoteTypingTimersRef.current).forEach(clearTimeout);
            remoteTypingTimersRef.current = {};
        };
    }, [currentUser, socket, setFriendTyping]);

    // 📥 Fetch all users
    useEffect(() => {
        if (!currentUser) return;

        api.get('/api/users/')
            .then(response => {
                const users: User[] = response.data;
                setAllUsers(users.filter(u => u._id !== currentUser._id));
            })
            .catch(console.error);
    }, [currentUser, setAllUsers]);

    // ✅ Auto chọn friend từ URL
    useEffect(() => {
        if (!friendId || !currentUser || allUsers.length === 0) return;

        const found = allUsers.find(user => user._id === friendId);
        if (found) {
            setSelectedFriendId(found._id);
            fetchMessages(found._id);
        }
    }, [friendId, allUsers, currentUser, fetchMessages, setSelectedFriendId]);

    useEffect(() => {
        if (!currentUser) return;
        if (friendId) return;

        setSelectedFriendId(null);
        activeFriendIdRef.current = null;
    }, [friendId, currentUser, setSelectedFriendId]);


    const handleChooseFriend = (friend: User) => {
        if (activeFriendIdRef.current && activeFriendIdRef.current !== friend._id) {
            emitStopTyping(activeFriendIdRef.current);
        }
        window.history.pushState({}, "", `/message/${friend._id}`);
        shouldAutoScrollRef.current = true;
        scrollBehaviorRef.current = 'auto';
        setSelectedFriendId(friend._id);
        fetchMessages(friend._id);
    };

    const handleFileSelect = useCallback((files: FileList | null) => {
        if (!files || files.length === 0) return;
        setUploadError(null);

        const incoming = Array.from(files);
        const remainingSlots = MAX_CHAT_FILES - pendingFiles.length;
        if (remainingSlots <= 0) {
            setUploadError(`Chỉ có thể đính kèm tối đa ${MAX_CHAT_FILES} tệp mỗi tin nhắn.`);
            return;
        }

        const accepted: PendingChatFile[] = [];
        for (const file of incoming.slice(0, remainingSlots)) {
            const isImage = file.type.startsWith('image/');
            const isVideo = file.type.startsWith('video/');
            const maxAllowed = isVideo ? MAX_CHAT_VIDEO_SIZE : MAX_CHAT_FILE_SIZE;
            if (file.size > maxAllowed) {
                setUploadError(
                    isVideo
                        ? `Video "${file.name}" vượt quá giới hạn 25MB.`
                        : `Tệp "${file.name}" vượt quá giới hạn 10MB.`
                );
                continue;
            }
            accepted.push({
                file,
                isImage,
                isVideo,
                previewUrl: isImage || isVideo ? URL.createObjectURL(file) : undefined,
            });
        }

        if (accepted.length > 0) {
            setPendingFiles(prev => [...prev, ...accepted]);
        }
    }, [pendingFiles.length]);

    const handleRemovePendingFile = useCallback((index: number) => {
        setPendingFiles(prev => {
            const target = prev[index];
            if (target?.previewUrl) {
                URL.revokeObjectURL(target.previewUrl);
            }
            return prev.filter((_, i) => i !== index);
        });
        setUploadError(null);
    }, []);

    const clearPendingFiles = useCallback(() => {
        setPendingFiles(prev => {
            prev.forEach(item => {
                if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            });
            return [];
        });
        setUploadError(null);
    }, []);

    const handleSendMessage = async () => {
        if ((!inputText.trim() && pendingFiles.length === 0) || !userChoosen || !currentUser || isUploadingFiles) {
            return;
        }

        setUploadError(null);
        let uploadedAttachments: MessageAttachment[] = [];

        if (pendingFiles.length > 0) {
            setIsUploadingFiles(true);
            try {
                const formData = new FormData();
                pendingFiles.forEach(item => {
                    formData.append('files', item.file);
                });
                const uploadRes = await api.post('/api/uploads/chat', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                uploadedAttachments = uploadRes.data.attachments || [];
            } catch (err: any) {
                setUploadError(err?.response?.data?.error || err?.response?.data?.message || 'Tải tệp lên thất bại. Vui lòng thử lại.');
                setIsUploadingFiles(false);
                return;
            }
        }

        const newMessage: Message = {
            user1: currentUser._id,
            user2: userChoosen._id,
            content: inputText.trim(),
            attachments: uploadedAttachments,
            messageType: uploadedAttachments.length > 0 ? 'media' : 'text',
        };

        try {
            const res = await api.post('/api/messages/send', newMessage);
            const savedMessage = res.data.data;
            appendMessage(userChoosen._id, savedMessage);

            if (socket) {
                socket.emit("sendMessage", {
                    ...savedMessage,
                    receiverId: userChoosen._id,
                });
            }

            setInputText('');
            emitStopTyping(userChoosen._id);
            clearPendingFiles();
            shouldAutoScrollRef.current = true;
            scrollBehaviorRef.current = 'smooth';
        } catch (err: any) {
            setUploadError(err?.response?.data?.error || 'Gửi tin nhắn thất bại. Vui lòng thử lại.');
        } finally {
            setIsUploadingFiles(false);
        }
    };

    const handleSearchFriend = (e: ChangeEvent<HTMLInputElement>) => {
        setFriendSearch(e.target.value);
    };

    const handleAvaClick = (user: User) => {
        navigate(`/${user.username}`);
    }

    const filterFriends = allUsers.filter(friend =>
        friend.fullname.toLowerCase().includes(friendSearch.toLowerCase())
    );

    useEffect(() => {
        if (!shouldAutoScrollRef.current) return;

        requestAnimationFrame(() => {
            scrollToBottom(scrollBehaviorRef.current === 'smooth');
            shouldAutoScrollRef.current = false;
        });
    }, [messages, scrollToBottom]);

    useEffect(() => {
        activeFriendIdRef.current = selectedFriendId;
    }, [selectedFriendId]);

    return {
        currentUser,
        allUsers,
        messages,
        inputText,
        setInputText,
        userChoosen,
        friendSearch,
        isLoadingOlderMessages,
        hasMoreMessages,
        handleChooseFriend,
        handleSendMessage,
        handleSearchFriend,
        handleAvaClick,
        handleChatScroll,
        filterFriends,
        chatContainerRef,
        chatEndRef,
        pendingFiles,
        isUploadingFiles,
        uploadError,
        handleFileSelect,
        handleRemovePendingFile,
        isFriendTyping,
        handleInputTextChange,
    };
};
