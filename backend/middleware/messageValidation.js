const mongoose = require('mongoose');
const { createHttpError } = require('../utils/errorHelpers');

const parseLimit = (value, fallback = 20) => {
    if (value === undefined) {
        return fallback;
    }

    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
        return null;
    }

    return Math.min(parsed, 50);
};

const validateSendMessageBody = (req, res, next) => {
    const { user2, content = '', attachments = [], messageType, replyTo = null } = req.body;

    if (!req.userId || !mongoose.Types.ObjectId.isValid(req.userId)) {
        return next(createHttpError('Invalid user IDs', 400));
    }

    if (!user2 || !mongoose.Types.ObjectId.isValid(user2)) {
        return next(createHttpError('Invalid user IDs', 400));
    }

    if (typeof content !== 'string') {
        return next(createHttpError('content must be a string', 400));
    }

    if (!Array.isArray(attachments)) {
        return next(createHttpError('attachments must be an array', 400));
    }

    const sanitizedAttachments = [];
    for (const item of attachments.slice(0, 5)) {
        if (!item || typeof item.url !== 'string' || !item.url.trim()) {
            return next(createHttpError('Invalid attachment URL', 400));
        }
        if (!['image', 'video', 'audio', 'file'].includes(item.type)) {
            return next(createHttpError('Attachment type must be image, video, audio, or file', 400));
        }
        sanitizedAttachments.push({
            url: item.url.trim(),
            type: item.type,
            name: typeof item.name === 'string' ? item.name.slice(0, 200) : '',
            size: typeof item.size === 'number' && item.size >= 0 ? item.size : 0,
            mimeType: typeof item.mimeType === 'string' ? item.mimeType.slice(0, 120) : '',
            ...(typeof item.duration === 'number' && item.duration >= 0 ? { duration: item.duration } : {}),
        });
    }

    if (replyTo !== null && replyTo !== undefined && replyTo !== '' && !mongoose.Types.ObjectId.isValid(replyTo)) {
        return next(createHttpError('Invalid replyTo message ID', 400));
    }

    if (!content.trim() && sanitizedAttachments.length === 0) {
        return next(createHttpError('Missing required fields', 400));
    }

    const validMessageTypes = ['text', 'media', 'system'];
    const normalizedType = validMessageTypes.includes(messageType)
        ? messageType
        : sanitizedAttachments.length > 0
            ? 'media'
            : 'text';

    req.validated = {
        ...(req.validated || {}),
        user1: req.userId,
        user2,
        content,
        attachments: sanitizedAttachments,
        messageType: normalizedType,
        replyTo: replyTo || null,
    };

    next();
};

const validateGetMessagesByFriendParams = (req, res, next) => {
    const { friendId } = req.params;
    const limit = parseLimit(req.query.limit, 20);
    const { before } = req.query;
    const currentUserId = req.userId;

    if (!currentUserId || !mongoose.Types.ObjectId.isValid(currentUserId)) {
        return next(createHttpError('Unauthorized', 401));
    }

    if (!friendId || !mongoose.Types.ObjectId.isValid(friendId)) {
        return next(createHttpError('Invalid friend ID', 400));
    }

    if (friendId === currentUserId) {
        return next(createHttpError('friendId must be different from current user', 400));
    }

    if (limit === null) {
        return next(createHttpError('Invalid limit', 400));
    }

    if (before && !mongoose.Types.ObjectId.isValid(before)) {
        return next(createHttpError('Invalid cursor', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        user1: currentUserId,
        user2: friendId,
        limit,
        before,
    };

    next();
};

const validateMarkConversationAsReadParams = (req, res, next) => {
    const friendId = req.params.friendId;

    if (!friendId || !mongoose.Types.ObjectId.isValid(friendId)) {
        return next(createHttpError('Invalid friend ID', 400));
    }

    if (!req.userId || !mongoose.Types.ObjectId.isValid(req.userId)) {
        return next(createHttpError('Invalid current user ID', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        friendId,
        currentUserId: req.userId,
    };

    next();
};

const validateReactMessageBody = (req, res, next) => {
    const { id } = req.params;
    const { emoji } = req.body || {};

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return next(createHttpError('Invalid message ID', 400));
    }

    if (typeof emoji !== 'string' || !emoji.trim() || emoji.trim().length > 16) {
        return next(createHttpError('Emoji cảm xúc không hợp lệ', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        messageId: id,
        emoji: emoji.trim(),
    };
    next();
};

const validateMessageIdParam = (req, res, next) => {
    const { id } = req.params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return next(createHttpError('Invalid message ID', 400));
    }
    req.validated = {
        ...(req.validated || {}),
        messageId: id,
    };
    next();
};

module.exports = {
    validateSendMessageBody,
    validateGetMessagesByFriendParams,
    validateMarkConversationAsReadParams,
    validateReactMessageBody,
    validateMessageIdParam,
};
