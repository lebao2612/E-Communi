const { Server } = require('socket.io');
const { ExpressPeerServer } = require('peer');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const VALID_CALL_TYPES = new Set(['audio', 'video']);
const CALL_TIMEOUT_MS = 40000; // 40 seconds timeout for unanswered calls (Task 3.3)
const Notification = require('../models/Notification');
const Message = require('../models/Message');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const { attachRedisAdapter } = require('../config/redisAdapter');
const logger = require('../utils/logger');
let ioInstance = null;
let realtimeAdapterMode = 'memory';
let closeAdapterFn = async () => {};

const formatCallDuration = (durationMs) => {
    const totalSeconds = Math.max(1, Math.round(Math.max(0, Number(durationMs) || 0) / 1000));
    if (totalSeconds < 60) {
        return `${totalSeconds} giây`;
    }
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return minutes > 0 ? `${hours} giờ ${minutes} phút` : `${hours} giờ`;
    }
    return seconds > 0 ? `${minutes} phút ${seconds} giây` : `${minutes} phút`;
};

const buildCallHistoryLabel = ({ type, outcome, durationMs = 0 }) => {
    const isVideo = type === 'video';
    const icon = isVideo ? '📹' : '📞';
    const callName = isVideo ? 'Cuộc gọi video' : 'Cuộc gọi thoại';

    switch (outcome) {
        case 'completed':
            return `${icon} ${callName} đã kết thúc • ${formatCallDuration(durationMs)}`;
        case 'rejected':
            return `${icon} ${callName} bị từ chối`;
        case 'cancelled':
            return `${icon} ${callName} đã bị hủy`;
        case 'missed':
        default:
            return `${icon} ${callName} nhỡ`;
    }
};

const isValidObjectId = (value) => {
    if (typeof value !== 'string') return false;
    return mongoose.Types.ObjectId.isValid(value);
};

const emitPayloadError = (socket, event, reason) => {
    socket.emit('payload_error', { event, reason });
    logger.warn({ event, reason }, 'Invalid socket payload');
};

const extractSocketToken = (socket) => {
    const authToken = socket.handshake?.auth?.token;
    if (authToken) {
        return String(authToken).replace(/^Bearer\s+/i, '').trim();
    }

    const authHeader = socket.handshake?.headers?.authorization;
    if (authHeader) {
        return String(authHeader).replace(/^Bearer\s+/i, '').trim();
    }

    return null;
};

const initRealtimeServices = async ({ app, server, allowedOrigins }) => {
    // Mount PeerJS server under /peerjs for WebRTC peer signaling.
    const peerServer = ExpressPeerServer(server, {
        debug: true,
        path: '/'
    });
    app.use('/peerjs', peerServer);

    ioInstance = new Server(server, {
        cors: {
            origin: allowedOrigins,
            methods: ['GET', 'POST'],
            credentials: true,
        }
    });
    const io = ioInstance;

    const adapterResult = await attachRedisAdapter(io);
    realtimeAdapterMode = adapterResult.mode;
    closeAdapterFn = adapterResult.close;

    // Presence tracking: userId -> Set(socketId)
    const onlineUsers = new Map();

    // Pending ringing calls tracking: `${callerId}_${receiverId}` -> { timeoutId, callerId, receiverId, type }
    const pendingCalls = new Map();

    // Active connected calls tracking: canonical sorted `${idA}_${idB}` -> { callerId, receiverId, type, startedAt }
    const activeCalls = new Map();

    const getActiveCallKey = (userA, userB) => [String(userA), String(userB)].sort().join('_');

    const takeActiveCall = (userA, userB) => {
        const key = getActiveCallKey(userA, userB);
        const existing = activeCalls.get(key);
        if (existing) {
            activeCalls.delete(key);
        }
        return existing || null;
    };

    const clearPendingCall = (callerId, receiverId) => {
        const key = `${callerId}_${receiverId}`;
        const existing = pendingCalls.get(key);
        if (existing) {
            clearTimeout(existing.timeoutId);
            pendingCalls.delete(key);
        }
        return existing || null;
    };

    const persistCallSystemMessage = async ({ callerId, receiverId, type, outcome, durationMs = 0, notifyMissed = false }) => {
        try {
            if (notifyMissed) {
                const notification = new Notification({
                    recipient: receiverId,
                    sender: callerId,
                    type: 'missed_call',
                });
                await notification.save();
                await notification.populate('sender', 'username fullname avatar');
                io.to(receiverId).emit('new_notification', notification);
            }

            const content = buildCallHistoryLabel({ type, outcome, durationMs });
            const systemMsg = await Message.create({
                user1: callerId,
                user2: receiverId,
                content,
                messageType: 'system',
            });
            io.to(callerId).emit('receiveMessage', systemMsg);
            io.to(receiverId).emit('receiveMessage', systemMsg);
        } catch (err) {
            logger.error({ outcome, err: err.message }, 'Failed to persist call history');
        }
    };

    const handleMissedCallTimeout = async ({ callerId, receiverId, type }) => {
        const key = `${callerId}_${receiverId}`;
        pendingCalls.delete(key);

        io.to(callerId).emit('call_missed', {
            callerId,
            receiverId,
            type,
            reason: 'timeout',
        });
        io.to(receiverId).emit('call_missed', {
            callerId,
            receiverId,
            type,
            reason: 'timeout',
        });

        await persistCallSystemMessage({
            callerId,
            receiverId,
            type,
            outcome: 'missed',
            notifyMissed: true,
        });

        logger.info({ callerId, receiverId }, 'Call timed out (40s)');
    };

    io.use((socket, next) => {
        const token = extractSocketToken(socket);

        if (!token) {
            return next(new Error('Authentication error: token missing'));
        }

        jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, payload) => {
            if (err || !payload?.userId) {
                return next(new Error('Authentication error: invalid token'));
            }

            socket.userId = String(payload.userId);
            next();
        });
    });

    io.on('connection', (socket) => {
        logger.debug({ socketId: socket.id, userId: socket.userId }, 'Socket connected');
        socket.join(socket.userId);

        // Presence: Add user to online tracking
        if (!onlineUsers.has(socket.userId)) {
            onlineUsers.set(socket.userId, new Set());
        }
        const userSockets = onlineUsers.get(socket.userId);
        const wasOffline = userSockets.size === 0;
        userSockets.add(socket.id);

        // If user was offline, broadcast user_online
        if (wasOffline) {
            io.emit('user_online', { userId: socket.userId });
            logger.debug({ userId: socket.userId }, 'User online');
        }

        // Send current online users list to new connection
        socket.emit('online_users', Array.from(onlineUsers.keys()));

        socket.on('join', () => {
            // Keep backward compatibility with existing FE flow.
            socket.join(socket.userId);
        });

        socket.on('sendMessage', (message) => {
            const { receiverId } = message;
            if (!isValidObjectId(receiverId)) {
                emitPayloadError(socket, 'sendMessage', 'receiverId is invalid');
                return;
            }

            io.to(receiverId).emit('receiveMessage', message);
            logger.debug({ receiverId }, 'Socket message relayed');
        });

        // Typing Indicator (Task 3.2)
        socket.typingTargets = new Set();

        socket.on('typing', (data) => {
            const receiverId = data?.receiverId;
            if (!isValidObjectId(receiverId) || receiverId === socket.userId) return;
            socket.typingTargets.add(receiverId);
            io.to(receiverId).emit('user_typing', { senderId: socket.userId });
        });

        socket.on('stop_typing', (data) => {
            const receiverId = data?.receiverId;
            if (!isValidObjectId(receiverId)) return;
            socket.typingTargets.delete(receiverId);
            io.to(receiverId).emit('user_stop_typing', { senderId: socket.userId });
        });

        socket.on('group_typing', async (data) => {
            const conversationId = data?.conversationId;
            if (!isValidObjectId(conversationId)) return;
            try {
                const conv = await Conversation.findById(conversationId).select('participants').lean();
                if (!conv || !conv.participants.some((p) => String(p) === socket.userId)) return;
                conv.participants.forEach((pid) => {
                    if (String(pid) !== socket.userId) {
                        io.to(String(pid)).emit('group_user_typing', {
                            conversationId,
                            senderId: socket.userId,
                            senderName: data?.senderName || '',
                        });
                    }
                });
            } catch (err) {
                logger.warn({ err: err.message }, 'Failed to relay group_typing');
            }
        });

        socket.on('group_stop_typing', async (data) => {
            const conversationId = data?.conversationId;
            if (!isValidObjectId(conversationId)) return;
            try {
                const conv = await Conversation.findById(conversationId).select('participants').lean();
                if (!conv) return;
                conv.participants.forEach((pid) => {
                    if (String(pid) !== socket.userId) {
                        io.to(String(pid)).emit('group_user_stop_typing', {
                            conversationId,
                            senderId: socket.userId,
                        });
                    }
                });
            } catch (err) {
                logger.warn({ err: err.message }, 'Failed to relay group_stop_typing');
            }
        });

        socket.on('request_call', async (data) => {
            const receiverId = data?.receiverId;
            const type = data?.type;

            if (!isValidObjectId(receiverId)) {
                emitPayloadError(socket, 'request_call', 'receiverId is invalid');
                return;
            }

            if (receiverId === socket.userId) {
                emitPayloadError(socket, 'request_call', 'cannot call yourself');
                return;
            }

            if (!VALID_CALL_TYPES.has(type)) {
                emitPayloadError(socket, 'request_call', 'type must be audio or video');
                return;
            }

            // Kiểm tra trạng thái chặn 2 chiều trước khi cho gọi
            try {
                const isBlocked = await User.exists({
                    _id: socket.userId,
                    $or: [{ blockedUsers: receiverId }, { blockedBy: receiverId }],
                });
                if (isBlocked) {
                    socket.emit('call_unavailable', {
                        receiverId,
                        reason: 'blocked',
                        message: 'Không thể thực hiện cuộc gọi vì hai tài khoản đang chặn nhau.',
                    });
                    return;
                }
            } catch (err) {
                logger.warn({ err: err.message }, 'Failed to check block status for call');
            }

            // Kiểm tra người nhận có đang online trên bất kỳ server instance nào không (hỗ trợ cả Redis Adapter)
            try {
                const receiverSockets = await io.in(receiverId).fetchSockets();
                if (!receiverSockets || receiverSockets.length === 0) {
                    socket.emit('call_unavailable', {
                        receiverId,
                        reason: 'offline',
                        message: 'Người dùng hiện không trực tuyến.',
                    });
                    return;
                }
            } catch (err) {
                logger.warn({ err: err.message }, 'Failed to check receiver sockets');
            }

            const payload = {
                ...data,
                receiverId,
                type,
                callerId: socket.userId,
            };

            // Reset any existing pending timeout for this caller-receiver pair
            clearPendingCall(socket.userId, receiverId);
            const timeoutId = setTimeout(() => {
                void handleMissedCallTimeout({
                    callerId: socket.userId,
                    receiverId,
                    type,
                });
            }, CALL_TIMEOUT_MS);

            pendingCalls.set(`${socket.userId}_${receiverId}`, {
                timeoutId,
                callerId: socket.userId,
                receiverId,
                type,
            });

            io.to(payload.receiverId).emit('incoming_call', payload);
            logger.info({ callerId: payload.callerId, receiverId: payload.receiverId, type }, 'Call requested');
        });

        socket.on('accept_call', (data) => {
            const callerId = data?.callerId;
            if (!isValidObjectId(callerId)) {
                emitPayloadError(socket, 'accept_call', 'callerId is invalid');
                return;
            }

            const pending = clearPendingCall(callerId, socket.userId);
            const callType = pending?.type || (VALID_CALL_TYPES.has(data?.type) ? data.type : 'audio');

            // Ghi nhận thời điểm cuộc gọi bắt đầu kết nối để tính thời lượng khi kết thúc
            activeCalls.set(getActiveCallKey(callerId, socket.userId), {
                callerId,
                receiverId: socket.userId,
                type: callType,
                startedAt: Date.now(),
            });

            const payload = {
                ...data,
                callerId,
                receiverId: socket.userId,
                type: callType,
            };

            io.to(callerId).emit('call_accepted', payload);
            logger.info({ callerId, receiverId: payload.receiverId }, 'Call accepted');
        });

        socket.on('reject_call', (data) => {
            const callerId = data?.callerId;
            if (!isValidObjectId(callerId)) {
                emitPayloadError(socket, 'reject_call', 'callerId is invalid');
                return;
            }

            const pending = clearPendingCall(callerId, socket.userId);

            const payload = {
                ...data,
                callerId,
                receiverId: socket.userId,
            };

            io.to(callerId).emit('call_rejected', payload);
            logger.info({ callerId, receiverId: payload.receiverId }, 'Call rejected');

            if (pending) {
                void persistCallSystemMessage({
                    callerId: pending.callerId,
                    receiverId: pending.receiverId,
                    type: pending.type,
                    outcome: 'rejected',
                });
            }
        });

        socket.on('end_call', (data) => {
            const toUserId = data?.toUserId;
            if (!isValidObjectId(toUserId)) {
                emitPayloadError(socket, 'end_call', 'toUserId is invalid');
                return;
            }

            const activeCall = takeActiveCall(socket.userId, toUserId);
            const pendingByMe = clearPendingCall(socket.userId, toUserId);
            const pendingByOther = clearPendingCall(toUserId, socket.userId);

            io.to(toUserId).emit('call_ended', { by: socket.userId });
            logger.info({ toUserId, by: socket.userId }, 'Call ended');

            if (activeCall) {
                const durationMs = Date.now() - activeCall.startedAt;
                void persistCallSystemMessage({
                    callerId: activeCall.callerId,
                    receiverId: activeCall.receiverId,
                    type: activeCall.type,
                    outcome: 'completed',
                    durationMs,
                });
            } else if (pendingByMe) {
                // Người gọi bấm hủy trước khi đối phương kịp bắt máy
                void persistCallSystemMessage({
                    callerId: pendingByMe.callerId,
                    receiverId: pendingByMe.receiverId,
                    type: pendingByMe.type,
                    outcome: 'cancelled',
                    notifyMissed: true,
                });
            } else if (pendingByOther) {
                void persistCallSystemMessage({
                    callerId: pendingByOther.callerId,
                    receiverId: pendingByOther.receiverId,
                    type: pendingByOther.type,
                    outcome: 'rejected',
                });
            }
        });

        // Screen Sharing signaling (Task 3.4)
        socket.on('screen_share_started', (data) => {
            const toUserId = data?.toUserId;
            if (!isValidObjectId(toUserId)) return;
            io.to(toUserId).emit('partner_screen_share_started', { by: socket.userId });
        });

        socket.on('screen_share_stopped', (data) => {
            const toUserId = data?.toUserId;
            if (!isValidObjectId(toUserId)) return;
            io.to(toUserId).emit('partner_screen_share_stopped', { by: socket.userId });
        });

        socket.on('disconnect', () => {
            logger.debug({ socketId: socket.id, userId: socket.userId }, 'Socket disconnected');

            // Clear any active typing indicators for this socket
            if (socket.typingTargets && socket.typingTargets.size > 0) {
                socket.typingTargets.forEach((targetId) => {
                    io.to(targetId).emit('user_stop_typing', { senderId: socket.userId });
                });
                socket.typingTargets.clear();
            }

            // Cancel any ringing calls initiated by this disconnected user & persist history
            for (const [key, callInfo] of pendingCalls.entries()) {
                if (callInfo.callerId === socket.userId) {
                    clearTimeout(callInfo.timeoutId);
                    pendingCalls.delete(key);
                    io.to(callInfo.receiverId).emit('call_ended', { by: socket.userId });
                    void persistCallSystemMessage({
                        callerId: callInfo.callerId,
                        receiverId: callInfo.receiverId,
                        type: callInfo.type,
                        outcome: 'cancelled',
                        notifyMissed: true,
                    });
                }
            }

            // End any active connected calls involving this disconnected user & persist duration
            for (const [key, activeCall] of activeCalls.entries()) {
                if (activeCall.callerId === socket.userId || activeCall.receiverId === socket.userId) {
                    activeCalls.delete(key);
                    const partnerId =
                        activeCall.callerId === socket.userId ? activeCall.receiverId : activeCall.callerId;
                    io.to(partnerId).emit('call_ended', { by: socket.userId });
                    const durationMs = Date.now() - activeCall.startedAt;
                    void persistCallSystemMessage({
                        callerId: activeCall.callerId,
                        receiverId: activeCall.receiverId,
                        type: activeCall.type,
                        outcome: 'completed',
                        durationMs,
                    });
                }
            }

            // Presence: Remove socket from user's active set
            const userSockets = onlineUsers.get(socket.userId);
            if (userSockets) {
                userSockets.delete(socket.id);
                
                // If no more sockets, user is completely offline
                if (userSockets.size === 0) {
                    onlineUsers.delete(socket.userId);
                    io.emit('user_offline', { userId: socket.userId });
                    logger.debug({ userId: socket.userId }, 'User offline');
                }
            }
        });
    });

    return io;
};

const getIO = () => ioInstance;
const getRealtimeAdapterMode = () => realtimeAdapterMode;

const closeRealtimeServices = async () => {
    await closeAdapterFn();
    closeAdapterFn = async () => {};
    realtimeAdapterMode = 'memory';
};

module.exports = {
    initRealtimeServices,
    getIO,
    getRealtimeAdapterMode,
    closeRealtimeServices,
    formatCallDuration,
    buildCallHistoryLabel,
};
