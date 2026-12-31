const mongoose = require('mongoose');
const Story = require('../models/Story');
const User = require('../models/User');
const Message = require('../models/Message');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { createNotification } = require('./notificationService');
const { destroyCloudinaryUrls } = require('./cloudinaryCleanupService');
const { getIO } = require('./realtimeService');
const logger = require('../utils/logger');

const AUTHOR_SELECT = '_id username fullname avatar isVerifiedBadge';
const MAX_ACTIVE_STORIES_PER_USER = 10;
const STORY_TTL_MS = 24 * 60 * 60 * 1000;
const STORY_PURGE_GRACE_MS = 24 * 60 * 60 * 1000;
const OPPORTUNISTIC_SWEEP_INTERVAL_MS = 30 * 60 * 1000;
let lastOpportunisticSweepAt = 0;

const serializeStoryForViewer = (storyDoc, currentUserId) => {
  const uid = String(currentUserId);
  const authorId =
    storyDoc.user && typeof storyDoc.user === 'object'
      ? String(storyDoc.user._id)
      : String(storyDoc.user);
  const isOwner = authorId === uid;
  const viewers = Array.isArray(storyDoc.viewers) ? storyDoc.viewers : [];
  const reactions = Array.isArray(storyDoc.reactions) ? storyDoc.reactions : [];
  const viewedByMe = isOwner || viewers.some((v) => String(v.user) === uid);
  const myReactionObj = reactions.find((r) => String(r.user) === uid);

  return {
    _id: String(storyDoc._id),
    user: storyDoc.user,
    mediaUrl: storyDoc.mediaUrl || '',
    mediaType: storyDoc.mediaType,
    caption: storyDoc.caption || '',
    backgroundColor: storyDoc.backgroundColor,
    privacy: storyDoc.privacy,
    createdAt: storyDoc.createdAt,
    expiresAt: storyDoc.expiresAt,
    viewedByMe,
    viewersCount: viewers.length,
    reactionsCount: reactions.length,
    myReaction: myReactionObj ? myReactionObj.emoji : null,
  };
};

const getStoryFeed = async (currentUserId) => {
  ensureObjectId(currentUserId, 'currentUserId');
  const now = new Date();
  const currentObjectId = new mongoose.Types.ObjectId(currentUserId);

  const currentUser = await User.findById(currentObjectId)
    .select('following blockedUsers blockedBy mutedUsers')
    .lean();

  const followingIds = (currentUser?.following || [])
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const excludedIds = Array.from(
    new Set(
      [
        ...(currentUser?.blockedUsers || []),
        ...(currentUser?.blockedBy || []),
        ...(currentUser?.mutedUsers || []),
      ]
        .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
        .map(String)
    )
  ).map((id) => new mongoose.Types.ObjectId(id));

  const [suspendedUsers, privateUnfollowedUsers] = await Promise.all([
    User.find({ isSuspended: true }).select('_id').lean(),
    User.find({
      isPrivateAccount: true,
      _id: { $nin: [currentObjectId, ...followingIds] },
    })
      .select('_id')
      .lean(),
  ]);
  suspendedUsers.forEach((u) => excludedIds.push(u._id));
  privateUnfollowedUsers.forEach((u) => excludedIds.push(u._id));

  const visibilityOr = [
    { user: currentObjectId },
    { privacy: 'public' },
    { privacy: 'followers', user: { $in: followingIds } },
  ];

  const query = {
    expiresAt: { $gt: now },
    $or: visibilityOr,
  };
  if (excludedIds.length > 0) {
    query.user = { $nin: excludedIds };
  }

  const stories = await Story.find(query)
    .populate('user', AUTHOR_SELECT)
    .sort({ createdAt: 1 })
    .lean();

  const groupsMap = new Map();
  for (const story of stories) {
    if (!story.user || !story.user._id) continue;
    const authorId = String(story.user._id);
    const dto = serializeStoryForViewer(story, currentUserId);

    if (!groupsMap.has(authorId)) {
      groupsMap.set(authorId, {
        author: story.user,
        isOwn: authorId === String(currentUserId),
        stories: [],
        hasUnseen: false,
        latestAt: story.createdAt,
      });
    }

    const group = groupsMap.get(authorId);
    group.stories.push(dto);
    if (!dto.viewedByMe) {
      group.hasUnseen = true;
    }
    if (new Date(story.createdAt).getTime() > new Date(group.latestAt).getTime()) {
      group.latestAt = story.createdAt;
    }
  }

  const groups = Array.from(groupsMap.values()).sort((a, b) => {
    if (a.isOwn !== b.isOwn) return a.isOwn ? -1 : 1;
    if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
    return new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime();
  });

  return {
    message: 'Story feed fetched successfully',
    data: groups,
  };
};

const createStory = async ({
  userId,
  mediaUrl = '',
  mediaType = 'text',
  caption = '',
  backgroundColor,
  privacy = 'public',
}) => {
  ensureObjectId(userId, 'userId');

  const activeCount = await Story.countDocuments({
    user: userId,
    expiresAt: { $gt: new Date() },
  });
  if (activeCount >= MAX_ACTIVE_STORIES_PER_USER) {
    throw createHttpError(
      `Bạn chỉ có thể đăng tối đa ${MAX_ACTIVE_STORIES_PER_USER} tin hoạt động cùng lúc trong 24 giờ`,
      400
    );
  }

  const nowMs = Date.now();
  const created = await Story.create({
    user: userId,
    mediaUrl,
    mediaType,
    caption,
    backgroundColor,
    privacy,
    expiresAt: new Date(nowMs + STORY_TTL_MS),
    purgeAt: new Date(nowMs + STORY_TTL_MS + STORY_PURGE_GRACE_MS),
  });

  await created.populate('user', AUTHOR_SELECT);

  return {
    message: 'Đăng tin 24h thành công!',
    data: serializeStoryForViewer(created.toObject(), userId),
  };
};

const markStoryViewed = async ({ storyId, viewerId }) => {
  ensureObjectId(storyId, 'storyId');
  ensureObjectId(viewerId, 'viewerId');

  const story = await Story.findOne({ _id: storyId, expiresAt: { $gt: new Date() } }).select(
    'user viewers'
  );
  if (!story) {
    throw createHttpError('Tin đã hết hạn hoặc không tồn tại', 404);
  }

  if (String(story.user) === String(viewerId)) {
    return {
      message: 'Owner view ignored',
      data: { storyId: String(storyId), viewersCount: story.viewers.length },
    };
  }

  const viewerObjectId = new mongoose.Types.ObjectId(viewerId);
  const updated = await Story.findOneAndUpdate(
    {
      _id: storyId,
      'viewers.user': { $ne: viewerObjectId },
    },
    {
      $push: {
        viewers: { user: viewerObjectId, viewedAt: new Date() },
      },
    },
    { new: true }
  ).select('viewers');

  const viewersCount = updated ? updated.viewers.length : story.viewers.length;

  return {
    message: 'Story marked as viewed',
    data: { storyId: String(storyId), viewersCount },
  };
};

const reactToStory = async ({ storyId, userId, emoji }) => {
  ensureObjectId(storyId, 'storyId');
  ensureObjectId(userId, 'userId');

  const story = await Story.findOne({ _id: storyId, expiresAt: { $gt: new Date() } });
  if (!story) {
    throw createHttpError('Tin đã hết hạn hoặc không tồn tại', 404);
  }

  const uid = String(userId);
  const existingIdx = (story.reactions || []).findIndex((r) => String(r.user) === uid);
  let myReaction = emoji;

  if (existingIdx >= 0) {
    if (story.reactions[existingIdx].emoji === emoji) {
      story.reactions.splice(existingIdx, 1);
      myReaction = null;
    } else {
      story.reactions[existingIdx].emoji = emoji;
      story.reactions[existingIdx].createdAt = new Date();
    }
  } else {
    story.reactions.push({ user: userId, emoji, createdAt: new Date() });
  }

  await story.save();

  if (myReaction && String(story.user) !== uid) {
    try {
      await createNotification({
        recipientId: story.user,
        senderId: userId,
        type: 'story_react',
        storyId: story._id,
        reactionEmoji: myReaction,
      });
    } catch (err) {
      logger.warn(
        { err: err.message, storyId: String(story._id) },
        'Failed to send story reaction notification'
      );
    }
  }

  return {
    message: myReaction ? 'Đã thả cảm xúc cho tin' : 'Đã gỡ cảm xúc',
    data: {
      storyId: String(story._id),
      myReaction,
      reactionsCount: story.reactions.length,
    },
  };
};

const getStoryViewers = async ({ storyId, currentUserId }) => {
  ensureObjectId(storyId, 'storyId');
  ensureObjectId(currentUserId, 'currentUserId');

  const story = await Story.findById(storyId)
    .populate('viewers.user', AUTHOR_SELECT)
    .populate('reactions.user', AUTHOR_SELECT)
    .lean();

  if (!story) {
    throw createHttpError('Không tìm thấy tin', 404);
  }

  if (String(story.user) !== String(currentUserId)) {
    throw createHttpError('Chỉ tác giả mới có thể xem danh sách người đã xem tin', 403);
  }

  const reactionByUserId = new Map(
    (story.reactions || [])
      .filter((r) => r.user && r.user._id)
      .map((r) => [String(r.user._id), r.emoji])
  );

  const viewers = (story.viewers || [])
    .filter((v) => v.user && v.user._id)
    .sort((a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime())
    .map((v) => ({
      user: v.user,
      viewedAt: v.viewedAt,
      reaction: reactionByUserId.get(String(v.user._id)) || null,
    }));

  return {
    message: 'Story viewers fetched successfully',
    data: {
      storyId: String(story._id),
      viewersCount: viewers.length,
      reactionsCount: (story.reactions || []).length,
      viewers,
    },
  };
};

const deleteStory = async ({ storyId, currentUserId }) => {
  ensureObjectId(storyId, 'storyId');
  ensureObjectId(currentUserId, 'currentUserId');

  const story = await Story.findById(storyId).select('user mediaUrl');
  if (!story) {
    throw createHttpError('Không tìm thấy tin', 404);
  }

  if (String(story.user) !== String(currentUserId)) {
    throw createHttpError('Bạn không có quyền xóa tin này', 403);
  }

  await Story.deleteOne({ _id: storyId });
  if (story.mediaUrl) {
    void destroyCloudinaryUrls([story.mediaUrl]);
  }

  return {
    message: 'Đã xóa tin thành công',
    data: { storyId: String(storyId) },
  };
};

/**
 * Replies to an active Story by sending a direct 1-1 message containing a Story snapshot (Task B1).
 */
const replyToStory = async ({ storyId, senderId, content }) => {
  ensureObjectId(storyId, 'storyId');
  ensureObjectId(senderId, 'senderId');

  const cleanContent = typeof content === 'string' ? content.trim() : '';
  if (!cleanContent) {
    throw createHttpError('Vui lòng nhập nội dung phản hồi tin', 400);
  }

  const story = await Story.findOne({ _id: storyId, expiresAt: { $gt: new Date() } }).lean();
  if (!story) {
    throw createHttpError('Tin đã hết hạn hoặc không tồn tại', 404);
  }

  const ownerId = String(story.user);
  const uid = String(senderId);
  if (ownerId === uid) {
    throw createHttpError('Bạn không thể tự trả lời tin của chính mình', 400);
  }

  const sender = await User.findById(senderId).select('following blockedUsers blockedBy').lean();
  if (!sender) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  const blockedSet = new Set([
    ...(sender.blockedUsers || []).map(String),
    ...(sender.blockedBy || []).map(String),
  ]);
  if (blockedSet.has(ownerId)) {
    throw createHttpError('Không thể gửi tin nhắn vì một trong hai người đã chặn người kia', 403);
  }

  if (story.privacy === 'followers') {
    const isFollowing = (sender.following || []).some((id) => String(id) === ownerId);
    if (!isFollowing) {
      throw createHttpError('Bạn cần theo dõi người này để phản hồi tin riêng tư', 403);
    }
  }

  const newMessage = await Message.create({
    user1: senderId,
    user2: story.user,
    content: cleanContent,
    messageType: 'text',
    storyReply: {
      storyId: story._id,
      mediaUrl: story.mediaUrl || '',
      mediaType: story.mediaType || 'text',
      caption: (story.caption || '').slice(0, 160),
      backgroundColor: story.backgroundColor || '',
      ownerId: story.user,
      expiresAt: story.expiresAt,
    },
  });

  const io = getIO();
  if (io) {
    io.to(ownerId).emit('receiveMessage', newMessage);
    io.to(uid).emit('receiveMessage', newMessage);
  }

  return {
    message: 'Đã gửi phản hồi vào tin nhắn!',
    data: newMessage,
  };
};

/**
 * Cleans up Cloudinary assets for stories past their 24h visibility expiry (Task A3).
 * Safe & idempotent: marks mediaCleanedAt and deletes expired documents cleanly.
 */
const cleanupExpiredStoriesMedia = async ({
  batchSize = 100,
  purgeExpiredDocs = true,
  destroyFn = destroyCloudinaryUrls,
} = {}) => {
  const safeBatchSize = Math.min(Math.max(Number(batchSize) || 100, 1), 500);
  const now = new Date();

  const expiredStories = await Story.find({
    expiresAt: { $lte: now },
    mediaCleanedAt: null,
  })
    .select('_id mediaUrl')
    .limit(safeBatchSize)
    .lean();

  if (expiredStories.length === 0) {
    return {
      message: 'Không có tin hết hạn nào cần dọn dẹp',
      data: {
        scanned: 0,
        mediaUrlsFound: 0,
        cloudinaryAttempted: 0,
        cloudinaryDestroyed: 0,
        purgedDocuments: 0,
      },
    };
  }

  const ids = expiredStories.map((s) => s._id);
  const mediaUrls = expiredStories
    .map((s) => (typeof s.mediaUrl === 'string' ? s.mediaUrl.trim() : ''))
    .filter(Boolean);

  const cleanupResult =
    mediaUrls.length > 0 ? await destroyFn(mediaUrls) : { attempted: 0, destroyed: 0 };

  let purgedDocuments = 0;
  if (purgeExpiredDocs) {
    const deleteRes = await Story.deleteMany({ _id: { $in: ids } });
    purgedDocuments = deleteRes.deletedCount || 0;
  } else {
    await Story.updateMany({ _id: { $in: ids } }, { $set: { mediaCleanedAt: new Date() } });
  }

  logger.info(
    {
      scanned: expiredStories.length,
      mediaUrlsFound: mediaUrls.length,
      cloudinaryDestroyed: cleanupResult?.destroyed || 0,
      purgedDocuments,
    },
    '[StoryCleanup] Completed expired story media cleanup'
  );

  return {
    message: 'Đã dọn dẹp tài nguyên tin hết hạn thành công',
    data: {
      scanned: expiredStories.length,
      mediaUrlsFound: mediaUrls.length,
      cloudinaryAttempted: cleanupResult?.attempted || 0,
      cloudinaryDestroyed: cleanupResult?.destroyed || 0,
      purgedDocuments,
    },
  };
};

const triggerOpportunisticStoryCleanup = () => {
  const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);
  if (isTestEnv) return;
  const now = Date.now();
  if (now - lastOpportunisticSweepAt < OPPORTUNISTIC_SWEEP_INTERVAL_MS) return;
  lastOpportunisticSweepAt = now;
  void cleanupExpiredStoriesMedia({ batchSize: 50 }).catch((err) => {
    logger.warn({ err: err.message }, '[StoryCleanup] Opportunistic sweep failed');
  });
};

module.exports = {
  getStoryFeed,
  createStory,
  markStoryViewed,
  reactToStory,
  replyToStory,
  getStoryViewers,
  deleteStory,
  cleanupExpiredStoriesMedia,
  triggerOpportunisticStoryCleanup,
};
