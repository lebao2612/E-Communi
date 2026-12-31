const mongoose = require('mongoose');
const { createHttpError } = require('../utils/errorHelpers');
const { sanitizeLinkPreviewInput } = require('../services/linkPreviewService');

const parsePositiveInt = (value, fallback) => {
  if (value === undefined) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 1) {
    return null;
  }

  return parsed;
};

const validateGetNewsFeedQuery = (req, res, next) => {
  const page = parsePositiveInt(req.query.page, 1);
  if (page === null) {
    return next(createHttpError('page must be a positive integer', 400));
  }

  const limit = parsePositiveInt(req.query.limit, 10);
  if (limit === null || limit > 50) {
    return next(createHttpError('limit must be a positive integer and <= 50', 400));
  }

  const feed = req.query.feed ? String(req.query.feed).trim().toLowerCase() : 'all';
  if (!['all', 'following'].includes(feed)) {
    return next(createHttpError('feed must be "all" or "following"', 400));
  }

  const sort = req.query.sort ? String(req.query.sort).trim().toLowerCase() : 'latest';
  if (!['latest', 'trending'].includes(sort)) {
    return next(createHttpError('sort must be "latest" or "trending"', 400));
  }

  const effectiveSort = feed === 'all' ? sort : 'latest';

  let cursor = null;
  if (req.query.cursor !== undefined && String(req.query.cursor).trim() !== '') {
    const rawCursor = String(req.query.cursor).trim();
    const separatorIdx = rawCursor.lastIndexOf('_');
    if (separatorIdx <= 0) {
      return next(createHttpError('Invalid cursor format', 400));
    }

    const primaryPart = rawCursor.slice(0, separatorIdx);
    const idPart = rawCursor.slice(separatorIdx + 1);

    if (!mongoose.Types.ObjectId.isValid(idPart)) {
      return next(createHttpError('Invalid cursor value', 400));
    }

    if (effectiveSort === 'trending') {
      const parsedScore = Number(primaryPart);
      if (!Number.isFinite(parsedScore) || parsedScore < 0) {
        return next(createHttpError('Invalid trending cursor value', 400));
      }
    } else {
      const parsedDate = new Date(primaryPart);
      if (Number.isNaN(parsedDate.getTime())) {
        return next(createHttpError('Invalid cursor value', 400));
      }
    }

    cursor = rawCursor;
  }

  const userId = req.query.userId || req.userId;
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return next(createHttpError('Invalid userId', 400));
  }

  req.validated = {
    ...(req.validated || {}),
    page,
    limit,
    feed,
    sort: effectiveSort,
    cursor,
    userId,
  };

  next();
};

const validateGetPostsByUserQuery = (req, res, next) => {
  const user = req.query.user || req.query.userId;

  if (!user || !mongoose.Types.ObjectId.isValid(user)) {
    return next(createHttpError('Invalid userId', 400));
  }

  req.validated = {
    ...(req.validated || {}),
    userId: user,
  };

  next();
};

const validateCreatePostBody = (req, res, next) => {
  const {
    content,
    images,
    media,
    poll,
    privacy,
    replyPolicy,
    repostOf,
    quoteText,
    status,
    scheduledAt,
  } = req.body;

  if (content !== undefined && typeof content !== 'string') {
    return next(createHttpError('content must be a string', 400));
  }

  if (quoteText !== undefined && typeof quoteText !== 'string') {
    return next(createHttpError('quoteText must be a string', 400));
  }

  if (repostOf !== undefined && repostOf !== null && !mongoose.Types.ObjectId.isValid(repostOf)) {
    return next(createHttpError('Invalid repostOf postId', 400));
  }

  if (images !== undefined && !Array.isArray(images)) {
    return next(createHttpError('images must be an array', 400));
  }

  let normalizedMedia = [];
  if (media !== undefined) {
    if (!Array.isArray(media)) {
      return next(createHttpError('media must be an array', 400));
    }
    if (media.length > 10) {
      return next(createHttpError('Tối đa 10 tệp phương tiện cho mỗi bài viết', 400));
    }
    let videoCount = 0;
    for (const item of media) {
      if (
        !item ||
        typeof item.url !== 'string' ||
        !item.url.trim() ||
        !['image', 'video'].includes(item.type)
      ) {
        return next(createHttpError('Định dạng media không hợp lệ', 400));
      }
      if (item.type === 'video') {
        videoCount += 1;
      }
      normalizedMedia.push({ url: item.url.trim(), type: item.type });
    }
    if (videoCount > 1) {
      return next(createHttpError('Mỗi bài viết chỉ hỗ trợ tối đa 1 video', 400));
    }
  }

  let normalizedPoll = null;
  if (poll !== undefined && poll !== null) {
    if (typeof poll !== 'object' || !Array.isArray(poll.options)) {
      return next(createHttpError('Dữ liệu bình chọn không hợp lệ', 400));
    }
    const cleanedOptions = poll.options
      .map((opt) =>
        typeof opt === 'string' ? opt.trim() : typeof opt?.text === 'string' ? opt.text.trim() : ''
      )
      .filter(Boolean);

    if (cleanedOptions.length < 2 || cleanedOptions.length > 4) {
      return next(createHttpError('Bình chọn cần từ 2 đến 4 lựa chọn', 400));
    }
    if (cleanedOptions.some((text) => text.length > 100)) {
      return next(createHttpError('Mỗi lựa chọn bình chọn tối đa 100 ký tự', 400));
    }

    let expiresAt;
    if (poll.expiresAt) {
      const parsedDate = new Date(poll.expiresAt);
      if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
        return next(createHttpError('Thời hạn bình chọn không hợp lệ', 400));
      }
      expiresAt = parsedDate;
    } else {
      const durationHours = Number(poll.durationHours ?? 24);
      if (!Number.isFinite(durationHours) || durationHours < 1 || durationHours > 168) {
        return next(createHttpError('Thời hạn bình chọn phải từ 1 giờ đến 7 ngày', 400));
      }
      expiresAt = new Date(Date.now() + durationHours * 60 * 60 * 1000);
    }

    normalizedPoll = {
      options: cleanedOptions.map((text) => ({ text, votes: [] })),
      expiresAt,
    };
  }

  if (privacy !== undefined && !['public', 'followers'].includes(privacy)) {
    return next(createHttpError('privacy must be public or followers', 400));
  }

  if (replyPolicy !== undefined && !['everyone', 'followers', 'nobody'].includes(replyPolicy)) {
    return next(createHttpError('replyPolicy must be everyone, followers, or nobody', 400));
  }

  const normalizedStatus = status !== undefined ? String(status).trim() : 'published';
  if (!['published', 'draft', 'scheduled'].includes(normalizedStatus)) {
    return next(createHttpError('status must be published, draft, or scheduled', 400));
  }

  let normalizedScheduledAt = null;
  if (normalizedStatus === 'scheduled') {
    const parsedSchedule = scheduledAt ? new Date(scheduledAt) : null;
    if (!parsedSchedule || Number.isNaN(parsedSchedule.getTime())) {
      return next(createHttpError('Thời gian hẹn giờ không hợp lệ', 400));
    }
    if (parsedSchedule.getTime() <= Date.now()) {
      return next(createHttpError('Thời gian hẹn giờ phải lớn hơn thời điểm hiện tại', 400));
    }
    normalizedScheduledAt = parsedSchedule.toISOString();
  }

  req.validated = {
    ...(req.validated || {}),
    content,
    images,
    media: normalizedMedia,
    poll: normalizedPoll,
    privacy,
    replyPolicy: replyPolicy || 'everyone',
    repostOf: repostOf || null,
    quoteText: quoteText || '',
    linkPreview: sanitizeLinkPreviewInput(req.body.linkPreview),
    status: normalizedStatus,
    scheduledAt: normalizedScheduledAt,
  };

  next();
};

const validateVotePollBody = (req, res, next) => {
  const { optionIndex } = req.body;
  const parsedIndex = Number(optionIndex);

  if (!Number.isInteger(parsedIndex) || parsedIndex < 0 || parsedIndex > 3) {
    return next(createHttpError('Lựa chọn bình chọn không hợp lệ', 400));
  }

  req.validated = {
    ...(req.validated || {}),
    optionIndex: parsedIndex,
  };

  next();
};

const validateHashtagQuery = (req, res, next) => {
  const rawTag = typeof req.params.tag === 'string' ? req.params.tag.replace(/^#+/, '').trim() : '';
  if (!rawTag || rawTag.length > 50) {
    return next(createHttpError('Invalid hashtag', 400));
  }

  const limit = parsePositiveInt(req.query.limit, 10);
  if (limit === null || limit > 50) {
    return next(createHttpError('limit must be a positive integer and <= 50', 400));
  }

  let cursor = null;
  if (req.query.cursor !== undefined && String(req.query.cursor).trim() !== '') {
    const rawCursor = String(req.query.cursor).trim();
    const separatorIdx = rawCursor.lastIndexOf('_');
    if (separatorIdx <= 0) {
      return next(createHttpError('Invalid cursor format', 400));
    }

    const datePart = rawCursor.slice(0, separatorIdx);
    const idPart = rawCursor.slice(separatorIdx + 1);
    const parsedDate = new Date(datePart);

    if (Number.isNaN(parsedDate.getTime()) || !mongoose.Types.ObjectId.isValid(idPart)) {
      return next(createHttpError('Invalid cursor value', 400));
    }

    cursor = rawCursor;
  }

  req.validated = {
    ...(req.validated || {}),
    tag: rawTag.toLowerCase(),
    limit,
    cursor,
  };

  next();
};

const validatePostIdParam = (req, res, next) => {
  const postId = req.params.id;

  if (!postId || !mongoose.Types.ObjectId.isValid(postId)) {
    return next(createHttpError('Invalid postId', 400));
  }

  req.validated = {
    ...(req.validated || {}),
    postId,
  };

  next();
};

const validateUpdatePostBody = (req, res, next) => {
  const { content, privacy, replyPolicy, status, scheduledAt } = req.body;

  if (
    content === undefined &&
    privacy === undefined &&
    replyPolicy === undefined &&
    status === undefined &&
    scheduledAt === undefined
  ) {
    return next(
      createHttpError(
        'Vui lòng cung cấp nội dung, quyền riêng tư, trạng thái hoặc lịch hẹn cần cập nhật',
        400
      )
    );
  }

  if (content !== undefined && typeof content !== 'string') {
    return next(createHttpError('content must be a string', 400));
  }

  if (privacy !== undefined && !['public', 'followers'].includes(privacy)) {
    return next(createHttpError('privacy must be public or followers', 400));
  }

  if (replyPolicy !== undefined && !['everyone', 'followers', 'nobody'].includes(replyPolicy)) {
    return next(createHttpError('replyPolicy must be everyone, followers, or nobody', 400));
  }

  if (status !== undefined && !['published', 'draft', 'scheduled'].includes(status)) {
    return next(createHttpError('status must be published, draft, or scheduled', 400));
  }

  if (scheduledAt !== undefined && scheduledAt !== null) {
    const parsedSchedule = new Date(scheduledAt);
    if (Number.isNaN(parsedSchedule.getTime())) {
      return next(createHttpError('Thời gian hẹn giờ không hợp lệ', 400));
    }
  }

  req.validated = {
    ...(req.validated || {}),
    content,
    privacy,
    replyPolicy,
    status,
    scheduledAt,
  };

  next();
};

module.exports = {
  validateGetNewsFeedQuery,
  validateGetPostsByUserQuery,
  validateCreatePostBody,
  validateUpdatePostBody,
  validatePostIdParam,
  validateHashtagQuery,
  validateVotePollBody,
};
