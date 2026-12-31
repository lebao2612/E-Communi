const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { getIO } = require('./realtimeService');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { extractMentions } = require('../utils/textParser');
const logger = require('../utils/logger');

const DEFAULT_NOTIFICATION_PREFS = {
  likes: true,
  comments: true,
  follows: true,
  mentions: true,
  stories: true,
  groups: true,
};

const PREF_KEY_BY_TYPE = {
  like: 'likes',
  comment: 'comments',
  reply_comment: 'comments',
  repost: 'comments',
  follow: 'follows',
  follow_request: 'follows',
  follow_accepted: 'follows',
  mention: 'mentions',
  group_mention: 'mentions',
  story_react: 'stories',
  group_added: 'groups',
};

const GROUPABLE_TYPES = new Set(['like', 'comment', 'repost', 'story_react', 'follow']);
const GROUP_WINDOW_MS = 24 * 60 * 60 * 1000;

const isNotificationAllowedForRecipient = async (recipientId, type) => {
  const prefKey = PREF_KEY_BY_TYPE[type];
  if (!prefKey) return true; // missed_call etc. always allowed
  const recipient = await User.findById(recipientId).select('notificationPreferences').lean();
  if (!recipient || !recipient.notificationPreferences) return true;
  return recipient.notificationPreferences[prefKey] !== false;
};

/**
 * Create a new notification and emit realtime Socket.IO event if recipient is online
 */
const createNotification = async ({
  recipientId,
  senderId,
  type,
  postId = null,
  commentId = null,
  storyId = null,
  conversationId = null,
  reactionEmoji = null,
}) => {
  if (!recipientId || !senderId || !type) return null;

  // Don't notify oneself
  if (recipientId.toString() === senderId.toString()) {
    return null;
  }

  const allowed = await isNotificationAllowedForRecipient(recipientId, type);
  if (!allowed) {
    return null;
  }

  // Prevent duplicate unread notifications of the same type for the same item within short time
  if (type === 'like' && postId) {
    const existingLikeNotif = await Notification.findOne({
      recipient: recipientId,
      sender: senderId,
      type: 'like',
      post: postId,
    });
    if (existingLikeNotif) {
      existingLikeNotif.createdAt = new Date();
      existingLikeNotif.read = false;
      await existingLikeNotif.save();
      await existingLikeNotif.populate('sender', 'username fullname avatar');
      await existingLikeNotif.populate('post', 'content images');

      const io = getIO();
      if (io) {
        io.to(recipientId.toString()).emit('new_notification', existingLikeNotif);
      }
      return existingLikeNotif;
    }
  }

  if (type === 'story_react' && storyId) {
    const existingStoryNotif = await Notification.findOne({
      recipient: recipientId,
      sender: senderId,
      type: 'story_react',
      story: storyId,
    });
    if (existingStoryNotif) {
      existingStoryNotif.reactionEmoji = reactionEmoji;
      existingStoryNotif.createdAt = new Date();
      existingStoryNotif.read = false;
      await existingStoryNotif.save();
      await existingStoryNotif.populate('sender', 'username fullname avatar');

      const io = getIO();
      if (io) {
        io.to(recipientId.toString()).emit('new_notification', existingStoryNotif);
      }
      return existingStoryNotif;
    }
  }

  const notification = new Notification({
    recipient: recipientId,
    sender: senderId,
    type,
    post: postId,
    comment: commentId,
    story: storyId,
    conversation: conversationId,
    reactionEmoji,
  });

  await notification.save();
  await notification.populate('sender', 'username fullname avatar');
  if (postId) {
    await notification.populate('post', 'content images');
  }
  if (conversationId) {
    await notification.populate('conversation', '_id name avatar');
  }

  // Realtime push notification via Socket.IO
  const io = getIO();
  if (io) {
    io.to(recipientId.toString()).emit('new_notification', notification);
  }

  return notification;
};

const buildGroupKey = (notif) => {
  if (!GROUPABLE_TYPES.has(notif.type)) return null;
  if (notif.type === 'follow') return 'follow';
  if (notif.type === 'story_react' && notif.story) return `story_react:${String(notif.story)}`;
  const postId = notif.post && typeof notif.post === 'object' ? notif.post._id : notif.post || null;
  if (postId) return `${notif.type}:post:${String(postId)}`;
  return null;
};

const groupNotificationItems = (rawItems = []) => {
  const buckets = [];
  const keyToBucketIdx = new Map();

  for (const doc of rawItems) {
    const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
    const key = buildGroupKey(plain);
    const createdTs = new Date(plain.createdAt).getTime();

    if (key && keyToBucketIdx.has(key)) {
      const existing = buckets[keyToBucketIdx.get(key)];
      const anchorTs = new Date(existing.createdAt).getTime();
      if (Math.abs(anchorTs - createdTs) <= GROUP_WINDOW_MS) {
        existing.groupedIds.push(String(plain._id));
        existing.groupCount += 1;
        if (!plain.read) {
          existing.read = false;
        }
        const senderObj = plain.sender;
        if (
          senderObj &&
          senderObj._id &&
          !existing.groupSenders.some((s) => String(s._id) === String(senderObj._id))
        ) {
          existing.groupSenders.push(senderObj);
        }
        continue;
      }
    }

    const entry = {
      ...plain,
      groupCount: 1,
      groupSenders: plain.sender ? [plain.sender] : [],
      groupedIds: [String(plain._id)],
    };
    const idx = buckets.length;
    buckets.push(entry);
    if (key) {
      keyToBucketIdx.set(key, idx);
    }
  }

  return buckets.map((b) => ({
    ...b,
    groupSenders: b.groupSenders.slice(0, 3),
  }));
};

/**
 * Get paginated notifications for user (supports filter=all|unread|mentions & grouped=true)
 */
const getNotificationsForUser = async ({
  userId,
  page = 1,
  limit = 20,
  filter = 'all',
  grouped = false,
}) => {
  ensureObjectId(userId, 'userId');
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50);
  const skip = (safePage - 1) * safeLimit;

  const query = { recipient: userId };
  if (filter === 'unread') {
    query.read = false;
  } else if (filter === 'mentions') {
    query.type = { $in: ['mention', 'group_mention'] };
  }

  const fetchLimit = grouped ? Math.min(safeLimit * 3, 120) : safeLimit;
  const fetchSkip = grouped ? 0 : skip;

  const [rawNotifications, total, unreadCount] = await Promise.all([
    Notification.find(query)
      .sort({ createdAt: -1 })
      .skip(fetchSkip)
      .limit(fetchLimit)
      .populate('sender', 'username fullname avatar')
      .populate('post', 'content images')
      .populate('conversation', '_id name avatar'),
    Notification.countDocuments(query),
    Notification.countDocuments({ recipient: userId, read: false }),
  ]);

  const notifications = grouped
    ? groupNotificationItems(rawNotifications).slice(skip, skip + safeLimit)
    : rawNotifications;

  return {
    notifications,
    unreadCount,
    page: safePage,
    totalPages: Math.ceil(total / safeLimit),
    total,
    filter,
    grouped: Boolean(grouped),
  };
};

/**
 * Get unread notification count
 */
const getUnreadCount = async (userId) => {
  ensureObjectId(userId, 'userId');
  const unreadCount = await Notification.countDocuments({ recipient: userId, read: false });
  return { unreadCount };
};

/**
 * Mark a single notification (or a grouped batch of notification IDs) as read
 */
const markAsRead = async ({ userId, notificationId, ids = [] }) => {
  ensureObjectId(userId, 'userId');
  ensureObjectId(notificationId, 'notificationId');

  const validExtraIds = Array.isArray(ids)
    ? ids.filter((id) => typeof id === 'string' && mongoose.Types.ObjectId.isValid(id))
    : [];

  if (validExtraIds.length > 1) {
    const uniqueIds = Array.from(new Set([String(notificationId), ...validExtraIds]));
    await Notification.updateMany(
      { _id: { $in: uniqueIds }, recipient: userId },
      { $set: { read: true } }
    );
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: userId },
    { read: true },
    { new: true }
  )
    .populate('sender', 'username fullname avatar')
    .populate('post', 'content images')
    .populate('conversation', '_id name avatar');

  if (!notification) {
    throw createHttpError('Notification not found', 404);
  }

  const unreadCount = await Notification.countDocuments({ recipient: userId, read: false });

  return {
    notification,
    unreadCount,
  };
};

/**
 * Mark all unread notifications as read for user
 */
const markAllAsRead = async (userId) => {
  ensureObjectId(userId, 'userId');

  await Notification.updateMany({ recipient: userId, read: false }, { read: true });

  return {
    message: 'All notifications marked as read',
    unreadCount: 0,
  };
};

const getNotificationPreferences = async (userId) => {
  ensureObjectId(userId, 'userId');
  const user = await User.findById(userId).select('notificationPreferences').lean();
  if (!user) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }
  return {
    preferences: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...(user.notificationPreferences || {}),
    },
  };
};

const updateNotificationPreferences = async ({ userId, preferences = {} }) => {
  ensureObjectId(userId, 'userId');
  const updates = {};
  Object.keys(DEFAULT_NOTIFICATION_PREFS).forEach((key) => {
    if (typeof preferences[key] === 'boolean') {
      updates[`notificationPreferences.${key}`] = preferences[key];
    }
  });

  if (Object.keys(updates).length === 0) {
    throw createHttpError('Không có tùy chọn thông báo hợp lệ để cập nhật', 400);
  }

  const updated = await User.findByIdAndUpdate(userId, { $set: updates }, { new: true })
    .select('notificationPreferences')
    .lean();

  if (!updated) {
    throw createHttpError('Tài khoản không tồn tại', 404);
  }

  return {
    message: 'Đã cập nhật cài đặt thông báo',
    preferences: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...(updated.notificationPreferences || {}),
    },
  };
};

const notifyGroupAdded = async ({ recipientIds = [], senderId, conversationId }) => {
  const uniqueIds = Array.from(new Set(recipientIds.map(String))).filter(
    (id) => id !== String(senderId)
  );
  await Promise.all(
    uniqueIds.map((recipientId) =>
      createNotification({
        recipientId,
        senderId,
        type: 'group_added',
        conversationId,
      }).catch((err) => {
        logger.warn({ err: err.message, recipientId }, 'Failed to emit group_added notification');
      })
    )
  );
};

const notifyGroupMentions = async ({ content, senderId, conversationId, participantIds = [] }) => {
  const usernames = extractMentions(content);
  if (usernames.length === 0) return;

  const participantSet = new Set(participantIds.map(String));
  const mentionedUsers = await User.find({ username: { $in: usernames } })
    .select('_id')
    .lean();

  const targets = mentionedUsers
    .map((u) => String(u._id))
    .filter((uid) => uid !== String(senderId) && participantSet.has(uid));

  await Promise.all(
    targets.map((recipientId) =>
      createNotification({
        recipientId,
        senderId,
        type: 'group_mention',
        conversationId,
      }).catch((err) => {
        logger.warn({ err: err.message, recipientId }, 'Failed to emit group_mention notification');
      })
    )
  );
};

module.exports = {
  DEFAULT_NOTIFICATION_PREFS,
  createNotification,
  getNotificationsForUser,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  getNotificationPreferences,
  updateNotificationPreferences,
  notifyGroupAdded,
  notifyGroupMentions,
};
