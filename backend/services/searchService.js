const Post = require('../models/Post');
const User = require('../models/User');

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const search = async ({ q, type, page = 1, limit = 15, currentUserId = null }) => {
    const skip = (page - 1) * limit;
    const results = {};
    const trimmed = String(q || '').trim();
    const cleanedTag = trimmed.replace(/^#+/, '').toLowerCase();
    const cleanedUser = trimmed.replace(/^@+/, '');

    let blockedIds = [];
    if (currentUserId) {
        const viewer = await User.findById(currentUserId).select('blockedUsers blockedBy').lean();
        if (viewer) {
            blockedIds = [
                ...(viewer.blockedUsers || []),
                ...(viewer.blockedBy || []),
            ];
        }
    }

    if (!type || type === 'users' || type === 'all') {
        const userRegex = new RegExp(escapeRegex(cleanedUser || trimmed), 'i');
        const userQuery = {
            $or: [{ username: userRegex }, { fullname: userRegex }],
            isSuspended: { $ne: true },
        };
        if (blockedIds.length > 0) {
            userQuery._id = { $nin: blockedIds };
        }

        const users = await User.find(userQuery)
            .select('_id username fullname avatar bio followers following isVerifiedBadge')
            .skip(skip)
            .limit(limit)
            .lean();

        const lowerQ = (cleanedUser || trimmed).toLowerCase();
        users.sort((a, b) => {
            const aExact = String(a.username || '').toLowerCase().startsWith(lowerQ) ? 1 : 0;
            const bExact = String(b.username || '').toLowerCase().startsWith(lowerQ) ? 1 : 0;
            return bExact - aExact;
        });

        results.users = users;
    }

    if (!type || type === 'posts' || type === 'all') {
        const postRegex = new RegExp(escapeRegex(trimmed), 'i');
        const tagRegex = cleanedTag ? new RegExp(escapeRegex(cleanedTag), 'i') : postRegex;
        const postQuery = {
            privacy: 'public',
            $or: [
                { content: postRegex },
                { quoteText: postRegex },
                { hashtags: tagRegex },
            ],
        };
        if (blockedIds.length > 0) {
            postQuery.user = { $nin: blockedIds };
        }

        const posts = await Post.find(postQuery)
            .populate('user', 'username fullname avatar isVerifiedBadge')
            .populate({
                path: 'repostOf',
                populate: { path: 'user', select: 'username fullname avatar isVerifiedBadge' },
            })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        results.posts = posts;
    }

    if (!type || type === 'hashtags' || type === 'all') {
        const tagRegex = new RegExp(escapeRegex(cleanedTag || trimmed), 'i');
        const matchStage = {
            privacy: 'public',
            hashtags: tagRegex,
        };
        if (blockedIds.length > 0) {
            matchStage.user = { $nin: blockedIds };
        }

        const hashtags = await Post.aggregate([
            { $match: matchStage },
            { $unwind: '$hashtags' },
            { $match: { hashtags: tagRegex } },
            { $group: { _id: '$hashtags', count: { $sum: 1 } } },
            { $sort: { count: -1, _id: 1 } },
            { $limit: limit },
            { $project: { _id: 0, tag: '$_id', count: 1 } },
        ]);

        results.hashtags = hashtags;
    }

    return {
        success: true,
        data: results,
        page,
        limit,
    };
};

module.exports = {
    search,
};
