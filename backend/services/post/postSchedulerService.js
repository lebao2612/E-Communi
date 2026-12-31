const mongoose = require('mongoose');
const Post = require('../../models/Post');
const { createHttpError, ensureObjectId } = require('../../utils/errorHelpers');
const { notifyMentionedUsers } = require('../../utils/textParser');
const logger = require('../../utils/logger');
const { POST_POPULATE } = require('./postHelpers');

const OPPORTUNISTIC_INTERVAL_MS = 60 * 1000;
let lastOpportunisticRunAt = 0;

/**
 * Publishes all scheduled posts whose scheduledAt <= now atomically and idempotently.
 */
const publishDueScheduledPosts = async ({ batchSize = 50 } = {}) => {
  const safeBatch = Math.min(Math.max(Number(batchSize) || 50, 1), 200);
  const now = new Date();

  const duePosts = await Post.find({
    status: 'scheduled',
    scheduledAt: { $lte: now },
  })
    .select('_id user content')
    .sort({ scheduledAt: 1 })
    .limit(safeBatch)
    .lean();

  const publishedIds = [];

  for (const candidate of duePosts) {
    const updated = await Post.findOneAndUpdate(
      { _id: candidate._id, status: 'scheduled' },
      { $set: { status: 'published', createdAt: now } },
      { new: true }
    );

    if (updated) {
      publishedIds.push(String(updated._id));
      notifyMentionedUsers({
        content: updated.content || '',
        senderId: updated.user,
        postId: updated._id,
      }).catch((err) => logger.error({ err: err.message }, 'Scheduled post mention notify error'));
    }
  }

  return {
    message:
      publishedIds.length > 0
        ? `Đã tự động xuất bản ${publishedIds.length} bài viết đến hạn`
        : 'Không có bài viết hẹn giờ nào đến hạn',
    publishedCount: publishedIds.length,
    postIds: publishedIds,
  };
};

/**
 * Throttled opportunistic publish trigger invoked on live feed reads.
 * Disabled in NODE_ENV=test and when DB is disconnected so unit tests remain deterministic.
 */
const triggerOpportunisticPublish = () => {
  if (process.env.NODE_ENV === 'test' || mongoose.connection.readyState !== 1) {
    return;
  }
  const now = Date.now();
  if (now - lastOpportunisticRunAt < OPPORTUNISTIC_INTERVAL_MS) {
    return;
  }
  lastOpportunisticRunAt = now;
  void publishDueScheduledPosts({ batchSize: 20 }).catch((err) => {
    logger.warn({ err: err.message }, 'Opportunistic scheduled post publish failed');
  });
};

const getMyDraftsAndScheduled = async (userId) => {
  ensureObjectId(userId, 'userId');

  const posts = await Post.find({
    user: userId,
    status: { $in: ['draft', 'scheduled'] },
  })
    .sort({ status: -1, scheduledAt: 1, createdAt: -1 })
    .populate(POST_POPULATE);

  return {
    message: 'Lấy danh sách bản nháp và bài hẹn giờ thành công',
    data: posts,
  };
};

const publishPostNow = async ({ postId, userId }) => {
  ensureObjectId(postId, 'postId');
  ensureObjectId(userId, 'userId');

  const post = await Post.findById(postId);
  if (!post) {
    throw createHttpError('Bài viết không tồn tại', 404);
  }
  if (String(post.user) !== String(userId)) {
    throw createHttpError('Bạn không có quyền xuất bản bài viết này', 403);
  }

  if (!post.status || post.status === 'published') {
    await post.populate(POST_POPULATE);
    return {
      message: 'Bài viết đã được xuất bản trước đó',
      post,
    };
  }

  post.status = 'published';
  post.scheduledAt = null;
  post.createdAt = new Date();
  await post.save();
  await post.populate(POST_POPULATE);

  notifyMentionedUsers({
    content: post.content || '',
    senderId: userId,
    postId: post._id,
  }).catch((err) => logger.error({ err: err.message }, 'Publish-now mention notify error'));

  return {
    message: 'Xuất bản bài viết thành công',
    post,
  };
};

module.exports = {
  publishDueScheduledPosts,
  triggerOpportunisticPublish,
  getMyDraftsAndScheduled,
  publishPostNow,
};
