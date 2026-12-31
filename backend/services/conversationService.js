const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { getIO } = require('./realtimeService');
const { notifyGroupAdded, notifyGroupMentions } = require('./notificationService');

const USER_PUBLIC_SELECT = '_id username fullname avatar isVerifiedBadge';
const REPLY_POPULATE_SELECT = '_id user1 content messageType isDeleted attachments';

const formatLastMessagePreview = (msg) => {
  if (!msg) return null;
  const senderId =
    msg.user1 && typeof msg.user1 === 'object' ? String(msg.user1._id) : String(msg.user1 || '');
  const senderName =
    msg.user1 && typeof msg.user1 === 'object' ? msg.user1.fullname || msg.user1.username : '';

  return {
    _id: String(msg._id),
    user1: senderId,
    senderName,
    content: msg.isDeleted ? 'Tin nhắn đã được thu hồi' : msg.content || '',
    messageType: msg.messageType || 'text',
    attachments: msg.isDeleted ? [] : msg.attachments || [],
    isDeleted: Boolean(msg.isDeleted),
    sentAt: msg.sentAt || msg.createdAt || null,
  };
};

const emitToParticipants = (participantIds, event, payload) => {
  const io = getIO();
  if (!io) return;
  participantIds.forEach((pid) => {
    io.to(String(pid)).emit(event, payload);
  });
};

const getUnifiedConversations = async (currentUserId) => {
  ensureObjectId(currentUserId, 'currentUserId');
  const currentObjectId = new mongoose.Types.ObjectId(currentUserId);

  const currentUser = await User.findById(currentObjectId).select('blockedUsers blockedBy').lean();
  const blockedIdSet = new Set(
    [...(currentUser?.blockedUsers || []), ...(currentUser?.blockedBy || [])].map(String)
  );

  // 1. Group conversations the user belongs to
  const groupDocs = await Conversation.find({
    type: 'group',
    participants: currentObjectId,
  })
    .populate('participants', USER_PUBLIC_SELECT)
    .populate({
      path: 'lastMessage',
      populate: { path: 'user1', select: USER_PUBLIC_SELECT },
    })
    .sort({ lastMessageAt: -1 })
    .lean();

  const groupIds = groupDocs.map((g) => g._id);
  const groupUnreadRows =
    groupIds.length > 0
      ? await Message.aggregate([
          {
            $match: {
              conversationId: { $in: groupIds },
              user1: { $ne: currentObjectId },
              readBy: { $ne: currentObjectId },
              messageType: { $ne: 'system' },
            },
          },
          { $group: { _id: '$conversationId', count: { $sum: 1 } } },
        ])
      : [];

  const groupUnreadMap = new Map(groupUnreadRows.map((r) => [String(r._id), r.count]));

  const groupItems = groupDocs.map((conv) => ({
    _id: String(conv._id),
    type: 'group',
    name: conv.name,
    avatar: conv.avatar || '',
    participants: conv.participants || [],
    admins: (conv.admins || []).map(String),
    createdBy: conv.createdBy ? String(conv.createdBy) : null,
    lastMessage: formatLastMessagePreview(conv.lastMessage),
    lastMessageAt: conv.lastMessageAt || conv.updatedAt || conv.createdAt,
    unreadCount: groupUnreadMap.get(String(conv._id)) || 0,
  }));

  // 2. Direct 1-1 conversations synthesized from existing messages (zero Atlas migration needed)
  const directAgg = await Message.aggregate([
    {
      $match: {
        conversationId: null,
        $or: [{ user1: currentObjectId }, { user2: currentObjectId }],
      },
    },
    { $sort: { _id: -1 } },
    {
      $group: {
        _id: {
          $cond: [{ $eq: ['$user1', currentObjectId] }, '$user2', '$user1'],
        },
        lastMessage: { $first: '$$ROOT' },
        unreadCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$user2', currentObjectId] },
                  { $ne: ['$isRead', true] },
                  { $ne: ['$messageType', 'system'] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  const partnerIds = directAgg
    .map((row) => row._id)
    .filter((id) => id && !blockedIdSet.has(String(id)));

  const partnerUsers =
    partnerIds.length > 0
      ? await User.find({ _id: { $in: partnerIds }, isSuspended: { $ne: true } })
          .select(USER_PUBLIC_SELECT)
          .lean()
      : [];
  const partnerMap = new Map(partnerUsers.map((u) => [String(u._id), u]));

  const directItems = directAgg
    .map((row) => {
      const partner = partnerMap.get(String(row._id));
      if (!partner) return null;
      const lastMsg = row.lastMessage;
      return {
        _id: `direct:${String(partner._id)}`,
        type: 'direct',
        friendId: String(partner._id),
        partner,
        name: partner.fullname,
        avatar: partner.avatar || '',
        lastMessage: formatLastMessagePreview(lastMsg),
        lastMessageAt: lastMsg?.sentAt || new Date(0),
        unreadCount: row.unreadCount || 0,
      };
    })
    .filter(Boolean);

  const combined = [...groupItems, ...directItems].sort(
    (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
  );

  return {
    message: 'Conversations fetched successfully',
    data: combined,
  };
};

const createGroupConversation = async ({ creatorId, name, participantIds, avatar = '' }) => {
  ensureObjectId(creatorId, 'creatorId');

  const uniqueParticipantIds = Array.from(
    new Set([String(creatorId), ...participantIds.map(String)])
  );
  const validUsers = await User.find({
    _id: { $in: uniqueParticipantIds },
    isSuspended: { $ne: true },
  })
    .select(USER_PUBLIC_SELECT)
    .lean();

  if (validUsers.length < 3) {
    throw createHttpError('Cần ít nhất 3 tài khoản hợp lệ để tạo nhóm trò chuyện', 400);
  }

  const creator = validUsers.find((u) => String(u._id) === String(creatorId));
  const finalParticipantIds = validUsers.map((u) => u._id);

  const conversation = await Conversation.create({
    type: 'group',
    name,
    avatar,
    participants: finalParticipantIds,
    admins: [creatorId],
    createdBy: creatorId,
    lastMessageAt: new Date(),
  });

  const welcomeMsg = await Message.create({
    user1: creatorId,
    user2: null,
    conversationId: conversation._id,
    content: `${creator?.fullname || 'Quản trị viên'} đã tạo nhóm "${name}"`,
    messageType: 'system',
    readBy: [creatorId],
  });

  conversation.lastMessage = welcomeMsg._id;
  conversation.lastMessageAt = welcomeMsg.sentAt;
  await conversation.save();

  const populated = await Conversation.findById(conversation._id)
    .populate('participants', USER_PUBLIC_SELECT)
    .populate({
      path: 'lastMessage',
      populate: { path: 'user1', select: USER_PUBLIC_SELECT },
    })
    .lean();

  const dto = {
    _id: String(populated._id),
    type: 'group',
    name: populated.name,
    avatar: populated.avatar || '',
    participants: populated.participants || [],
    admins: (populated.admins || []).map(String),
    createdBy: String(creatorId),
    lastMessage: formatLastMessagePreview(populated.lastMessage),
    lastMessageAt: populated.lastMessageAt,
    unreadCount: 0,
  };

  emitToParticipants(finalParticipantIds, 'group_created', dto);
  void notifyGroupAdded({
    recipientIds: finalParticipantIds,
    senderId: creatorId,
    conversationId: conversation._id,
  });

  return {
    message: 'Tạo nhóm trò chuyện thành công',
    data: dto,
  };
};

const ensureGroupMembership = async (conversationId, currentUserId, requireAdmin = false) => {
  ensureObjectId(conversationId, 'conversationId');
  ensureObjectId(currentUserId, 'currentUserId');

  const conv = await Conversation.findById(conversationId);
  if (!conv || conv.type !== 'group') {
    throw createHttpError('Không tìm thấy nhóm trò chuyện', 404);
  }

  const uid = String(currentUserId);
  const isMember = conv.participants.some((p) => String(p) === uid);
  if (!isMember) {
    throw createHttpError('Bạn không phải thành viên của nhóm này', 403);
  }

  if (requireAdmin && !conv.admins.some((a) => String(a) === uid)) {
    throw createHttpError('Chỉ quản trị viên nhóm mới có quyền thực hiện thao tác này', 403);
  }

  return conv;
};

const getGroupMessages = async ({ conversationId, currentUserId, limit = 20, before }) => {
  await ensureGroupMembership(conversationId, currentUserId);

  const query = { conversationId: new mongoose.Types.ObjectId(conversationId) };
  if (before) {
    ensureObjectId(before, 'before');
    query._id = { $lt: new mongoose.Types.ObjectId(before) };
  }

  const fetched = await Message.find(query)
    .populate('user1', USER_PUBLIC_SELECT)
    .populate('replyTo', REPLY_POPULATE_SELECT)
    .sort({ _id: -1 })
    .limit(limit);

  const messages = fetched.reverse().map((doc) => {
    const plain = doc.toObject();
    const senderObj = plain.user1 && typeof plain.user1 === 'object' ? plain.user1 : null;
    return {
      ...plain,
      user1: senderObj ? String(senderObj._id) : String(plain.user1),
      senderInfo: senderObj,
    };
  });

  const oldest = messages[0] || null;
  const hasMore = fetched.length === limit;

  return {
    message: 'Group messages fetched successfully',
    data: messages,
    pagination: {
      limit,
      hasMore,
      nextCursor: oldest ? String(oldest._id) : null,
    },
  };
};

const sendGroupMessage = async ({
  conversationId,
  senderId,
  content = '',
  attachments = [],
  messageType = 'text',
  replyTo = null,
  linkPreview = null,
}) => {
  const conv = await ensureGroupMembership(conversationId, senderId);

  const payload = {
    user1: senderId,
    user2: null,
    conversationId: conv._id,
    content,
    attachments,
    messageType: messageType || (attachments.length > 0 ? 'media' : 'text'),
    readBy: [senderId],
    ...(linkPreview ? { linkPreview } : {}),
  };
  if (replyTo) {
    payload.replyTo = replyTo;
  }

  const created = await Message.create(payload);
  await created.populate('user1', USER_PUBLIC_SELECT);
  if (replyTo) {
    await created.populate('replyTo', REPLY_POPULATE_SELECT);
  }

  conv.lastMessage = created._id;
  conv.lastMessageAt = created.sentAt;
  await conv.save();

  const plain = created.toObject();
  const senderObj = plain.user1 && typeof plain.user1 === 'object' ? plain.user1 : null;
  const dto = {
    ...plain,
    user1: senderObj ? String(senderObj._id) : String(plain.user1),
    senderInfo: senderObj,
  };

  emitToParticipants(conv.participants, 'receiveGroupMessage', dto);
  if (content && content.includes('@')) {
    void notifyGroupMentions({
      content,
      senderId,
      conversationId: conv._id,
      participantIds: conv.participants,
    });
  }

  return {
    message: 'Group message sent successfully',
    data: dto,
  };
};

const markGroupConversationAsRead = async ({ conversationId, currentUserId }) => {
  await ensureGroupMembership(conversationId, currentUserId);
  const currentObjectId = new mongoose.Types.ObjectId(currentUserId);

  const result = await Message.updateMany(
    {
      conversationId: new mongoose.Types.ObjectId(conversationId),
      user1: { $ne: currentObjectId },
      readBy: { $ne: currentObjectId },
      messageType: { $ne: 'system' },
    },
    {
      $addToSet: { readBy: currentObjectId },
    }
  );

  return {
    message: 'Group conversation marked as read',
    data: {
      modifiedCount: result.modifiedCount,
    },
  };
};

const updateGroupConversation = async ({ conversationId, currentUserId, name, avatar }) => {
  const conv = await ensureGroupMembership(conversationId, currentUserId, true);
  if (name !== undefined) conv.name = name;
  if (avatar !== undefined) conv.avatar = avatar;
  await conv.save();

  const populated = await Conversation.findById(conv._id)
    .populate('participants', USER_PUBLIC_SELECT)
    .lean();

  const payload = {
    _id: String(populated._id),
    name: populated.name,
    avatar: populated.avatar || '',
    participants: populated.participants || [],
    admins: (populated.admins || []).map(String),
  };

  emitToParticipants(conv.participants, 'group_updated', payload);

  return {
    message: 'Cập nhật thông tin nhóm thành công',
    data: payload,
  };
};

const addGroupMembers = async ({ conversationId, currentUserId, memberIds }) => {
  const conv = await ensureGroupMembership(conversationId, currentUserId, true);

  const existingSet = new Set(conv.participants.map(String));
  const candidates = memberIds.filter((id) => !existingSet.has(String(id)));
  if (candidates.length === 0) {
    throw createHttpError('Các thành viên đã chọn đều đã ở trong nhóm', 400);
  }
  if (conv.participants.length + candidates.length > 50) {
    throw createHttpError('Mỗi nhóm chỉ hỗ trợ tối đa 50 thành viên', 400);
  }

  const validNewUsers = await User.find({
    _id: { $in: candidates },
    isSuspended: { $ne: true },
  })
    .select(USER_PUBLIC_SELECT)
    .lean();

  if (validNewUsers.length === 0) {
    throw createHttpError('Không tìm thấy tài khoản hợp lệ để thêm vào nhóm', 404);
  }

  const addedIds = validNewUsers.map((u) => u._id);
  conv.participants.push(...addedIds);

  const sysMsg = await Message.create({
    user1: currentUserId,
    user2: null,
    conversationId: conv._id,
    content: `Đã thêm ${validNewUsers.map((u) => u.fullname).join(', ')} vào nhóm`,
    messageType: 'system',
    readBy: [currentUserId],
  });
  conv.lastMessage = sysMsg._id;
  conv.lastMessageAt = sysMsg.sentAt;
  await conv.save();

  const populated = await Conversation.findById(conv._id)
    .populate('participants', USER_PUBLIC_SELECT)
    .lean();

  const payload = {
    _id: String(populated._id),
    name: populated.name,
    avatar: populated.avatar || '',
    participants: populated.participants || [],
    admins: (populated.admins || []).map(String),
  };

  emitToParticipants(conv.participants, 'group_updated', payload);
  emitToParticipants(conv.participants, 'receiveGroupMessage', sysMsg.toObject());
  void notifyGroupAdded({
    recipientIds: addedIds,
    senderId: currentUserId,
    conversationId: conv._id,
  });

  return {
    message: 'Thêm thành viên thành công',
    data: payload,
  };
};

const removeOrLeaveGroupMember = async ({ conversationId, currentUserId, targetMemberId }) => {
  const isSelfLeave = String(currentUserId) === String(targetMemberId);
  const conv = await ensureGroupMembership(conversationId, currentUserId, !isSelfLeave);

  const targetExists = conv.participants.some((p) => String(p) === String(targetMemberId));
  if (!targetExists) {
    throw createHttpError('Thành viên này không có trong nhóm', 404);
  }

  const targetUser = await User.findById(targetMemberId).select('fullname username').lean();
  const previousParticipants = conv.participants.map(String);

  conv.participants = conv.participants.filter((p) => String(p) !== String(targetMemberId));
  conv.admins = conv.admins.filter((a) => String(a) !== String(targetMemberId));

  if (conv.participants.length === 0) {
    await Promise.all([
      Message.deleteMany({ conversationId: conv._id }),
      Conversation.deleteOne({ _id: conv._id }),
    ]);
    emitToParticipants(previousParticipants, 'group_removed', {
      conversationId: String(conv._id),
      removedUserId: String(targetMemberId),
    });
    return { message: 'Đã rời và giải tán nhóm trống', data: { deleted: true } };
  }

  if (conv.admins.length === 0) {
    conv.admins.push(conv.participants[0]);
  }

  const actionText = isSelfLeave
    ? `${targetUser?.fullname || 'Một thành viên'} đã rời khỏi nhóm`
    : `${targetUser?.fullname || 'Một thành viên'} đã bị mời khỏi nhóm`;

  const sysMsg = await Message.create({
    user1: currentUserId,
    user2: null,
    conversationId: conv._id,
    content: actionText,
    messageType: 'system',
    readBy: [currentUserId],
  });
  conv.lastMessage = sysMsg._id;
  conv.lastMessageAt = sysMsg.sentAt;
  await conv.save();

  const populated = await Conversation.findById(conv._id)
    .populate('participants', USER_PUBLIC_SELECT)
    .lean();

  const payload = {
    _id: String(populated._id),
    name: populated.name,
    avatar: populated.avatar || '',
    participants: populated.participants || [],
    admins: (populated.admins || []).map(String),
  };

  emitToParticipants(conv.participants, 'group_updated', payload);
  emitToParticipants(conv.participants, 'receiveGroupMessage', sysMsg.toObject());
  emitToParticipants([targetMemberId], 'group_removed', {
    conversationId: String(conv._id),
    removedUserId: String(targetMemberId),
  });

  return {
    message: isSelfLeave ? 'Bạn đã rời khỏi nhóm' : 'Đã xóa thành viên khỏi nhóm',
    data: payload,
  };
};

module.exports = {
  getUnifiedConversations,
  createGroupConversation,
  getGroupMessages,
  sendGroupMessage,
  markGroupConversationAsRead,
  updateGroupConversation,
  addGroupMembers,
  removeOrLeaveGroupMember,
};
