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

    const sort = req.query.sort ? String(req.query.sort).trim().toLowerCase() : 'latest';
    if (!['latest', 'trending'].includes(sort)) {
        return next(createHttpError('sort must be "latest" or "trending"', 400));
    }

    const effectiveSort = feed === 'all' ? sort : 'latest';

    let cursor = null;
    if (req.query.cursor !== undefined && String(req.query.cursor).trim() !== '') {
        const rawCursor = String(req.query.cursor).trim();
        const separatorIdx = rawCursor.lastIndexOf('_');
        if (separatorIdx <= 0) {
            return next(createHttpError('Invalid cursor format', 400));
        }

        const primaryPart = rawCursor.slice(0, separatorIdx);
        const idPart = rawCursor.slice(separatorIdx + 1);

        if (!mongoose.Types.ObjectId.isValid(idPart)) {
            return next(createHttpError('Invalid cursor value', 400));
        }

        if (effectiveSort === 'trending') {
            const parsedScore = Number(primaryPart);
            if (!Number.isFinite(parsedScore) || parsedScore < 0) {
                return next(createHttpError('Invalid trending cursor value', 400));
            }
        } else {
            const parsedDate = new Date(primaryPart);
            if (Number.isNaN(parsedDate.getTime())) {
                return next(createHttpError('Invalid cursor value', 400));
            }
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
        sort: effectiveSort,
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
    const { content, images, privacy, repostOf, quoteText } = req.body;

    if (content !== undefined && typeof content !== 'string') {
        return next(createHttpError('content must be a string', 400));
    }

    if (quoteText !== undefined && typeof quoteText !== 'string') {
        return next(createHttpError('quoteText must be a string', 400));
    }

    if (repostOf !== undefined && repostOf !== null && !mongoose.Types.ObjectId.isValid(repostOf)) {
        return next(createHttpError('Invalid repostOf postId', 400));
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
        repostOf: repostOf || null,
        quoteText: quoteText || '',
    };

    next();
};

const validateHashtagQuery = (req, res, next) => {
    const rawTag = typeof req.params.tag === 'string' ? req.params.tag.replace(/^#+/, '').trim() : '';
    if (!rawTag || rawTag.length > 50) {
        return next(createHttpError('Invalid hashtag', 400));
    }

    const limit = parsePositiveInt(req.query.limit, 10);
    if (limit === null || limit > 50) {
        return next(createHttpError('limit must be a positive integer and <= 50', 400));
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

    req.validated = {
        ...(req.validated || {}),
        tag: rawTag.toLowerCase(),
        limit,
        cursor,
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
    validateHashtagQuery,
};
