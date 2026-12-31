const mongoose = require('mongoose');
const { createHttpError } = require('../utils/errorHelpers');

const VALID_MEDIA_TYPES = new Set(['image', 'video', 'text']);
const VALID_PRIVACY = new Set(['public', 'followers']);
const DEFAULT_BG = 'linear-gradient(135deg, #1f1f1f 0%, #3a2d0a 100%)';

const validateStoryIdParam = (req, res, next) => {
  const { id } = req.params;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return next(createHttpError('Story ID không hợp lệ', 400));
  }
  req.validated = { ...(req.validated || {}), storyId: id };
  return next();
};

const validateCreateStoryBody = (req, res, next) => {
  const {
    mediaUrl,
    mediaType = 'text',
    caption = '',
    backgroundColor,
    privacy = 'public',
  } = req.body || {};

  if (!VALID_MEDIA_TYPES.has(mediaType)) {
    return next(createHttpError('mediaType phải là image, video hoặc text', 400));
  }

  if (!VALID_PRIVACY.has(privacy)) {
    return next(createHttpError('privacy phải là public hoặc followers', 400));
  }

  const cleanCaption = typeof caption === 'string' ? caption.trim() : '';
  if (cleanCaption.length > 300) {
    return next(createHttpError('Nội dung story tối đa 300 ký tự', 400));
  }

  const cleanMediaUrl = typeof mediaUrl === 'string' ? mediaUrl.trim() : '';
  if (mediaType !== 'text') {
    if (!cleanMediaUrl || !/^https?:\/\//i.test(cleanMediaUrl)) {
      return next(createHttpError('Story hình ảnh/video phải có đường dẫn mediaUrl hợp lệ', 400));
    }
  } else if (!cleanCaption) {
    return next(createHttpError('Story dạng chữ không được để trống nội dung', 400));
  }

  let cleanBg = DEFAULT_BG;
  if (typeof backgroundColor === 'string' && backgroundColor.trim()) {
    const candidate = backgroundColor.trim();
    if (candidate.length <= 120 && !/url\s*\(|expression\s*\(|javascript:/i.test(candidate)) {
      cleanBg = candidate;
    }
  }

  req.validated = {
    ...(req.validated || {}),
    mediaUrl: cleanMediaUrl,
    mediaType,
    caption: cleanCaption,
    backgroundColor: cleanBg,
    privacy,
  };
  return next();
};

const validateReactStoryBody = (req, res, next) => {
  const { emoji } = req.body || {};
  const cleanEmoji = typeof emoji === 'string' ? emoji.trim() : '';
  if (!cleanEmoji || cleanEmoji.length > 16) {
    return next(createHttpError('Emoji cảm xúc không hợp lệ', 400));
  }
  req.validated = { ...(req.validated || {}), emoji: cleanEmoji };
  return next();
};

const validateReplyStoryBody = (req, res, next) => {
  const { content } = req.body || {};
  const cleanContent = typeof content === 'string' ? content.trim() : '';
  if (!cleanContent) {
    return next(createHttpError('Vui lòng nhập nội dung phản hồi tin', 400));
  }
  if (cleanContent.length > 1000) {
    return next(createHttpError('Nội dung phản hồi tối đa 1000 ký tự', 400));
  }
  req.validated = { ...(req.validated || {}), content: cleanContent };
  return next();
};

module.exports = {
  validateStoryIdParam,
  validateCreateStoryBody,
  validateReactStoryBody,
  validateReplyStoryBody,
};
