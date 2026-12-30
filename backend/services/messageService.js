const mongoose = require('mongoose');

const Message = require('../models/Message');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { getIO } = require('./realtimeService');

const REPLY_POPULATE_SELECT = '_id user1 content messageType isDeleted attachments';

const sendMessage = async ({ user1, user2, content = '', attachments = [], messageType = 'text', replyTo = null }) => {
    ensureObjectId(user1, 'user1');
    ensureObjectId(user2, 'user2');

    const normalizedContent = typeof content === 'string' ? content.trim() : '';
    const normalizedAttachments = Array.isArray(attachments) ? attachments : [];
    if (!normalizedContent && normalizedAttachments.length === 0) {
        throw createHttpError('Missing required fields', 400);
    }

    const isBlockedBetween = await User.exists({
        _id: user1,
        $or: [{ blockedUsers: user2 }, { blockedBy: user2 }],
    });
    if (isBlockedBetween) {
        throw createHttpError('Không thể gửi tin nhắn vì một trong hai người đã chặn người kia', 403);
    }

    const payload = {
        user1,
        user2,
        content: normalizedContent,
        attachments: normalizedAttachments,
        messageType: messageType || (normalizedAttachments.length > 0 ? 'media' : 'text'),
    };
    if (replyTo && mongoose.Types.ObjectId.isValid(replyTo)) {
        payload.replyTo = replyTo;
    }

    const newMessage = await Message.create(payload);
    if (payload.replyTo && typeof newMessage.populate === 'function') {
        await newMessage.populate('replyTo', REPLY_POPULATE_SELECT);
    }

    return {
        message: 'Message sent successfully',
        data: newMessage,
    };
};

const getMessagesBetweenUsers = async ({ user1, user2, limit = 20, before }) => {
    ensureObjectId(user1, 'user1');
    ensureObjectId(user2, 'user2');

    const baseFilter = {
        conversationId: null,
        $or: [
            { user1, user2 },
            { user1: user2, user2: user1 },
        ],
    };

    let cursorFilter = {};
    if (before) {
        ensureObjectId(before, 'before');
        cursorFilter = { _id: { $lt: new mongoose.Types.ObjectId(before) } };
    }

    const query = { ...baseFilter, ...cursorFilter };

    const fetchedMessages = await Message.find(query)
        .populate('replyTo', REPLY_POPULATE_SELECT)
        .sort({ _id: -1 })
        .limit(limit);

    const messages = fetchedMessages.reverse();
    const oldestMessage = messages[0] || null;
    const hasMore = fetchedMessages.length === limit;

    return {
        message: 'Messages fetched successfully',
        data: messages,
        pagination: {
            limit,
            hasMore,
            nextCursor: oldestMessage ? oldestMessage._id : null,
        },
    };
};

const getUnreadSummary = async (currentUserId) => {
    ensureObjectId(currentUserId, 'currentUserId');

    const summary = await Message.aggregate([
        {
            $match: {
                conversationId: null,
                user2: new mongoose.Types.ObjectId(currentUserId),
                isRead: { $ne: true },
            },
        },
        {
            $group: {
                _id: '$user1',
                count: { $sum: 1 },
            },
        },
    ]);

    const unreadCountByFriendId = summary.reduce((acc, row) => {
        acc[String(row._id)] = row.count;
        return acc;
    }, {});

    return {
        message: 'Unread summary fetched successfully',
        data: unreadCountByFriendId,
    };
};

const markConversationAsRead = async ({ friendId, currentUserId }) => {
    ensureObjectId(friendId, 'friendId');
    ensureObjectId(currentUserId, 'currentUserId');

    const readAt = new Date();
    const result = await Message.updateMany(
        {
            conversationId: null,
            user1: new mongoose.Types.ObjectId(friendId),
            user2: new mongoose.Types.ObjectId(currentUserId),
            isRead: { $ne: true },
        },
        {
            $set: {
                isRead: true,
                readAt,
            },
        }
    );

    if (result.modifiedCount > 0) {
        const io = getIO();
        if (io) {
            io.to(String(friendId)).emit('conversation_read', {
                readerId: String(currentUserId),
                friendId: String(friendId),
                readAt: readAt.toISOString(),
            });
        }
    }

    return {
        message: 'Conversation marked as read',
        data: {
            modifiedCount: result.modifiedCount,
            readAt,
        },
    };
};

const reactToMessage = async ({ messageId, currentUserId, emoji }) => {
    ensureObjectId(messageId, 'messageId');
    ensureObjectId(currentUserId, 'currentUserId');

    const msg = await Message.findById(messageId);
    if (!msg) {
        throw createHttpError('Không tìm thấy tin nhắn', 404);
    }

    const uid = String(currentUserId);
    let groupParticipants = null;
    if (msg.conversationId) {
        const conv = await Conversation.findById(msg.conversationId).select('participants').lean();
        const isMember = conv && (conv.participants || []).some((p) => String(p) === uid);
        if (!isMember) {
            throw createHttpError('Bạn không có quyền thả cảm xúc cho tin nhắn này', 403);
        }
        groupParticipants = conv.participants.map(String);
    } else {
        const isParticipant = String(msg.user1) === uid || String(msg.user2) === uid;
        if (!isParticipant) {
            throw createHttpError('Bạn không có quyền thả cảm xúc cho tin nhắn này', 403);
        }
    }
    if (msg.isDeleted || msg.messageType === 'system') {
        throw createHttpError('Không thể thả cảm xúc cho tin nhắn này', 400);
    }

    const existingList = Array.isArray(msg.reactions) ? msg.reactions : [];
    const existingIdx = existingList.findIndex((r) => String(r.userId) === uid);

    if (existingIdx >= 0) {
        if (existingList[existingIdx].emoji === emoji) {
            existingList.splice(existingIdx, 1);
        } else {
            existingList[existingIdx].emoji = emoji;
        }
    } else {
        existingList.push({ userId: currentUserId, emoji });
    }

    msg.reactions = existingList;
    await msg.save();

    const reactionsPayload = msg.reactions.map((r) => ({
        userId: String(r.userId),
        emoji: r.emoji,
    }));

    const io = getIO();
    if (io) {
        const eventData = {
            messageId: String(msg._id),
            conversationId: msg.conversationId ? String(msg.conversationId) : null,
            user1: String(msg.user1),
            user2: msg.user2 ? String(msg.user2) : null,
            reactions: reactionsPayload,
        };
        if (groupParticipants) {
            groupParticipants.forEach((pid) => io.to(pid).emit('message_reaction_updated', eventData));
        } else {
            io.to(String(msg.user1)).emit('message_reaction_updated', eventData);
            io.to(String(msg.user2)).emit('message_reaction_updated', eventData);
        }
    }

    return {
        message: 'Cập nhật cảm xúc thành công',
        data: {
            messageId: String(msg._id),
            reactions: reactionsPayload,
        },
    };
};

const unsendMessage = async ({ messageId, currentUserId }) => {
    ensureObjectId(messageId, 'messageId');
    ensureObjectId(currentUserId, 'currentUserId');

    const msg = await Message.findById(messageId);
    if (!msg) {
        throw createHttpError('Không tìm thấy tin nhắn', 404);
    }

    if (String(msg.user1) !== String(currentUserId)) {
        throw createHttpError('Bạn chỉ có thể thu hồi tin nhắn của chính mình', 403);
    }

    if (msg.messageType === 'system') {
        throw createHttpError('Không thể thu hồi tin nhắn hệ thống', 400);
    }

    msg.isDeleted = true;
    msg.content = '';
    msg.attachments = [];
    msg.reactions = [];
    await msg.save();

    const io = getIO();
    if (io) {
        const eventData = {
            messageId: String(msg._id),
            conversationId: msg.conversationId ? String(msg.conversationId) : null,
            user1: String(msg.user1),
            user2: msg.user2 ? String(msg.user2) : null,
        };
        if (msg.conversationId) {
            const conv = await Conversation.findById(msg.conversationId).select('participants').lean();
            (conv?.participants || []).forEach((pid) =>
                io.to(String(pid)).emit('message_unsent', eventData)
            );
        } else {
            io.to(String(msg.user1)).emit('message_unsent', eventData);
            io.to(String(msg.user2)).emit('message_unsent', eventData);
        }
    }

    return {
        message: 'Đã thu hồi tin nhắn',
        data: {
            messageId: String(msg._id),
            isDeleted: true,
        },
    };
};

module.exports = {
    sendMessage,
    getMessagesBetweenUsers,
    getUnreadSummary,
    markConversationAsRead,
    reactToMessage,
    unsendMessage,
};
