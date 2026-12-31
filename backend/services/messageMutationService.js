const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { getIO } = require('./realtimeService');

const EDIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_PINNED_MESSAGES = 5;
const SENDER_SELECT = '_id username fullname avatar isVerifiedBadge';

const hydratePinnedList = async (messages = []) => {
  const valid = messages.filter((m) => m && !m.isDeleted);
  if (!valid.length) return [];
  const senderIds = Array.from(new Set(valid.map((m) => String(m.user1)).filter(Boolean)));
  const users = await User.find({ _id: { $in: senderIds } })
    .select(SENDER_SELECT)
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return valid.map((m) => ({
    _id: String(m._id),
    user1: String(m.user1),
    user2: m.user2 ? String(m.user2) : null,
    conversationId: m.conversationId ? String(m.conversationId) : null,
    content: m.content || '',
    attachments: m.attachments || [],
    messageType: m.messageType || 'text',
    editedAt: m.editedAt || null,
    pinnedAt: m.pinnedAt || null,
    pinnedBy: m.pinnedBy ? String(m.pinnedBy) : null,
    sentAt: m.sentAt,
    senderInfo: userMap.get(String(m.user1)) || null,
  }));
};

const emitToRoomList = (userIds, event, payload) => {
  const io = getIO();
  if (!io) return;
  Array.from(new Set(userIds.map(String))).forEach((uid) => {
    io.to(uid).emit(event, payload);
  });
};

const editMessage = async ({ messageId, currentUserId, content }) => {
  ensureObjectId(messageId, 'messageId');
  ensureObjectId(currentUserId, 'currentUserId');

  const cleanContent = typeof content === 'string' ? content.trim() : '';
  if (!cleanContent) {
    throw createHttpError('Nội dung tin nhắn không được để trống', 400);
  }
  if (cleanContent.length > 2000) {
    throw createHttpError('Nội dung tin nhắn tối đa 2000 ký tự', 400);
  }

  const msg = await Message.findById(messageId);
  if (!msg) {
    throw createHttpError('Không tìm thấy tin nhắn', 404);
  }

  if (String(msg.user1) !== String(currentUserId)) {
    throw createHttpError('Bạn chỉ có thể chỉnh sửa tin nhắn của chính mình', 403);
  }

  if (msg.isDeleted) {
    throw createHttpError('Không thể chỉnh sửa tin nhắn đã bị thu hồi', 400);
  }

  if (msg.messageType !== 'text') {
    throw createHttpError('Chỉ có thể chỉnh sửa tin nhắn văn bản', 400);
  }

  const sentTs = new Date(msg.sentAt).getTime();
  if (!Number.isFinite(sentTs) || Date.now() - sentTs > EDIT_WINDOW_MS) {
    throw createHttpError('Chỉ có thể chỉnh sửa tin nhắn trong vòng 15 phút sau khi gửi', 400);
  }

  msg.content = cleanContent;
  msg.editedAt = new Date();
  await msg.save();

  const eventData = {
    messageId: String(msg._id),
    conversationId: msg.conversationId ? String(msg.conversationId) : null,
    user1: String(msg.user1),
    user2: msg.user2 ? String(msg.user2) : null,
    content: msg.content,
    editedAt: msg.editedAt.toISOString(),
  };

  if (msg.conversationId) {
    const conv = await Conversation.findById(msg.conversationId).select('participants').lean();
    if (conv?.participants?.length) {
      emitToRoomList(conv.participants, 'message_edited', eventData);
    }
  } else {
    emitToRoomList([msg.user1, msg.user2].filter(Boolean), 'message_edited', eventData);
  }

  return {
    message: 'Đã chỉnh sửa tin nhắn',
    data: eventData,
  };
};

const getPinnedDirectMessages = async ({ currentUserId, friendId }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(friendId, 'friendId');
  if (String(currentUserId) === String(friendId)) {
    throw createHttpError('friendId không hợp lệ', 400);
  }

  const rows = await Message.find({
    conversationId: null,
    isDeleted: { $ne: true },
    pinnedAt: { $ne: null },
    $or: [
      { user1: currentUserId, user2: friendId },
      { user1: friendId, user2: currentUserId },
    ],
  })
    .sort({ pinnedAt: -1 })
    .limit(MAX_PINNED_MESSAGES)
    .lean();

  return {
    message: 'Lấy danh sách tin nhắn đã ghim thành công',
    data: await hydratePinnedList(rows),
  };
};

const togglePinDirectMessage = async ({ messageId, currentUserId, pin = true }) => {
  ensureObjectId(messageId, 'messageId');
  ensureObjectId(currentUserId, 'currentUserId');

  const msg = await Message.findById(messageId);
  if (!msg || msg.conversationId) {
    throw createHttpError('Không tìm thấy tin nhắn cá nhân', 404);
  }

  const uid = String(currentUserId);
  const isParticipant = String(msg.user1) === uid || String(msg.user2) === uid;
  if (!isParticipant) {
    throw createHttpError('Bạn không có quyền ghim tin nhắn trong cuộc trò chuyện này', 403);
  }

  if (msg.isDeleted || msg.messageType === 'system') {
    throw createHttpError('Không thể ghim tin nhắn này', 400);
  }

  const friendId = String(msg.user1) === uid ? String(msg.user2) : String(msg.user1);

  if (pin) {
    const existingPinned = await Message.find({
      conversationId: null,
      isDeleted: { $ne: true },
      pinnedAt: { $ne: null },
      _id: { $ne: msg._id },
      $or: [
        { user1: currentUserId, user2: friendId },
        { user1: friendId, user2: currentUserId },
      ],
    })
      .sort({ pinnedAt: -1 })
      .select('_id')
      .lean();

    if (existingPinned.length >= MAX_PINNED_MESSAGES) {
      const toUnpinIds = existingPinned.slice(MAX_PINNED_MESSAGES - 1).map((m) => m._id);
      await Message.updateMany(
        { _id: { $in: toUnpinIds } },
        { $set: { pinnedAt: null, pinnedBy: null } }
      );
    }

    msg.pinnedAt = new Date();
    msg.pinnedBy = currentUserId;
  } else {
    msg.pinnedAt = null;
    msg.pinnedBy = null;
  }
  await msg.save();

  const updated = await getPinnedDirectMessages({ currentUserId, friendId });
  emitToRoomList([msg.user1, msg.user2], 'direct_pinned_updated', {
    user1: String(msg.user1),
    user2: String(msg.user2),
    pinnedMessages: updated.data,
  });

  return {
    message: pin ? 'Đã ghim tin nhắn' : 'Đã bỏ ghim tin nhắn',
    data: updated.data,
  };
};

const getPinnedGroupMessages = async ({ conversationId, currentUserId }) => {
  ensureObjectId(conversationId, 'conversationId');
  ensureObjectId(currentUserId, 'currentUserId');

  const conv = await Conversation.findById(conversationId)
    .select('_id type participants pinnedMessages')
    .lean();
  if (!conv || conv.type !== 'group') {
    throw createHttpError('Không tìm thấy nhóm trò chuyện', 404);
  }
  const isMember = (conv.participants || []).some((p) => String(p) === String(currentUserId));
  if (!isMember) {
    throw createHttpError('Bạn không phải thành viên của nhóm này', 403);
  }

  const pinnedIds = Array.isArray(conv.pinnedMessages) ? conv.pinnedMessages : [];
  if (pinnedIds.length === 0) {
    return { message: 'Lấy danh sách tin nhắn đã ghim thành công', data: [] };
  }

  const rows = await Message.find({
    _id: { $in: pinnedIds },
    conversationId: conv._id,
    isDeleted: { $ne: true },
  }).lean();
  const rowMap = new Map(rows.map((r) => [String(r._id), r]));
  const ordered = pinnedIds.map((id) => rowMap.get(String(id))).filter(Boolean);

  return {
    message: 'Lấy danh sách tin nhắn đã ghim thành công',
    data: await hydratePinnedList(ordered),
  };
};

const togglePinGroupMessage = async ({ conversationId, messageId, currentUserId, pin = true }) => {
  ensureObjectId(conversationId, 'conversationId');
  ensureObjectId(messageId, 'messageId');
  ensureObjectId(currentUserId, 'currentUserId');

  const conv = await Conversation.findById(conversationId);
  if (!conv || conv.type !== 'group') {
    throw createHttpError('Không tìm thấy nhóm trò chuyện', 404);
  }

  const uid = String(currentUserId);
  const isMember = (conv.participants || []).some((p) => String(p) === uid);
  if (!isMember) {
    throw createHttpError('Bạn không phải thành viên của nhóm này', 403);
  }

  const msg = await Message.findOne({ _id: messageId, conversationId: conv._id });
  if (!msg) {
    throw createHttpError('Không tìm thấy tin nhắn trong nhóm này', 404);
  }
  if (msg.isDeleted || msg.messageType === 'system') {
    throw createHttpError('Không thể ghim tin nhắn này', 400);
  }

  const currentIds = (conv.pinnedMessages || []).map(String);
  let nextIds;
  if (pin) {
    nextIds = [String(msg._id), ...currentIds.filter((id) => id !== String(msg._id))];
    const dropped = nextIds.slice(MAX_PINNED_MESSAGES);
    nextIds = nextIds.slice(0, MAX_PINNED_MESSAGES);
    if (dropped.length > 0) {
      await Message.updateMany(
        { _id: { $in: dropped } },
        { $set: { pinnedAt: null, pinnedBy: null } }
      );
    }
    msg.pinnedAt = new Date();
    msg.pinnedBy = currentUserId;
  } else {
    nextIds = currentIds.filter((id) => id !== String(msg._id));
    msg.pinnedAt = null;
    msg.pinnedBy = null;
  }

  conv.pinnedMessages = nextIds;
  const actor = await User.findById(currentUserId).select('fullname username').lean();
  const actorName = actor?.fullname || actor?.username || 'Một thành viên';

  const sysMsg = await Message.create({
    user1: currentUserId,
    user2: null,
    conversationId: conv._id,
    content: pin ? `📌 ${actorName} đã ghim một tin nhắn` : `${actorName} đã bỏ ghim một tin nhắn`,
    messageType: 'system',
    readBy: [currentUserId],
  });

  conv.lastMessage = sysMsg._id;
  conv.lastMessageAt = sysMsg.sentAt;
  await Promise.all([msg.save(), conv.save()]);

  const updated = await getPinnedGroupMessages({ conversationId, currentUserId });
  emitToRoomList(conv.participants, 'conversation_pinned_updated', {
    conversationId: String(conv._id),
    pinnedMessages: updated.data,
  });
  emitToRoomList(conv.participants, 'receiveGroupMessage', sysMsg.toObject());

  return {
    message: pin ? 'Đã ghim tin nhắn trong nhóm' : 'Đã bỏ ghim tin nhắn trong nhóm',
    data: updated.data,
  };
};

module.exports = {
  EDIT_WINDOW_MS,
  MAX_PINNED_MESSAGES,
  editMessage,
  getPinnedDirectMessages,
  togglePinDirectMessage,
  getPinnedGroupMessages,
  togglePinGroupMessage,
};
