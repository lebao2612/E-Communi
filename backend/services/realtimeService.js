const { Server } = require('socket.io');
const { ExpressPeerServer } = require('peer');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const VALID_CALL_TYPES = new Set(['audio', 'video']);
const CALL_TIMEOUT_MS = 40000; // 40 seconds timeout for unanswered calls (Task 3.3)
const Notification = require('../models/Notification');
const Message = require('../models/Message');
const User = require('../models/User');
const { attachRedisAdapter } = require('../config/redisAdapter');
let ioInstance = null;
let realtimeAdapterMode = 'memory';
let closeAdapterFn = async () => {};

const isValidObjectId = (value) => {
    if (typeof value !== 'string') return false;
    return mongoose.Types.ObjectId.isValid(value);
};

const emitPayloadError = (socket, event, reason) => {
    socket.emit('payload_error', { event, reason });
    console.warn(`⚠️ Invalid payload for ${event}: ${reason}`);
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

    const clearPendingCall = (callerId, receiverId) => {
        const key = `${callerId}_${receiverId}`;
        const existing = pendingCalls.get(key);
        if (existing) {
            clearTimeout(existing.timeoutId);
            pendingCalls.delete(key);
        }
        return existing;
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

        try {
            // 1. Create missed_call Notification for receiver
            const notification = new Notification({
                recipient: receiverId,
                sender: callerId,
                type: 'missed_call',
            });
            await notification.save();
            await notification.populate('sender', 'username fullname avatar');
            io.to(receiverId).emit('new_notification', notification);

            // 2. Save a system message in chat history and push to both users
            const label = type === 'video' ? '📹 Cuộc gọi video nhỡ' : '📞 Cuộc gọi thoại nhỡ';
            const systemMsg = await Message.create({
                user1: callerId,
                user2: receiverId,
                content: label,
                messageType: 'system',
            });
            io.to(callerId).emit('receiveMessage', systemMsg);
            io.to(receiverId).emit('receiveMessage', systemMsg);
        } catch (err) {
            console.error('⚠️ Failed to persist missed call notification/message:', err.message);
        }

        console.log(`⏱️ Call timed out (40s) from ${callerId} to ${receiverId}`);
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
        console.log('🔌 User connected:', socket.id);
        socket.join(socket.userId);
        console.log(`✅ Authenticated user ${socket.userId} joined their room`);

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
            console.log(`🟢 User ${socket.userId} is now online`);
        }

        // Send current online users list to new connection
        socket.emit('online_users', Array.from(onlineUsers.keys()));

        socket.on('join', () => {
            // Keep backward compatibility with existing FE flow.
            socket.join(socket.userId);
            console.log(`✅ User ${socket.userId} joined their room`);
        });

        socket.on('sendMessage', (message) => {
            const { receiverId } = message;
            if (!isValidObjectId(receiverId)) {
                emitPayloadError(socket, 'sendMessage', 'receiverId is invalid');
                return;
            }

            io.to(receiverId).emit('receiveMessage', message);
            console.log(`📨 Message sent to ${receiverId}`);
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
                console.warn('⚠️ Failed to check block status for call:', err.message);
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
                console.warn('⚠️ Failed to check receiver sockets:', err.message);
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
            console.log(`📞 Call requested from ${payload.callerId} to ${payload.receiverId}`);
        });

        socket.on('accept_call', (data) => {
            const callerId = data?.callerId;
            if (!isValidObjectId(callerId)) {
                emitPayloadError(socket, 'accept_call', 'callerId is invalid');
                return;
            }

            clearPendingCall(callerId, socket.userId);

            const payload = {
                ...data,
                callerId,
                receiverId: socket.userId,
            };

            io.to(callerId).emit('call_accepted', payload);
            console.log(`✅ Call accepted from ${payload.receiverId} by ${callerId}`);
        });

        socket.on('reject_call', (data) => {
            const callerId = data?.callerId;
            if (!isValidObjectId(callerId)) {
                emitPayloadError(socket, 'reject_call', 'callerId is invalid');
                return;
            }

            clearPendingCall(callerId, socket.userId);

            const payload = {
                ...data,
                callerId,
                receiverId: socket.userId,
            };

            io.to(callerId).emit('call_rejected', payload);
            console.log(`❌ Call rejected from ${payload.receiverId} by ${callerId}`);
        });

        socket.on('end_call', (data) => {
            const toUserId = data?.toUserId;
            if (!isValidObjectId(toUserId)) {
                emitPayloadError(socket, 'end_call', 'toUserId is invalid');
                return;
            }

            clearPendingCall(socket.userId, toUserId);
            clearPendingCall(toUserId, socket.userId);

            io.to(toUserId).emit('call_ended', { by: socket.userId });
            console.log(`🛑 Call ended for ${toUserId}`);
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
            console.log('❌ User disconnected:', socket.id);

            // Clear any active typing indicators for this socket
            if (socket.typingTargets && socket.typingTargets.size > 0) {
                socket.typingTargets.forEach((targetId) => {
                    io.to(targetId).emit('user_stop_typing', { senderId: socket.userId });
                });
                socket.typingTargets.clear();
            }

            // Cancel any ringing calls initiated by this disconnected user
            for (const [key, callInfo] of pendingCalls.entries()) {
                if (callInfo.callerId === socket.userId) {
                    clearTimeout(callInfo.timeoutId);
                    pendingCalls.delete(key);
                    io.to(callInfo.receiverId).emit('call_ended', { by: socket.userId });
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
                    console.log(`⚫ User ${socket.userId} is now offline`);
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
};
