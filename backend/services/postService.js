const mongoose = require('mongoose');

const Post = require('../models/Post');
const User = require('../models/User');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;

const getPostsByUserId = async (userId) => {
    ensureObjectId(userId, 'userId');

    const posts = await Post.find({ user: userId })
        .sort({ createdAt: 1 })
        .populate('user', 'username fullname avatar');

    return {
        message: 'Posts fetched by UserId successfully',
        data: posts,
    };
};

const getAllPosts = async () => {
    const posts = await Post.find()
        .populate('user', 'username fullname avatar');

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

const getNewsFeedForUser = async ({ userId, cursor = null, feed = 'all', limit = DEFAULT_LIMIT }) => {
    const currentUser = await User.findById(userId).select('following');
    const cursorFilter = buildCursorFilter(cursor);

    let baseQuery;
    if (!currentUser) {
        baseQuery = { privacy: 'public' };
    } else {
        const followingIds = currentUser.following || [];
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

    const finalQuery = cursorFilter ? { $and: [baseQuery, cursorFilter] } : baseQuery;

    // Fetch limit + 1 to determine hasMore without running an expensive countDocuments()
    const docs = await Post.find(finalQuery)
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit + 1)
        .populate('user', 'username fullname avatar');

    const hasMore = docs.length > limit;
    const posts = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor = hasMore && posts.length > 0 ? encodeCursor(posts[posts.length - 1]) : null;

    return {
        message: feed === 'following' ? 'Get following feed successfully' : 'Get news feed successfully',
        feed,
        data: posts,
        nextCursor,
        hasMore,
    };
};

const createPost = async ({ userId, content, images = [], privacy = 'public' }) => {
    ensureObjectId(userId, 'userId');

    const currentUser = await User.findById(userId);
    if (!currentUser) {
        throw createHttpError('User not found', 404);
    }

    const normalizedContent = typeof content === 'string' ? content.trim() : '';
    const normalizedImages = Array.isArray(images) ? images : [];

    if (!normalizedContent && normalizedImages.length === 0) {
        throw createHttpError('Content or images are required', 400);
    }

    const newPost = new Post({
        user: userId,
        content: normalizedContent,
        images: normalizedImages,
        privacy,
    });

    await newPost.save();
    await newPost.populate('user', 'username fullname avatar');

    return {
        message: 'Post created successfully',
        post: newPost,
    };
};

const { createNotification } = require('./notificationService');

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
        .populate('user', 'username fullname avatar')
        .populate({
            path: 'comments',
            populate: { path: 'user', select: 'username fullname avatar' },
        });

    if (!post) {
        throw createHttpError('Post not found', 404);
    }

    return {
        message: 'Post fetched successfully',
        post,
    };
};

module.exports = {
    getPostsByUserId,
    getAllPosts,
    createPost,
    getNewsFeedForUser,
    toggleLike,
    getSinglePostById,
};
