const mongoose = require('mongoose');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');
const User = require('../models/User');
const { createHttpError, ensureObjectId } = require('../utils/errorHelpers');
const { escapeRegex, buildAccentInsensitiveRegex } = require('../utils/textNormalize');

const URL_EXTRACT_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;
const VALID_MEDIA_TABS = new Set(['media', 'files', 'links']);
const SENDER_SELECT = '_id username fullname avatar isVerifiedBadge';

const assertGroupMember = async (conversationId, currentUserId) => {
  ensureObjectId(conversationId, 'conversationId');
  ensureObjectId(currentUserId, 'currentUserId');

  const conv = await Conversation.findById(conversationId).select('_id type participants').lean();
  if (!conv || conv.type !== 'group') {
    throw createHttpError('Không tìm thấy nhóm trò chuyện', 404);
  }
  const isMember = (conv.participants || []).some((id) => String(id) === String(currentUserId));
  if (!isMember) {
    throw createHttpError('Bạn không phải thành viên của nhóm này', 403);
  }
  return conv;
};

const attachSenderInfo = async (messages = []) => {
  if (!messages.length) return [];
  const senderIds = Array.from(new Set(messages.map((m) => String(m.user1)).filter(Boolean)));
  const users = await User.find({ _id: { $in: senderIds } })
    .select(SENDER_SELECT)
    .lean();
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return messages.map((m) => ({
    ...m,
    _id: String(m._id),
    user1: String(m.user1),
    user2: m.user2 ? String(m.user2) : null,
    conversationId: m.conversationId ? String(m.conversationId) : null,
    senderInfo: userMap.get(String(m.user1)) || null,
  }));
};

const buildSearchFilter = (scopeFilter, rawQuery) => {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) {
    throw createHttpError('Vui lòng nhập từ khóa tìm kiếm', 400);
  }
  if (trimmed.length > 100) {
    throw createHttpError('Từ khóa tìm kiếm tối đa 100 ký tự', 400);
  }

  const regex = buildAccentInsensitiveRegex(trimmed) || new RegExp(escapeRegex(trimmed), 'i');
  return {
    ...scopeFilter,
    isDeleted: { $ne: true },
    messageType: { $ne: 'system' },
    $or: [{ content: regex }, { 'attachments.name': regex }],
  };
};

const searchDirectMessages = async ({ currentUserId, friendId, q, limit = 30 }) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(friendId, 'friendId');
  if (String(currentUserId) === String(friendId)) {
    throw createHttpError('friendId không hợp lệ', 400);
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 50);
  const scopeFilter = {
    conversationId: null,
    $or: [
      { user1: currentUserId, user2: friendId },
      { user1: friendId, user2: currentUserId },
    ],
  };
  const query = buildSearchFilter({}, q);
  const combined = {
    $and: [scopeFilter, query],
  };

  const rows = await Message.find(combined).sort({ _id: -1 }).limit(safeLimit).lean();
  const data = await attachSenderInfo(rows);

  return {
    message: 'Tìm kiếm tin nhắn thành công',
    data,
    total: data.length,
  };
};

const searchGroupMessages = async ({ conversationId, currentUserId, q, limit = 30 }) => {
  await assertGroupMember(conversationId, currentUserId);
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 50);

  const combined = buildSearchFilter({ conversationId }, q);
  const rows = await Message.find(combined).sort({ _id: -1 }).limit(safeLimit).lean();
  const data = await attachSenderInfo(rows);

  return {
    message: 'Tìm kiếm tin nhắn nhóm thành công',
    data,
    total: data.length,
  };
};

const querySharedMedia = async ({ scopeFilter, tab = 'media', limit = 30, before = null }) => {
  const safeTab = VALID_MEDIA_TABS.has(tab) ? tab : 'media';
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 60);

  const tabCondition =
    safeTab === 'media'
      ? { 'attachments.type': { $in: ['image', 'video'] } }
      : safeTab === 'files'
        ? { 'attachments.type': { $in: ['file', 'audio'] } }
        : { content: /https?:\/\/[^\s<>"{}|\\^`[\]]+/i };

  const conditions = [
    scopeFilter,
    {
      isDeleted: { $ne: true },
      messageType: { $ne: 'system' },
      ...tabCondition,
    },
  ];

  if (before) {
    ensureObjectId(before, 'before');
    conditions.push({ _id: { $lt: new mongoose.Types.ObjectId(before) } });
  }

  const rows = await Message.find({ $and: conditions })
    .select('_id user1 content attachments sentAt')
    .sort({ _id: -1 })
    .limit(safeLimit + 1)
    .lean();

  const hasMore = rows.length > safeLimit;
  const pageRows = hasMore ? rows.slice(0, safeLimit) : rows;
  const nextCursor =
    hasMore && pageRows.length > 0 ? String(pageRows[pageRows.length - 1]._id) : null;

  const items = [];
  if (safeTab === 'media' || safeTab === 'files') {
    const allowedTypes =
      safeTab === 'media' ? new Set(['image', 'video']) : new Set(['file', 'audio']);
    for (const msg of pageRows) {
      for (const att of msg.attachments || []) {
        if (!allowedTypes.has(att.type)) continue;
        items.push({
          id: `${String(msg._id)}-${items.length}`,
          messageId: String(msg._id),
          senderId: String(msg.user1),
          url: att.url,
          type: att.type,
          name: att.name || '',
          size: att.size || 0,
          mimeType: att.mimeType || '',
          duration: att.duration || 0,
          sentAt: msg.sentAt,
        });
      }
    }
  } else {
    for (const msg of pageRows) {
      const matches = String(msg.content || '').match(URL_EXTRACT_REGEX) || [];
      const seenInMsg = new Set();
      for (const rawUrl of matches) {
        const cleaned = rawUrl.replace(/[.,;:!?)]+$/, '');
        if (!cleaned || seenInMsg.has(cleaned)) continue;
        seenInMsg.add(cleaned);
        let host = cleaned;
        try {
          host = new URL(cleaned).hostname.replace(/^www\./, '');
        } catch {
          // keep fallback
        }
        items.push({
          id: `${String(msg._id)}-${items.length}`,
          messageId: String(msg._id),
          senderId: String(msg.user1),
          url: cleaned,
          host,
          snippet: String(msg.content || '').slice(0, 140),
          sentAt: msg.sentAt,
        });
      }
    }
  }

  return {
    message: 'Lấy kho lưu trữ hội thoại thành công',
    tab: safeTab,
    data: items,
    pagination: {
      limit: safeLimit,
      hasMore,
      nextCursor,
    },
  };
};

const getDirectSharedMedia = async ({
  currentUserId,
  friendId,
  tab = 'media',
  limit = 30,
  before = null,
}) => {
  ensureObjectId(currentUserId, 'currentUserId');
  ensureObjectId(friendId, 'friendId');
  if (String(currentUserId) === String(friendId)) {
    throw createHttpError('friendId không hợp lệ', 400);
  }

  return querySharedMedia({
    scopeFilter: {
      conversationId: null,
      $or: [
        { user1: currentUserId, user2: friendId },
        { user1: friendId, user2: currentUserId },
      ],
    },
    tab,
    limit,
    before,
  });
};

const getGroupSharedMedia = async ({
  conversationId,
  currentUserId,
  tab = 'media',
  limit = 30,
  before = null,
}) => {
  await assertGroupMember(conversationId, currentUserId);
  return querySharedMedia({
    scopeFilter: { conversationId },
    tab,
    limit,
    before,
  });
};

module.exports = {
  searchDirectMessages,
  searchGroupMessages,
  getDirectSharedMedia,
  getGroupSharedMedia,
};
