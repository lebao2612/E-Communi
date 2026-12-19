const mongoose = require('mongoose');

const Post = require('../models/Post');
const User = require('../models/User');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { createNotification } = require('./notificationService');
const { extractHashtags, notifyMentionedUsers } = require('../utils/textParser');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;

const POST_POPULATE = [
    { path: 'user', select: 'username fullname avatar isVerifiedBadge' },
    {
        path: 'repostOf',
        populate: { path: 'user', select: 'username fullname avatar isVerifiedBadge' },
    },
];

const attachCommentCounts = async (posts) => {
    if (!Array.isArray(posts) || posts.length === 0) return posts;

    const postIds = posts
        .map((p) => p?._id)
        .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));

    if (postIds.length === 0) return posts;

    let countMap = new Map();
    try {
        const counts = await Comment.aggregate([
            { $match: { postId: { $in: postIds } } },
            { $group: { _id: '$postId', count: { $sum: 1 } } },
        ]);
        if (Array.isArray(counts)) {
            countMap = new Map(counts.map((row) => [row._id.toString(), row.count]));
        }
    } catch {
        // Fallback silently to existing post.comments.length if aggregate is unavailable
        return posts;
    }

    return posts.map((post) => {
        const plain = typeof post.toObject === 'function' ? post.toObject() : { ...post };
        const idStr = plain._id ? plain._id.toString() : '';
        plain.commentsCount = countMap.has(idStr)
            ? countMap.get(idStr)
            : (Array.isArray(plain.comments) ? plain.comments.length : 0);
        return plain;
    });
};

const getPostsByUserId = async (userId) => {
    ensureObjectId(userId, 'userId');

    const posts = await Post.find({ user: userId })
        .sort({ createdAt: -1 })
        .populate(POST_POPULATE);

    const enrichedPosts = await attachCommentCounts(posts);

    return {
        message: 'Posts fetched by UserId successfully',
        data: enrichedPosts,
    };
};

const getAllPosts = async () => {
    const posts = await Post.find()
        .populate(POST_POPULATE);

    return {
        message: 'Get all posts successfully',
        data: posts,
    };
};

const encodeCursor = (post) => {
    if (!post || !post.createdAt || !post._id) return null;
    return `${new Date(post.createdAt).toISOString()}_${post._id.toString()}`;
};

const buildCursorFilter = (cursor) => {
    if (!cursor) return null;
    const separatorIdx = cursor.lastIndexOf('_');
    if (separatorIdx <= 0) return null;

    const cursorDate = new Date(cursor.slice(0, separatorIdx));
    const cursorId = cursor.slice(separatorIdx + 1);
    if (Number.isNaN(cursorDate.getTime()) || !mongoose.Types.ObjectId.isValid(cursorId)) {
        return null;
    }

    const cursorObjectId = new mongoose.Types.ObjectId(cursorId);
    return {
        $or: [
            { createdAt: { $lt: cursorDate } },
            { createdAt: cursorDate, _id: { $lt: cursorObjectId } },
        ],
    };
};

const HOT_SCORE_GRAVITY = 1.5;

const encodeTrendingCursor = (post) => {
    if (!post || typeof post.hotScore !== 'number' || !post._id) return null;
    return `${post.hotScore}_${post._id.toString()}`;
};

const buildTrendingCursorFilter = (cursor) => {
    if (!cursor) return null;
    const separatorIdx = cursor.lastIndexOf('_');
    if (separatorIdx <= 0) return null;

    const cursorScore = Number(cursor.slice(0, separatorIdx));
    const cursorId = cursor.slice(separatorIdx + 1);
    if (!Number.isFinite(cursorScore) || !mongoose.Types.ObjectId.isValid(cursorId)) {
        return null;
    }

    const cursorObjectId = new mongoose.Types.ObjectId(cursorId);
    return {
        $or: [
            { hotScore: { $lt: cursorScore } },
            { hotScore: cursorScore, _id: { $lt: cursorObjectId } },
        ],
    };
};

const buildExcludedAuthorIds = (currentUser) => {
    if (!currentUser) return [];
    const rawIds = [
        ...(currentUser.blockedUsers || []),
        ...(currentUser.blockedBy || []),
        ...(currentUser.mutedUsers || []),
    ];
    const uniqueStr = Array.from(
        new Set(rawIds.filter((id) => id && mongoose.Types.ObjectId.isValid(id)).map((id) => id.toString()))
    );
    return uniqueStr.map((id) => new mongoose.Types.ObjectId(id));
};

const getNewsFeedForUser = async ({
    userId,
    cursor = null,
    feed = 'all',
    sort = 'latest',
    limit = DEFAULT_LIMIT,
}) => {
    const currentUser = await User.findById(userId).select('following blockedUsers blockedBy mutedUsers');
    const effectiveSort = feed === 'all' && sort === 'trending' ? 'trending' : 'latest';
    const excludedAuthorIds = buildExcludedAuthorIds(currentUser);

    let baseQuery;
    if (!currentUser) {
        baseQuery = { privacy: 'public' };
    } else {
        const followingIds = (currentUser.following || [])
            .filter((id) => mongoose.Types.ObjectId.isValid(id))
            .map((id) => new mongoose.Types.ObjectId(id));
        const userObjectId = new mongoose.Types.ObjectId(userId);

        if (feed === 'following') {
            baseQuery = {
                user: { $in: [...followingIds, userObjectId] },
            };
        } else {
            baseQuery = {
                $or: [
                    { user: { $in: followingIds } },
                    { user: userObjectId },
                    { privacy: 'public' },
                ],
            };
        }
    }

    if (excludedAuthorIds.length > 0) {
        baseQuery = {
            $and: [
                baseQuery,
                { user: { $nin: excludedAuthorIds } },
            ],
        };
    }

    if (effectiveSort === 'trending') {
        const now = new Date();
        const trendingMatch = {
            $and: [
                baseQuery,
                { postType: { $ne: 'repost' } },
            ],
        };

        const pipeline = [
            { $match: trendingMatch },
            {
                $addFields: {
                    _likesCount: { $size: { $ifNull: ['$likes', []] } },
                    _commentsCount: { $size: { $ifNull: ['$comments', []] } },
                    _repostCount: { $ifNull: ['$repostCount', 0] },
                    _ageInHours: {
                        $max: [
                            0,
                            {
                                $divide: [
                                    { $subtract: [now, { $ifNull: ['$createdAt', now] }] },
                                    3600000,
                                ],
                            },
                        ],
                    },
                },
            },
            {
                $addFields: {
                    hotScore: {
                        $divide: [
                            {
                                $add: [
                                    '$_likesCount',
                                    { $multiply: ['$_commentsCount', 2] },
                                    { $multiply: ['$_repostCount', 3] },
                                    1,
                                ],
                            },
                            {
                                $pow: [
                                    { $add: ['$_ageInHours', 2] },
                                    HOT_SCORE_GRAVITY,
                                ],
                            },
                        ],
                    },
                },
            },
        ];

        const trendingCursorFilter = buildTrendingCursorFilter(cursor);
        if (trendingCursorFilter) {
            pipeline.push({ $match: trendingCursorFilter });
        }

        pipeline.push(
            { $sort: { hotScore: -1, _id: -1 } },
            { $limit: limit + 1 },
            {
                $project: {
                    _likesCount: 0,
                    _commentsCount: 0,
                    _repostCount: 0,
                    _ageInHours: 0,
                },
            }
        );

        const docs = await Post.aggregate(pipeline);
        const hasMore = docs.length > limit;
        const rawPosts = hasMore ? docs.slice(0, limit) : docs;
        const nextCursor = hasMore && rawPosts.length > 0
            ? encodeTrendingCursor(rawPosts[rawPosts.length - 1])
            : null;

        const populatedPosts = await Post.populate(rawPosts, POST_POPULATE);
        const posts = await attachCommentCounts(populatedPosts);

        return {
            message: 'Get trending news feed successfully',
            feed,
            sort: 'trending',
            data: posts,
            nextCursor,
            hasMore,
        };
    }

    const cursorFilter = buildCursorFilter(cursor);
    const finalQuery = cursorFilter ? { $and: [baseQuery, cursorFilter] } : baseQuery;

    // Fetch limit + 1 to determine hasMore without running an expensive countDocuments()
    const docs = await Post.find(finalQuery)
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit + 1)
        .populate(POST_POPULATE);

    const hasMore = docs.length > limit;
    const rawPosts = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor = hasMore && rawPosts.length > 0 ? encodeCursor(rawPosts[rawPosts.length - 1]) : null;
    const posts = await attachCommentCounts(rawPosts);

    return {
        message: feed === 'following' ? 'Get following feed successfully' : 'Get news feed successfully',
        feed,
        sort: 'latest',
        data: posts,
        nextCursor,
        hasMore,
    };
};

const createPost = async ({
    userId,
    content,
    images = [],
    media = [],
    poll = null,
    privacy = 'public',
    replyPolicy = 'everyone',
    repostOf = null,
    quoteText = '',
}) => {
    ensureObjectId(userId, 'userId');

    const currentUser = await User.findById(userId);
    if (!currentUser) {
        throw createHttpError('User not found', 404);
    }

    const rawText = typeof quoteText === 'string' && quoteText.trim()
        ? quoteText
        : (typeof content === 'string' ? content : '');
    const normalizedContent = rawText.trim();
    const rawImages = Array.isArray(images) ? images.filter((u) => typeof u === 'string' && u.trim()) : [];
    const normalizedMedia = Array.isArray(media) && media.length > 0
        ? media
        : rawImages.map((url) => ({ url, type: 'image' }));
    const syncedImages = rawImages.length > 0
        ? rawImages
        : normalizedMedia.filter((m) => m.type === 'image').map((m) => m.url);

    let resolvedRepostOf = null;
    let originalPostAuthor = null;
    let postType = 'original';

    if (repostOf) {
        ensureObjectId(repostOf, 'repostOf');
        const targetPost = await Post.findById(repostOf);
        if (!targetPost) {
            throw createHttpError('Bài viết gốc không tồn tại', 404);
        }

        // Unwrap if quoting a pure repost so we always reference the root original post
        if (targetPost.postType === 'repost' && targetPost.repostOf) {
            const rootPost = await Post.findById(targetPost.repostOf);
            if (!rootPost) {
                throw createHttpError('Bài viết gốc không còn tồn tại', 404);
            }
            resolvedRepostOf = rootPost._id;
            originalPostAuthor = rootPost.user;
        } else {
            resolvedRepostOf = targetPost._id;
            originalPostAuthor = targetPost.user;
        }

        if (!normalizedContent) {
            throw createHttpError('Vui lòng nhập nội dung trích dẫn', 400);
        }
        postType = 'quote';
    } else if (!normalizedContent && syncedImages.length === 0 && normalizedMedia.length === 0 && !poll) {
        throw createHttpError('Nội dung, hình ảnh, video hoặc bình chọn là bắt buộc', 400);
    }

    const hashtags = extractHashtags(normalizedContent);

    const postPayload = {
        user: userId,
        content: normalizedContent,
        quoteText: postType === 'quote' ? normalizedContent : '',
        postType,
        repostOf: resolvedRepostOf,
        images: syncedImages,
        media: normalizedMedia,
        hashtags,
        privacy,
        replyPolicy,
    };

    if (poll) {
        postPayload.poll = poll;
    }

    const newPost = new Post(postPayload);

    await newPost.save();
    await newPost.populate(POST_POPULATE);

    if (resolvedRepostOf) {
        const isSelfQuote = originalPostAuthor && originalPostAuthor.toString() === userId.toString();
        if (!isSelfQuote) {
            await Post.findByIdAndUpdate(resolvedRepostOf, {
                $inc: { repostCount: 1 },
            });

            if (originalPostAuthor) {
                createNotification({
                    recipientId: originalPostAuthor,
                    senderId: userId,
                    type: 'repost',
                    postId: newPost._id,
                }).catch((err) => console.error('Quote repost notification error:', err));
            }
        }
    }

    notifyMentionedUsers({
        content: normalizedContent,
        senderId: userId,
        postId: newPost._id,
        excludeUserIds: originalPostAuthor ? [originalPostAuthor] : [],
    }).catch((err) => console.error('Post mention notification error:', err));

    return {
        message: postType === 'quote' ? 'Trích dẫn bài viết thành công' : 'Post created successfully',
        post: newPost,
    };
};

const toggleRepost = async ({ postId, userId }) => {
    ensureObjectId(postId, 'postId');
    ensureObjectId(userId, 'userId');

    const targetPost = await Post.findById(postId);
    if (!targetPost) {
        throw createHttpError('Bài viết không tồn tại', 404);
    }

    let originalPost = targetPost;
    if (targetPost.postType === 'repost' && targetPost.repostOf) {
        const unwrapped = await Post.findById(targetPost.repostOf);
        if (!unwrapped) {
            throw createHttpError('Bài viết gốc không còn tồn tại', 404);
        }
        originalPost = unwrapped;
    }

    const originalId = originalPost._id;

    if (originalPost.user && originalPost.user.toString() === userId.toString()) {
        throw createHttpError('Bạn không thể tự đăng lại bài viết của chính mình', 400);
    }

    const existingRepost = await Post.findOne({
        user: userId,
        repostOf: originalId,
        postType: 'repost',
    });

    if (existingRepost) {
        await Post.deleteOne({ _id: existingRepost._id });
        const updatedOriginal = await Post.findByIdAndUpdate(
            originalId,
            {
                $pull: { repostedBy: userId },
                $inc: { repostCount: -1 },
            },
            { new: true }
        ).select('repostCount repostedBy');

        let safeCount = updatedOriginal ? updatedOriginal.repostCount : 0;
        if (safeCount < 0) {
            safeCount = 0;
            await Post.updateOne({ _id: originalId }, { $set: { repostCount: 0 } });
        }

        return {
            message: 'Đã hủy đăng lại bài viết',
            isReposted: false,
            repostCount: safeCount,
            originalPostId: originalId,
            removedRepostId: existingRepost._id,
        };
    }

    const repostDoc = new Post({
        user: userId,
        content: '',
        quoteText: '',
        postType: 'repost',
        repostOf: originalId,
        images: [],
        hashtags: [],
        privacy: 'public',
    });

    await repostDoc.save();
    await repostDoc.populate(POST_POPULATE);

    const updatedOriginal = await Post.findByIdAndUpdate(
        originalId,
        {
            $addToSet: { repostedBy: userId },
            $inc: { repostCount: 1 },
        },
        { new: true }
    ).select('repostCount repostedBy');

    if (originalPost.user && originalPost.user.toString() !== userId.toString()) {
        createNotification({
            recipientId: originalPost.user,
            senderId: userId,
            type: 'repost',
            postId: originalId,
        }).catch((err) => console.error('Repost notification error:', err));
    }

    return {
        message: 'Đăng lại bài viết thành công',
        isReposted: true,
        repostCount: updatedOriginal ? updatedOriginal.repostCount : 1,
        originalPostId: originalId,
        post: repostDoc,
    };
};

const toggleBookmark = async ({ postId, userId }) => {
    ensureObjectId(postId, 'postId');
    ensureObjectId(userId, 'userId');

    const postExists = await Post.exists({ _id: postId });
    if (!postExists) {
        throw createHttpError('Bài viết không tồn tại', 404);
    }

    const user = await User.findById(userId).select('savedPosts');
    if (!user) {
        throw createHttpError('User not found', 404);
    }

    const alreadySaved = (user.savedPosts || []).some(
        (id) => id.toString() === postId.toString()
    );

    const updateOp = alreadySaved
        ? { $pull: { savedPosts: postId } }
        : { $addToSet: { savedPosts: postId } };

    const updatedUser = await User.findByIdAndUpdate(userId, updateOp, {
        new: true,
    }).select('savedPosts');

    return {
        message: alreadySaved ? 'Đã bỏ lưu bài viết' : 'Đã lưu bài viết',
        isBookmarked: !alreadySaved,
        savedPosts: updatedUser ? updatedUser.savedPosts : [],
    };
};

const getSavedPosts = async (userId) => {
    ensureObjectId(userId, 'userId');

    const user = await User.findById(userId).select('savedPosts');
    if (!user) {
        throw createHttpError('User not found', 404);
    }

    const savedIds = (user.savedPosts || []).map((id) => id.toString());
    if (savedIds.length === 0) {
        return {
            message: 'Lấy danh sách bài viết đã lưu thành công',
            data: [],
        };
    }

    const posts = await Post.find({ _id: { $in: savedIds } }).populate(POST_POPULATE);
    const enriched = await attachCommentCounts(posts);

    // Order by most recently saved first
    const postMap = new Map(enriched.map((p) => [p._id.toString(), p]));
    const ordered = [...savedIds]
        .reverse()
        .map((id) => postMap.get(id))
        .filter(Boolean);

    return {
        message: 'Lấy danh sách bài viết đã lưu thành công',
        data: ordered,
    };
};

const getPostsByHashtag = async ({ tag, userId, cursor = null, limit = DEFAULT_LIMIT }) => {
    const normalizedTag = typeof tag === 'string'
        ? tag.replace(/^#+/, '').trim().toLowerCase()
        : '';

    if (!normalizedTag) {
        throw createHttpError('Hashtag không hợp lệ', 400);
    }

    const currentUser = userId
        ? await User.findById(userId).select('following blockedUsers blockedBy mutedUsers')
        : null;
    const cursorFilter = buildCursorFilter(cursor);
    const excludedAuthorIds = buildExcludedAuthorIds(currentUser);

    let visibilityQuery;
    if (!currentUser) {
        visibilityQuery = { privacy: 'public' };
    } else {
        const followingIds = currentUser.following || [];
        const userObjectId = new mongoose.Types.ObjectId(userId);
        visibilityQuery = {
            $or: [
                { user: { $in: followingIds } },
                { user: userObjectId },
                { privacy: 'public' },
            ],
        };
    }

    const conditions = [{ hashtags: normalizedTag }, visibilityQuery];
    if (excludedAuthorIds.length > 0) {
        conditions.push({ user: { $nin: excludedAuthorIds } });
    }
    if (cursorFilter) conditions.push(cursorFilter);

    const docs = await Post.find({ $and: conditions })
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit + 1)
        .populate(POST_POPULATE);

    const hasMore = docs.length > limit;
    const rawPosts = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor = hasMore && rawPosts.length > 0 ? encodeCursor(rawPosts[rawPosts.length - 1]) : null;
    const posts = await attachCommentCounts(rawPosts);

    return {
        message: `Lấy bài viết theo #${normalizedTag} thành công`,
        tag: normalizedTag,
        data: posts,
        nextCursor,
        hasMore,
    };
};

const getTrendingTags = async ({ limit = 10, days = 7 } = {}) => {
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    let rows = await Post.aggregate([
        {
            $match: {
                privacy: 'public',
                hashtags: { $exists: true, $ne: [] },
                createdAt: { $gte: sinceDate },
            },
        },
        { $unwind: '$hashtags' },
        {
            $group: {
                _id: '$hashtags',
                count: { $sum: 1 },
                lastUsedAt: { $max: '$createdAt' },
            },
        },
        { $sort: { count: -1, lastUsedAt: -1 } },
        { $limit: limit },
    ]);

    if (!rows || rows.length === 0) {
        rows = await Post.aggregate([
            {
                $match: {
                    privacy: 'public',
                    hashtags: { $exists: true, $ne: [] },
                },
            },
            { $unwind: '$hashtags' },
            {
                $group: {
                    _id: '$hashtags',
                    count: { $sum: 1 },
                    lastUsedAt: { $max: '$createdAt' },
                },
            },
            { $sort: { count: -1, lastUsedAt: -1 } },
            { $limit: limit },
        ]);
    }

    return {
        message: 'Lấy chủ đề nổi bật thành công',
        data: (rows || []).map((row) => ({
            tag: row._id,
            count: row.count,
        })),
    };
};

const toggleLike = async ({ postId, userId }) => {
    ensureObjectId(postId, 'postId');
    ensureObjectId(userId, 'userId');

    const post = await Post.findById(postId);
    if (!post) {
        throw createHttpError('Post not found', 404);
    }

    const isLiked = post.likes.some((likedUserId) => likedUserId.toString() === userId.toString());
    if (isLiked) {
        post.likes.pull(userId);
    } else {
        post.likes.push(userId);
    }

    await post.save();

    if (!isLiked) {
        createNotification({
            recipientId: post.user,
            senderId: userId,
            type: 'like',
            postId: post._id,
        }).catch((err) => console.error('Like notification error:', err));
    }

    return {
        message: isLiked ? 'Unliked successfully' : 'Liked successfully',
        likes: post.likes,
    };
};

const getSinglePostById = async (postId) => {
    ensureObjectId(postId, 'postId');

    const post = await Post.findById(postId)
        .populate(POST_POPULATE)
        .populate({
            path: 'comments',
            populate: { path: 'user', select: 'username fullname avatar isVerifiedBadge' },
        });

    if (!post) {
        throw createHttpError('Post not found', 404);
    }

    const [enriched] = await attachCommentCounts([post]);

    return {
        message: 'Post fetched successfully',
        post: enriched,
    };
};

const updatePost = async ({ postId, userId, content, privacy, replyPolicy }) => {
    ensureObjectId(postId, 'postId');
    ensureObjectId(userId, 'userId');

    const post = await Post.findById(postId);
    if (!post) {
        throw createHttpError('Bài viết không tồn tại', 404);
    }

    if (post.user.toString() !== userId.toString()) {
        throw createHttpError('Bạn không có quyền chỉnh sửa bài viết này', 403);
    }

    if (content !== undefined) {
        const trimmed = content.trim();
        const hasImages = Array.isArray(post.images) && post.images.length > 0;
        const hasMedia = Array.isArray(post.media) && post.media.length > 0;
        if (!trimmed && !hasImages && !hasMedia && !post.poll && post.postType !== 'repost') {
            throw createHttpError('Nội dung bài viết không được để trống', 400);
        }
        post.content = trimmed;
        if (post.postType === 'quote') {
            post.quoteText = trimmed;
        }
        post.hashtags = extractHashtags(trimmed);
    }

    if (privacy !== undefined) {
        post.privacy = privacy;
    }

    if (replyPolicy !== undefined) {
        post.replyPolicy = replyPolicy;
    }

    await post.save();
    await post.populate(POST_POPULATE);

    return {
        message: 'Cập nhật bài viết thành công',
        post,
    };
};

const deletePost = async ({ postId, userId }) => {
    ensureObjectId(postId, 'postId');
    ensureObjectId(userId, 'userId');

    const post = await Post.findById(postId);
    if (!post) {
        throw createHttpError('Bài viết không tồn tại', 404);
    }

    if (post.user.toString() !== userId.toString()) {
        throw createHttpError('Bạn không có quyền xóa bài viết này', 403);
    }

    const cleanupTasks = [
        Comment.deleteMany({ postId }),
        Notification.deleteMany({ post: postId }),
        Post.deleteOne({ _id: postId }),
        User.updateMany({ savedPosts: postId }, { $pull: { savedPosts: postId } }),
    ];

    if (post.repostOf) {
        const originalForCleanup = await Post.findById(post.repostOf).select('user');
        const wasSelfQuote =
            post.postType === 'quote' &&
            originalForCleanup?.user &&
            originalForCleanup.user.toString() === userId.toString();

        if (!wasSelfQuote) {
            const decrementOp = post.postType === 'repost'
                ? { $pull: { repostedBy: userId }, $inc: { repostCount: -1 } }
                : { $inc: { repostCount: -1 } };
            cleanupTasks.push(
                Post.updateOne(
                    { _id: post.repostOf, repostCount: { $gt: 0 } },
                    decrementOp
                ).catch(() => null)
            );
        }
    }

    await Promise.all(cleanupTasks);

    return {
        message: 'Xóa bài viết thành công',
        postId,
    };
};

const votePoll = async ({ postId, userId, optionIndex }) => {
    ensureObjectId(postId, 'postId');
    ensureObjectId(userId, 'userId');

    const post = await Post.findById(postId).select('poll');
    if (!post || !post.poll || !Array.isArray(post.poll.options) || post.poll.options.length === 0) {
        throw createHttpError('Bài viết này không có cuộc bình chọn', 404);
    }

    if (optionIndex < 0 || optionIndex >= post.poll.options.length) {
        throw createHttpError('Lựa chọn bình chọn không tồn tại', 400);
    }

    if (post.poll.expiresAt && new Date(post.poll.expiresAt).getTime() <= Date.now()) {
        throw createHttpError('Cuộc bình chọn đã kết thúc', 400);
    }

    const userObjectId = new mongoose.Types.ObjectId(userId);

    // Atomic conditional update: guarantees each user can only vote once across all options
    const updated = await Post.findOneAndUpdate(
        {
            _id: postId,
            'poll.options.votes': { $ne: userObjectId },
        },
        {
            $addToSet: { [`poll.options.${optionIndex}.votes`]: userObjectId },
        },
        { new: true }
    ).select('poll');

    if (!updated) {
        throw createHttpError('Bạn đã tham gia bình chọn này rồi', 400);
    }

    return {
        message: 'Bình chọn thành công',
        poll: updated.poll,
    };
};

module.exports = {
    getPostsByUserId,
    getAllPosts,
    createPost,
    getNewsFeedForUser,
    toggleLike,
    toggleRepost,
    toggleBookmark,
    getSavedPosts,
    getPostsByHashtag,
    getTrendingTags,
    getSinglePostById,
    updatePost,
    deletePost,
    votePoll,
};
