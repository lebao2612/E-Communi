const Post = require('../models/Post');
const User = require('../models/User');

const search = async ({ q, type, page = 1, limit = 15, currentUserId = null }) => {
    const skip = (page - 1) * limit;
    const results = {};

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
        const userQuery = { $text: { $search: q } };
        if (blockedIds.length > 0) {
            userQuery._id = { $nin: blockedIds };
        }

        const users = await User.find(
            userQuery,
            { score: { $meta: 'textScore' } }
        )
            .select('_id username fullname avatar bio followers following')
            .sort({ score: { $meta: 'textScore' } })
            .skip(skip)
            .limit(limit)
            .lean();

        results.users = users;
    }

    if (!type || type === 'posts' || type === 'all') {
        const postQuery = {
            $text: { $search: q },
            privacy: 'public',
        };
        if (blockedIds.length > 0) {
            postQuery.user = { $nin: blockedIds };
        }

        const posts = await Post.find(
            postQuery,
            { score: { $meta: 'textScore' } }
        )
            .populate('user', 'username fullname avatar')
            .sort({ score: { $meta: 'textScore' }, createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        results.posts = posts;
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
