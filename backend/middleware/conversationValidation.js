const mongoose = require('mongoose');
const { createHttpError } = require('../utils/errorHelpers');
const { sanitizeLinkPreviewInput } = require('../services/linkPreviewService');

const VALID_ATTACHMENT_TYPES = new Set(['image', 'video', 'audio', 'file']);

const isValidObjectId = (value) =>
  typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);

const validateConversationIdParam = (req, res, next) => {
  const { conversationId } = req.params;
  if (!isValidObjectId(conversationId)) {
    return next(createHttpError('conversationId không hợp lệ', 400));
  }
  req.validated = { ...(req.validated || {}), conversationId };
  return next();
};

const validateMemberIdParam = (req, res, next) => {
  const { memberId } = req.params;
  if (!isValidObjectId(memberId)) {
    return next(createHttpError('memberId không hợp lệ', 400));
  }
  req.validated = { ...(req.validated || {}), memberId };
  return next();
};

const validateCreateGroupBody = (req, res, next) => {
  const { name, participantIds, avatar } = req.body || {};

  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (!cleanName || cleanName.length > 80) {
    return next(createHttpError('Tên nhóm phải từ 1 đến 80 ký tự', 400));
  }

  if (!Array.isArray(participantIds) || participantIds.length === 0) {
    return next(createHttpError('Vui lòng chọn ít nhất 2 thành viên để tạo nhóm', 400));
  }

  const uniqueOtherIds = Array.from(
    new Set(
      participantIds
        .map((id) => String(id || '').trim())
        .filter((id) => id && id !== String(req.userId))
    )
  );

  if (uniqueOtherIds.length < 2) {
    return next(
      createHttpError(
        'Nhóm trò chuyện cần tối thiểu 3 người (bạn và ít nhất 2 thành viên khác)',
        400
      )
    );
  }

  if (uniqueOtherIds.length > 49) {
    return next(createHttpError('Mỗi nhóm hỗ trợ tối đa 50 thành viên', 400));
  }

  if (uniqueOtherIds.some((id) => !isValidObjectId(id))) {
    return next(createHttpError('Danh sách thành viên chứa ID không hợp lệ', 400));
  }

  const cleanAvatar = typeof avatar === 'string' ? avatar.trim() : '';
  if (cleanAvatar && !/^https?:\/\//i.test(cleanAvatar)) {
    return next(createHttpError('URL ảnh đại diện nhóm không hợp lệ', 400));
  }

  req.validated = {
    ...(req.validated || {}),
    name: cleanName,
    participantIds: uniqueOtherIds,
    avatar: cleanAvatar,
  };
  return next();
};

const validateGroupMessagesQuery = (req, res, next) => {
  const { before } = req.query;
  const rawLimit = Number(req.query.limit ?? 20);
  const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 20;

  if (before !== undefined && !isValidObjectId(String(before))) {
    return next(createHttpError('Cursor before không hợp lệ', 400));
  }

  req.validated = {
    ...(req.validated || {}),
    limit,
    before: before ? String(before) : undefined,
  };
  return next();
};

const validateSendGroupMessageBody = (req, res, next) => {
  const { content, attachments, messageType, replyTo } = req.body || {};

  const normalizedContent = typeof content === 'string' ? content.trim() : '';
  const normalizedAttachments = [];

  if (attachments !== undefined) {
    if (!Array.isArray(attachments)) {
      return next(createHttpError('attachments phải là một mảng', 400));
    }
    if (attachments.length > 5) {
      return next(createHttpError('Tối đa 5 tệp đính kèm cho mỗi tin nhắn', 400));
    }
    for (const att of attachments) {
      if (!att || typeof att !== 'object' || typeof att.url !== 'string' || !att.url.trim()) {
        return next(createHttpError('Mỗi tệp đính kèm phải có url hợp lệ', 400));
      }
      if (!VALID_ATTACHMENT_TYPES.has(att.type)) {
        return next(createHttpError('Loại tệp đính kèm không hợp lệ', 400));
      }
      normalizedAttachments.push({
        url: att.url.trim(),
        type: att.type,
        name: typeof att.name === 'string' ? att.name.trim().slice(0, 200) : '',
        size: Number.isFinite(Number(att.size)) ? Number(att.size) : 0,
        mimeType: typeof att.mimeType === 'string' ? att.mimeType.trim().slice(0, 120) : '',
        duration:
          Number.isFinite(Number(att.duration)) && Number(att.duration) >= 0
            ? Number(att.duration)
            : 0,
      });
    }
  }

  if (!normalizedContent && normalizedAttachments.length === 0) {
    return next(createHttpError('Tin nhắn không được để trống', 400));
  }

  let normalizedReplyTo = null;
  if (replyTo !== undefined && replyTo !== null && replyTo !== '') {
    if (!isValidObjectId(String(replyTo))) {
      return next(createHttpError('replyTo không hợp lệ', 400));
    }
    normalizedReplyTo = String(replyTo);
  }

  req.validated = {
    ...(req.validated || {}),
    content: normalizedContent,
    attachments: normalizedAttachments,
    messageType:
      messageType && ['text', 'media'].includes(messageType)
        ? messageType
        : normalizedAttachments.length > 0
          ? 'media'
          : 'text',
    replyTo: normalizedReplyTo,
    linkPreview: sanitizeLinkPreviewInput(req.body?.linkPreview),
  };
  return next();
};

const validateUpdateGroupBody = (req, res, next) => {
  const { name, avatar } = req.body || {};
  const updates = {};

  if (name !== undefined) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName || cleanName.length > 80) {
      return next(createHttpError('Tên nhóm phải từ 1 đến 80 ký tự', 400));
    }
    updates.name = cleanName;
  }

  if (avatar !== undefined) {
    const cleanAvatar = typeof avatar === 'string' ? avatar.trim() : '';
    if (cleanAvatar && !/^https?:\/\//i.test(cleanAvatar)) {
      return next(createHttpError('URL ảnh đại diện nhóm không hợp lệ', 400));
    }
    updates.avatar = cleanAvatar;
  }

  if (Object.keys(updates).length === 0) {
    return next(createHttpError('Vui lòng cung cấp tên hoặc ảnh đại diện mới', 400));
  }

  req.validated = { ...(req.validated || {}), ...updates };
  return next();
};

const validateAddMembersBody = (req, res, next) => {
  const { memberIds } = req.body || {};
  if (!Array.isArray(memberIds) || memberIds.length === 0) {
    return next(createHttpError('Vui lòng chọn ít nhất 1 thành viên để thêm', 400));
  }
  const uniqueIds = Array.from(
    new Set(memberIds.map((id) => String(id || '').trim()).filter(Boolean))
  );
  if (uniqueIds.length === 0 || uniqueIds.some((id) => !isValidObjectId(id))) {
    return next(createHttpError('Danh sách thành viên chứa ID không hợp lệ', 400));
  }
  req.validated = { ...(req.validated || {}), memberIds: uniqueIds };
  return next();
};

module.exports = {
  validateConversationIdParam,
  validateMemberIdParam,
  validateCreateGroupBody,
  validateGroupMessagesQuery,
  validateSendGroupMessageBody,
  validateUpdateGroupBody,
  validateAddMembersBody,
};
