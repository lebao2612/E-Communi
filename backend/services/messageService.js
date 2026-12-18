const mongoose = require('mongoose');

const Message = require('../models/Message');
const User = require('../models/User');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');

const sendMessage = async ({ user1, user2, content = '', attachments = [], messageType = 'text' }) => {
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

    const newMessage = await Message.create({
        user1,
        user2,
        content: normalizedContent,
        attachments: normalizedAttachments,
        messageType: messageType || (normalizedAttachments.length > 0 ? 'media' : 'text'),
    });

    return {
        message: 'Message sent successfully',
        data: newMessage,
    };
};

const getMessagesBetweenUsers = async ({ user1, user2, limit = 20, before }) => {
    ensureObjectId(user1, 'user1');
    ensureObjectId(user2, 'user2');

    const baseFilter = {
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

    const result = await Message.updateMany(
        {
            user1: new mongoose.Types.ObjectId(friendId),
            user2: new mongoose.Types.ObjectId(currentUserId),
            isRead: { $ne: true },
        },
        {
            $set: {
                isRead: true,
                readAt: new Date(),
            },
        }
    );

    return {
        message: 'Conversation marked as read',
        data: {
            modifiedCount: result.modifiedCount,
        },
    };
};

module.exports = {
    sendMessage,
    getMessagesBetweenUsers,
    getUnreadSummary,
    markConversationAsRead,
};
