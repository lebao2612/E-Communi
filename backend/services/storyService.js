const mongoose = require('mongoose');
const Story = require('../models/Story');
const User = require('../models/User');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { createNotification } = require('./notificationService');
const { destroyCloudinaryUrls } = require('./cloudinaryCleanupService');
const logger = require('../utils/logger');

const AUTHOR_SELECT = '_id username fullname avatar isVerifiedBadge';
const MAX_ACTIVE_STORIES_PER_USER = 10;
const STORY_TTL_MS = 24 * 60 * 60 * 1000;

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

  const suspendedUsers = await User.find({ isSuspended: true }).select('_id').lean();
  suspendedUsers.forEach((u) => excludedIds.push(u._id));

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

  const created = await Story.create({
    user: userId,
    mediaUrl,
    mediaType,
    caption,
    backgroundColor,
    privacy,
    expiresAt: new Date(Date.now() + STORY_TTL_MS),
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

module.exports = {
  getStoryFeed,
  createStory,
  markStoryViewed,
  reactToStory,
  getStoryViewers,
  deleteStory,
};
