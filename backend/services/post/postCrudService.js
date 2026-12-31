const Post = require('../../models/Post');
const User = require('../../models/User');
const Comment = require('../../models/Comment');
const Notification = require('../../models/Notification');
const { createHttpError, ensureObjectId } = require('../../utils/errorHelpers');
const { createNotification } = require('../notificationService');
const { extractHashtags, notifyMentionedUsers } = require('../../utils/textParser');
const logger = require('../../utils/logger');
const { POST_POPULATE, attachCommentCounts } = require('./postHelpers');
const { destroyCloudinaryUrls } = require('../cloudinaryCleanupService');

const getPostsByUserId = async (userId, viewerId = null) => {
  ensureObjectId(userId, 'userId');

  const targetUser = await User.findById(userId).select('isPrivateAccount followers').lean();
  if (targetUser?.isPrivateAccount) {
    const isOwner = viewerId && String(viewerId) === String(userId);
    const isFollower =
      viewerId && (targetUser.followers || []).some((id) => String(id) === String(viewerId));
    if (!isOwner && !isFollower) {
      return {
        message: 'Tài khoản này ở chế độ riêng tư',
        data: [],
        isPrivateRestricted: true,
      };
    }
  }

  const posts = await Post.find({
    user: userId,
    status: { $nin: ['draft', 'scheduled'] },
  })
    .sort({ createdAt: -1 })
    .populate(POST_POPULATE);

  const enrichedPosts = await attachCommentCounts(posts);

  return {
    message: 'Posts fetched by UserId successfully',
    data: enrichedPosts,
    isPrivateRestricted: false,
  };
};

const getAllPosts = async () => {
  const posts = await Post.find({ status: { $nin: ['draft', 'scheduled'] } }).populate(
    POST_POPULATE
  );

  return {
    message: 'Get all posts successfully',
    data: posts,
  };
};

const createPost = async ({
  userId,
  content,
  images = [],
  media = [],
  poll = null,
  privacy = 'public',
  replyPolicy = 'everyone',
  repostOf = null,
  quoteText = '',
  linkPreview = null,
  status = 'published',
  scheduledAt = null,
}) => {
  ensureObjectId(userId, 'userId');

  const currentUser = await User.findById(userId);
  if (!currentUser) {
    throw createHttpError('User not found', 404);
  }

  const rawText =
    typeof quoteText === 'string' && quoteText.trim()
      ? quoteText
      : typeof content === 'string'
        ? content
        : '';
  const normalizedContent = rawText.trim();
  const rawImages = Array.isArray(images)
    ? images.filter((u) => typeof u === 'string' && u.trim())
    : [];
  const normalizedMedia =
    Array.isArray(media) && media.length > 0
      ? media
      : rawImages.map((url) => ({ url, type: 'image' }));
  const syncedImages =
    rawImages.length > 0
      ? rawImages
      : normalizedMedia.filter((m) => m.type === 'image').map((m) => m.url);

  let resolvedRepostOf = null;
  let originalPostAuthor = null;
  let postType = 'original';

  if (repostOf) {
    ensureObjectId(repostOf, 'repostOf');
    const targetPost = await Post.findById(repostOf);
    if (!targetPost) {
      throw createHttpError('Bài viết gốc không tồn tại', 404);
    }

    if (targetPost.postType === 'repost' && targetPost.repostOf) {
      const rootPost = await Post.findById(targetPost.repostOf);
      if (!rootPost) {
        throw createHttpError('Bài viết gốc không còn tồn tại', 404);
      }
      resolvedRepostOf = rootPost._id;
      originalPostAuthor = rootPost.user;
    } else {
      resolvedRepostOf = targetPost._id;
      originalPostAuthor = targetPost.user;
    }

    if (!normalizedContent) {
      throw createHttpError('Vui lòng nhập nội dung trích dẫn', 400);
    }
    postType = 'quote';
  } else if (
    !normalizedContent &&
    syncedImages.length === 0 &&
    normalizedMedia.length === 0 &&
    !poll
  ) {
    throw createHttpError('Nội dung, hình ảnh, video hoặc bình chọn là bắt buộc', 400);
  }

  const hashtags = extractHashtags(normalizedContent);
  const resolvedStatus = ['published', 'draft', 'scheduled'].includes(status)
    ? status
    : 'published';
  if (repostOf && resolvedStatus !== 'published') {
    throw createHttpError('Bài viết trích dẫn không hỗ trợ lưu nháp hoặc hẹn giờ', 400);
  }

  let resolvedScheduledAt = null;
  if (resolvedStatus === 'scheduled') {
    const parsedSchedule = scheduledAt ? new Date(scheduledAt) : null;
    if (!parsedSchedule || Number.isNaN(parsedSchedule.getTime())) {
      throw createHttpError('Vui lòng chọn thời gian hẹn giờ hợp lệ', 400);
    }
    if (parsedSchedule.getTime() <= Date.now()) {
      throw createHttpError('Thời gian hẹn giờ phải lớn hơn thời điểm hiện tại', 400);
    }
    resolvedScheduledAt = parsedSchedule;
  }

  const postPayload = {
    user: userId,
    content: normalizedContent,
    quoteText: postType === 'quote' ? normalizedContent : '',
    postType,
    repostOf: resolvedRepostOf,
    images: syncedImages,
    media: normalizedMedia,
    hashtags,
    privacy,
    replyPolicy,
    status: resolvedStatus,
    scheduledAt: resolvedScheduledAt,
    ...(linkPreview ? { linkPreview } : {}),
  };

  if (poll) {
    postPayload.poll = poll;
  }

  const newPost = new Post(postPayload);
  await newPost.save();
  await newPost.populate(POST_POPULATE);

  if (resolvedStatus === 'published') {
    if (resolvedRepostOf) {
      const isSelfQuote = originalPostAuthor && originalPostAuthor.toString() === userId.toString();
      if (!isSelfQuote) {
        await Post.findByIdAndUpdate(resolvedRepostOf, {
          $inc: { repostCount: 1 },
        });

        if (originalPostAuthor) {
          createNotification({
            recipientId: originalPostAuthor,
            senderId: userId,
            type: 'repost',
            postId: newPost._id,
          }).catch((err) => logger.error({ err: err.message }, 'Quote repost notification error'));
        }
      }
    }

    notifyMentionedUsers({
      content: normalizedContent,
      senderId: userId,
      postId: newPost._id,
      excludeUserIds: originalPostAuthor ? [originalPostAuthor] : [],
    }).catch((err) => logger.error({ err: err.message }, 'Post mention notification error'));
  }

  const message =
    resolvedStatus === 'draft'
      ? 'Đã lưu bài viết vào mục Bản nháp'
      : resolvedStatus === 'scheduled'
        ? 'Đã lên lịch đăng bài thành công'
        : postType === 'quote'
          ? 'Trích dẫn bài viết thành công'
          : 'Post created successfully';

  return {
    message,
    post: newPost,
  };
};

const getSinglePostById = async (postId, viewerId = null) => {
  ensureObjectId(postId, 'postId');

  const post = await Post.findById(postId)
    .populate(POST_POPULATE)
    .populate({
      path: 'comments',
      populate: { path: 'user', select: 'username fullname avatar isVerifiedBadge' },
    });

  if (!post) {
    throw createHttpError('Post not found', 404);
  }

  if (post.status === 'draft' || post.status === 'scheduled') {
    const authorId = post.user?._id || post.user;
    if (!viewerId || String(authorId) !== String(viewerId)) {
      throw createHttpError('Post not found', 404);
    }
  }

  const [enriched] = await attachCommentCounts([post]);

  return {
    message: 'Post fetched successfully',
    post: enriched,
  };
};

const updatePost = async ({
  postId,
  userId,
  content,
  privacy,
  replyPolicy,
  status,
  scheduledAt,
}) => {
  ensureObjectId(postId, 'postId');
  ensureObjectId(userId, 'userId');

  const post = await Post.findById(postId);
  if (!post) {
    throw createHttpError('Bài viết không tồn tại', 404);
  }

  if (post.user.toString() !== userId.toString()) {
    throw createHttpError('Bạn không có quyền chỉnh sửa bài viết này', 403);
  }

  if (content !== undefined) {
    const trimmed = content.trim();
    const hasImages = Array.isArray(post.images) && post.images.length > 0;
    const hasMedia = Array.isArray(post.media) && post.media.length > 0;
    if (!trimmed && !hasImages && !hasMedia && !post.poll && post.postType !== 'repost') {
      throw createHttpError('Nội dung bài viết không được để trống', 400);
    }
    post.content = trimmed;
    if (post.postType === 'quote') {
      post.quoteText = trimmed;
    }
    post.hashtags = extractHashtags(trimmed);
  }

  if (privacy !== undefined) {
    post.privacy = privacy;
  }

  if (replyPolicy !== undefined) {
    post.replyPolicy = replyPolicy;
  }

  const wasUnpublished = post.status === 'draft' || post.status === 'scheduled';
  if (status !== undefined) {
    if (status === 'scheduled') {
      const parsed = scheduledAt ? new Date(scheduledAt) : post.scheduledAt;
      if (
        !parsed ||
        Number.isNaN(new Date(parsed).getTime()) ||
        new Date(parsed).getTime() <= Date.now()
      ) {
        throw createHttpError('Thời gian hẹn giờ phải lớn hơn thời điểm hiện tại', 400);
      }
      post.status = 'scheduled';
      post.scheduledAt = new Date(parsed);
    } else if (status === 'draft') {
      post.status = 'draft';
      post.scheduledAt = null;
    } else if (status === 'published') {
      post.status = 'published';
      post.scheduledAt = null;
      if (wasUnpublished) {
        post.createdAt = new Date();
      }
    }
  } else if (scheduledAt !== undefined && post.status === 'scheduled') {
    const parsed = scheduledAt ? new Date(scheduledAt) : null;
    if (!parsed || Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      throw createHttpError('Thời gian hẹn giờ phải lớn hơn thời điểm hiện tại', 400);
    }
    post.scheduledAt = parsed;
  }

  await post.save();
  await post.populate(POST_POPULATE);

  if (wasUnpublished && post.status === 'published') {
    notifyMentionedUsers({
      content: post.content || '',
      senderId: userId,
      postId: post._id,
    }).catch((err) => logger.error({ err: err.message }, 'Updated post publish mention error'));
  }

  return {
    message: 'Cập nhật bài viết thành công',
    post,
  };
};

const deletePost = async ({ postId, userId }) => {
  ensureObjectId(postId, 'postId');
  ensureObjectId(userId, 'userId');

  const post = await Post.findById(postId);
  if (!post) {
    throw createHttpError('Bài viết không tồn tại', 404);
  }

  if (post.user.toString() !== userId.toString()) {
    throw createHttpError('Bạn không có quyền xóa bài viết này', 403);
  }

  const cleanupTasks = [
    Comment.deleteMany({ postId }),
    Notification.deleteMany({ post: postId }),
    Post.deleteOne({ _id: postId }),
    User.updateMany({ savedPosts: postId }, { $pull: { savedPosts: postId } }),
  ];

  if (post.repostOf) {
    const originalForCleanup = await Post.findById(post.repostOf).select('user');
    const wasSelfQuote =
      post.postType === 'quote' &&
      originalForCleanup?.user &&
      originalForCleanup.user.toString() === userId.toString();

    if (!wasSelfQuote) {
      const decrementOp =
        post.postType === 'repost'
          ? { $pull: { repostedBy: userId }, $inc: { repostCount: -1 } }
          : { $inc: { repostCount: -1 } };
      cleanupTasks.push(
        Post.updateOne({ _id: post.repostOf, repostCount: { $gt: 0 } }, decrementOp).catch(
          () => null
        )
      );
    }
  }

  await Promise.all(cleanupTasks);

  const orphanMediaUrls = [
    ...(Array.isArray(post.images) ? post.images : []),
    ...(Array.isArray(post.media) ? post.media.map((m) => m?.url) : []),
  ];
  void destroyCloudinaryUrls(orphanMediaUrls);

  return {
    message: 'Xóa bài viết thành công',
    postId,
  };
};

module.exports = {
  getPostsByUserId,
  getAllPosts,
  createPost,
  getSinglePostById,
  updatePost,
  deletePost,
};
