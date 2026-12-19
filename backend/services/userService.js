const mongoose = require('mongoose');
const User = require('../models/User');
const Comment = require('../models/Comment');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { createNotification } = require('./notificationService');

const SAFE_USER_SELECT = '-password -refreshToken';

const getAllUsers = async () => User.find().select(SAFE_USER_SELECT);

const getUserByUsername = async (username) => {
    const user = await User.findOne({ username }).select(SAFE_USER_SELECT);
    if (!user) {
        throw createHttpError('User not found', 404);
    }
    return user;
};

const getMe = async (userId) => {
    ensureObjectId(userId, 'userId');

    const user = await User.findById(userId).select(SAFE_USER_SELECT);
    if (!user) {
        throw createHttpError('User not found', 404);
    }

    return user;
};

const updateUser = async ({ userId, updates }) => {
    ensureObjectId(userId, 'userId');

    const allowedUpdates = ['fullname', 'bio', 'avatar', 'coverImage'];
    const actualUpdates = {};

    Object.keys(updates).forEach((key) => {
        if (allowedUpdates.includes(key)) {
            actualUpdates[key] = updates[key];
        }
    });

    const user = await User.findByIdAndUpdate(userId, actualUpdates, { new: true }).select(SAFE_USER_SELECT);
    if (!user) {
        throw createHttpError('User not found', 404);
    }

    return user;
};

/**
 * Follow một người dùng với cơ chế Atomic Update và chống Race Condition
 */
const followUser = async ({ currentUserId, targetUserId }) => {
    ensureObjectId(currentUserId, 'currentUserId');
    ensureObjectId(targetUserId, 'targetUserId');

    // 1. Chặn người dùng tự follow chính mình
    if (currentUserId.toString() === targetUserId.toString()) {
        throw createHttpError('Bạn không thể tự theo dõi chính mình', 400);
    }

    // 2. Kiểm tra tài khoản hiện tại có tồn tại không
    const currentUserExists = await User.exists({ _id: currentUserId });
    if (!currentUserExists) {
        throw createHttpError('Tài khoản của bạn không tồn tại', 404);
    }

    // 3. Cập nhật Atomic: Dùng $addToSet đảm bảo không bao giờ bị trùng lặp ID
    // Điều kiện followers: { $ne: currentUserId } ngăn chặn ghi đè nếu đã theo dõi
    const updateTarget = await User.updateOne(
        { _id: targetUserId, followers: { $ne: currentUserId } },
        { $addToSet: { followers: currentUserId } }
    );

    // Nếu không khớp document nào (matchedCount === 0), phân loại lỗi cụ thể
    if (updateTarget.matchedCount === 0) {
        const targetExists = await User.exists({ _id: targetUserId });
        if (!targetExists) {
            throw createHttpError('Người dùng không tồn tại', 404);
        }
        throw createHttpError('Bạn đã theo dõi người dùng này rồi', 400);
    }

    // 4. Cập nhật atomic danh sách following của currentUser
    await User.updateOne(
        { _id: currentUserId },
        { $addToSet: { following: targetUserId } }
    );

    // 5. Gửi thông báo realtime (bất đồng bộ ngầm, không chặn phản hồi của client)
    createNotification({
        recipientId: targetUserId,
        senderId: currentUserId,
        type: 'follow',
    }).catch((err) => console.error('Follow notification error:', err));

    return { message: 'Theo dõi người dùng thành công' };
};

/**
 * Hủy theo dõi một người dùng với cơ chế Atomic Update
 */
const unfollowUser = async ({ currentUserId, targetUserId }) => {
    ensureObjectId(currentUserId, 'currentUserId');
    ensureObjectId(targetUserId, 'targetUserId');

    // 1. Chặn người dùng tự hủy follow chính mình
    if (currentUserId.toString() === targetUserId.toString()) {
        throw createHttpError('Bạn không thể tự hủy theo dõi chính mình', 400);
    }

    // 2. Cập nhật Atomic: Chỉ xóa nếu targetUser đang có currentUserId trong followers
    const updateTarget = await User.updateOne(
        { _id: targetUserId, followers: currentUserId },
        { $pull: { followers: currentUserId } }
    );

    if (updateTarget.matchedCount === 0) {
        const targetExists = await User.exists({ _id: targetUserId });
        if (!targetExists) {
            throw createHttpError('Người dùng không tồn tại', 404);
        }
        throw createHttpError('Bạn chưa theo dõi người dùng này', 400);
    }

    // 3. Cập nhật atomic danh sách following của currentUser
    await User.updateOne(
        { _id: currentUserId },
        { $pull: { following: targetUserId } }
    );

    return { message: 'Hủy theo dõi người dùng thành công' };
};

const getFollowers = async (userId) => {
    ensureObjectId(userId, 'userId');

    const user = await User.findById(userId).populate('followers', 'username fullname avatar');
    if (!user) {
        throw createHttpError('User not found', 404);
    }

    return user.followers;
};

const getFollowing = async (userId) => {
    ensureObjectId(userId, 'userId');

    const user = await User.findById(userId).populate('following', 'username fullname avatar');
    if (!user) {
        throw createHttpError('User not found', 404);
    }

    return user.following;
};

const getUserReplies = async (username) => {
    const user = await User.findOne({ username }).select('_id username fullname avatar');
    if (!user) {
        throw createHttpError('User not found', 404);
    }

    const replies = await Comment.find({ user: user._id })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate('user', 'username fullname avatar')
        .populate('replyTo', 'username fullname avatar')
        .populate({
            path: 'postId',
            select: 'content images createdAt user postType',
            populate: { path: 'user', select: 'username fullname avatar' },
        });

    return {
        message: 'Lấy danh sách trả lời thành công',
        data: replies,
    };
};

const blockUser = async ({ currentUserId, targetUserId }) => {
    ensureObjectId(currentUserId, 'currentUserId');
    ensureObjectId(targetUserId, 'targetUserId');

    if (currentUserId.toString() === targetUserId.toString()) {
        throw createHttpError('Bạn không thể tự chặn chính mình', 400);
    }

    const targetExists = await User.exists({ _id: targetUserId });
    if (!targetExists) {
        throw createHttpError('Người dùng không tồn tại', 404);
    }

    // Atomic block + two-way unfollow cleanup
    const [updatedCurrent] = await Promise.all([
        User.findByIdAndUpdate(
            currentUserId,
            {
                $addToSet: { blockedUsers: targetUserId },
                $pull: { following: targetUserId, followers: targetUserId },
            },
            { new: true }
        ).select('blockedUsers following followers'),
        User.updateOne(
            { _id: targetUserId },
            {
                $addToSet: { blockedBy: currentUserId },
                $pull: { following: currentUserId, followers: currentUserId },
            }
        ),
    ]);

    return {
        message: 'Đã chặn người dùng thành công',
        blockedUsers: updatedCurrent ? updatedCurrent.blockedUsers : [],
    };
};

const unblockUser = async ({ currentUserId, targetUserId }) => {
    ensureObjectId(currentUserId, 'currentUserId');
    ensureObjectId(targetUserId, 'targetUserId');

    const [updatedCurrent] = await Promise.all([
        User.findByIdAndUpdate(
            currentUserId,
            { $pull: { blockedUsers: targetUserId } },
            { new: true }
        ).select('blockedUsers'),
        User.updateOne(
            { _id: targetUserId },
            { $pull: { blockedBy: currentUserId } }
        ),
    ]);

    return {
        message: 'Đã bỏ chặn người dùng',
        blockedUsers: updatedCurrent ? updatedCurrent.blockedUsers : [],
    };
};

const muteUser = async ({ currentUserId, targetUserId }) => {
    ensureObjectId(currentUserId, 'currentUserId');
    ensureObjectId(targetUserId, 'targetUserId');

    if (currentUserId.toString() === targetUserId.toString()) {
        throw createHttpError('Bạn không thể tự tắt tiếng chính mình', 400);
    }

    const targetExists = await User.exists({ _id: targetUserId });
    if (!targetExists) {
        throw createHttpError('Người dùng không tồn tại', 404);
    }

    const updatedCurrent = await User.findByIdAndUpdate(
        currentUserId,
        { $addToSet: { mutedUsers: targetUserId } },
        { new: true }
    ).select('mutedUsers');

    return {
        message: 'Đã tắt tiếng người dùng này trên bảng tin của bạn',
        mutedUsers: updatedCurrent ? updatedCurrent.mutedUsers : [],
    };
};

const unmuteUser = async ({ currentUserId, targetUserId }) => {
    ensureObjectId(currentUserId, 'currentUserId');
    ensureObjectId(targetUserId, 'targetUserId');

    const updatedCurrent = await User.findByIdAndUpdate(
        currentUserId,
        { $pull: { mutedUsers: targetUserId } },
        { new: true }
    ).select('mutedUsers');

    return {
        message: 'Đã bật lại bài viết từ người dùng này',
        mutedUsers: updatedCurrent ? updatedCurrent.mutedUsers : [],
    };
};

const getSafetyLists = async (currentUserId) => {
    ensureObjectId(currentUserId, 'currentUserId');

    const user = await User.findById(currentUserId)
        .select('blockedUsers mutedUsers')
        .populate('blockedUsers', 'username fullname avatar')
        .populate('mutedUsers', 'username fullname avatar');

    if (!user) {
        throw createHttpError('User not found', 404);
    }

    return {
        message: 'Lấy danh sách an toàn thành công',
        blockedUsers: user.blockedUsers || [],
        mutedUsers: user.mutedUsers || [],
    };
};

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const suggestMentions = async ({ currentUserId, q = '', limit = 8 }) => {
    const safeLimit = Math.min(Math.max(Number(limit) || 8, 1), 15);
    const cleaned = String(q || '').trim().replace(/^@+/, '').slice(0, 40);

    let excludeIds = [];
    let followingSet = new Set();

    if (currentUserId && mongoose.Types.ObjectId.isValid(currentUserId)) {
        const viewer = await User.findById(currentUserId)
            .select('blockedUsers blockedBy following')
            .lean();
        if (viewer) {
            excludeIds = [
                ...(viewer.blockedUsers || []),
                ...(viewer.blockedBy || []),
            ];
            followingSet = new Set((viewer.following || []).map((id) => String(id)));
        }
    }

    const filter = {};
    if (excludeIds.length > 0) {
        filter._id = { $nin: excludeIds };
    }

    if (cleaned) {
        const regex = new RegExp(escapeRegex(cleaned), 'i');
        filter.$or = [{ username: regex }, { fullname: regex }];
    }

    // Fetch a slightly wider pool so we can rank prefix + following matches cleanly
    const candidates = await User.find(filter)
        .select('_id username fullname avatar')
        .limit(safeLimit * 4)
        .lean();

    const lowerQ = cleaned.toLowerCase();
    const ranked = candidates
        .map((u) => {
            const uname = String(u.username || '').toLowerCase();
            const fname = String(u.fullname || '').toLowerCase();
            const isFollowing = followingSet.has(String(u._id));
            const isSelf = currentUserId && String(u._id) === String(currentUserId);

            let score = 0;
            if (isFollowing) score += 20;
            if (isSelf) score -= 5;
            if (lowerQ) {
                if (uname === lowerQ) score += 100;
                else if (uname.startsWith(lowerQ)) score += 60;
                else if (fname.startsWith(lowerQ)) score += 40;
                else if (uname.includes(lowerQ)) score += 25;
                else if (fname.includes(lowerQ)) score += 15;
            }
            return {
                _id: u._id,
                username: u.username,
                fullname: u.fullname,
                avatar: u.avatar,
                isFollowing,
                _score: score,
            };
        })
        .sort((a, b) => b._score - a._score || String(a.username).localeCompare(String(b.username)))
        .slice(0, safeLimit)
        .map(({ _score, ...user }) => user);

    return { users: ranked };
};

module.exports = {
    getAllUsers,
    getUserByUsername,
    getMe,
    updateUser,
    followUser,
    unfollowUser,
    getFollowers,
    getFollowing,
    getUserReplies,
    blockUser,
    unblockUser,
    muteUser,
    unmuteUser,
    getSafetyLists,
    suggestMentions,
};
