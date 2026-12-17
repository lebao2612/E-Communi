const mongoose = require('mongoose');
const { createHttpError } = require('../utils/errorHelpers');

const parsePositiveInt = (value, fallback) => {
    if (value === undefined) {
        return fallback;
    }

    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
        return null;
    }

    return parsed;
};

const validateGetNewsFeedQuery = (req, res, next) => {
    const page = parsePositiveInt(req.query.page, 1);
    if (page === null) {
        return next(createHttpError('page must be a positive integer', 400));
    }

    const limit = parsePositiveInt(req.query.limit, 10);
    if (limit === null || limit > 50) {
        return next(createHttpError('limit must be a positive integer and <= 50', 400));
    }

    const feed = req.query.feed ? String(req.query.feed).trim().toLowerCase() : 'all';
    if (!['all', 'following'].includes(feed)) {
        return next(createHttpError('feed must be "all" or "following"', 400));
    }

    let cursor = null;
    if (req.query.cursor !== undefined && String(req.query.cursor).trim() !== '') {
        const rawCursor = String(req.query.cursor).trim();
        const separatorIdx = rawCursor.lastIndexOf('_');
        if (separatorIdx <= 0) {
            return next(createHttpError('Invalid cursor format', 400));
        }

        const datePart = rawCursor.slice(0, separatorIdx);
        const idPart = rawCursor.slice(separatorIdx + 1);
        const parsedDate = new Date(datePart);

        if (Number.isNaN(parsedDate.getTime()) || !mongoose.Types.ObjectId.isValid(idPart)) {
            return next(createHttpError('Invalid cursor value', 400));
        }

        cursor = rawCursor;
    }

    const userId = req.query.userId || req.userId;
    if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
        return next(createHttpError('Invalid userId', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        page,
        limit,
        feed,
        cursor,
        userId,
    };

    next();
};

const validateGetPostsByUserQuery = (req, res, next) => {
    const user = req.query.user || req.query.userId;

    if (!user || !mongoose.Types.ObjectId.isValid(user)) {
        return next(createHttpError('Invalid userId', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        userId: user,
    };

    next();
};

const validateCreatePostBody = (req, res, next) => {
    const { content, images, privacy } = req.body;

    if (content !== undefined && typeof content !== 'string') {
        return next(createHttpError('content must be a string', 400));
    }

    if (images !== undefined && !Array.isArray(images)) {
        return next(createHttpError('images must be an array', 400));
    }

    if (privacy !== undefined && !['public', 'followers'].includes(privacy)) {
        return next(createHttpError('privacy must be public or followers', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        content,
        images,
        privacy,
    };

    next();
};

const validatePostIdParam = (req, res, next) => {
    const postId = req.params.id;

    if (!postId || !mongoose.Types.ObjectId.isValid(postId)) {
        return next(createHttpError('Invalid postId', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        postId,
    };

    next();
};

const validateUpdatePostBody = (req, res, next) => {
    const { content, privacy } = req.body;

    if (content === undefined && privacy === undefined) {
        return next(createHttpError('Vui lòng cung cấp nội dung hoặc quyền riêng tư cần cập nhật', 400));
    }

    if (content !== undefined && typeof content !== 'string') {
        return next(createHttpError('content must be a string', 400));
    }

    if (privacy !== undefined && !['public', 'followers'].includes(privacy)) {
        return next(createHttpError('privacy must be public or followers', 400));
    }

    req.validated = {
        ...(req.validated || {}),
        content,
        privacy,
    };

    next();
};

module.exports = {
    validateGetNewsFeedQuery,
    validateGetPostsByUserQuery,
    validateCreatePostBody,
    validateUpdatePostBody,
    validatePostIdParam,
};
