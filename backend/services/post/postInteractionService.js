const mongoose = require('mongoose');
const Post = require('../../models/Post');
const User = require('../../models/User');
const { createHttpError, ensureObjectId } = require('../../utils/errorHelpers');
const { createNotification } = require('../notificationService');
const logger = require('../../utils/logger');
const { POST_POPULATE, attachCommentCounts } = require('./postHelpers');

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
    }).catch((err) => logger.error({ err: err.message }, 'Repost notification error'));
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
    }).catch((err) => logger.error({ err: err.message }, 'Like notification error'));
  }

  return {
    message: isLiked ? 'Unliked successfully' : 'Liked successfully',
    likes: post.likes,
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
  toggleLike,
  toggleRepost,
  toggleBookmark,
  getSavedPosts,
  votePoll,
};
