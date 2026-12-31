const mongoose = require('mongoose');
const Post = require('../../models/Post');
const User = require('../../models/User');
const { createHttpError } = require('../../utils/errorHelpers');
const {
  DEFAULT_LIMIT,
  HOT_SCORE_GRAVITY,
  POST_POPULATE,
  attachCommentCounts,
  encodeCursor,
  buildCursorFilter,
  encodeTrendingCursor,
  buildTrendingCursorFilter,
  buildExcludedAuthorIds,
} = require('./postHelpers');
const { triggerOpportunisticPublish } = require('./postSchedulerService');

const PUBLISHED_STATUS_FILTER = { status: { $nin: ['draft', 'scheduled'] } };

const getNewsFeedForUser = async ({
  userId,
  cursor = null,
  feed = 'all',
  sort = 'latest',
  limit = DEFAULT_LIMIT,
}) => {
  triggerOpportunisticPublish();
  const currentUser = await User.findById(userId).select(
    'following blockedUsers blockedBy mutedUsers'
  );
  const effectiveSort = feed === 'all' && sort === 'trending' ? 'trending' : 'latest';
  const excludedAuthorIds = buildExcludedAuthorIds(currentUser);
  const followingIds = (currentUser?.following || [])
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  const userObjectId = new mongoose.Types.ObjectId(userId);

  if (mongoose.connection.readyState === 1 && feed === 'all') {
    const privateOthers = await User.find({
      isPrivateAccount: true,
      _id: { $nin: [userObjectId, ...followingIds] },
    })
      .select('_id')
      .lean();
    privateOthers.forEach((u) => excludedAuthorIds.push(u._id));
  }

  let baseQuery;
  if (!currentUser) {
    baseQuery = { privacy: 'public' };
  } else {
    if (feed === 'following') {
      baseQuery = {
        user: { $in: [...followingIds, userObjectId] },
      };
    } else {
      baseQuery = {
        $or: [{ user: { $in: followingIds } }, { user: userObjectId }, { privacy: 'public' }],
      };
    }
  }

  const baseConditions = [baseQuery, PUBLISHED_STATUS_FILTER];
  if (excludedAuthorIds.length > 0) {
    baseConditions.push({ user: { $nin: excludedAuthorIds } });
  }
  baseQuery = { $and: baseConditions };

  if (effectiveSort === 'trending') {
    const now = new Date();
    const trendingMatch = {
      $and: [baseQuery, { postType: { $ne: 'repost' } }],
    };

    const pipeline = [
      { $match: trendingMatch },
      {
        $addFields: {
          _likesCount: { $size: { $ifNull: ['$likes', []] } },
          _commentsCount: { $size: { $ifNull: ['$comments', []] } },
          _repostCount: { $ifNull: ['$repostCount', 0] },
          _ageInHours: {
            $max: [
              0,
              {
                $divide: [{ $subtract: [now, { $ifNull: ['$createdAt', now] }] }, 3600000],
              },
            ],
          },
        },
      },
      {
        $addFields: {
          hotScore: {
            $divide: [
              {
                $add: [
                  '$_likesCount',
                  { $multiply: ['$_commentsCount', 2] },
                  { $multiply: ['$_repostCount', 3] },
                  1,
                ],
              },
              {
                $pow: [{ $add: ['$_ageInHours', 2] }, HOT_SCORE_GRAVITY],
              },
            ],
          },
        },
      },
    ];

    const trendingCursorFilter = buildTrendingCursorFilter(cursor);
    if (trendingCursorFilter) {
      pipeline.push({ $match: trendingCursorFilter });
    }

    pipeline.push(
      { $sort: { hotScore: -1, _id: -1 } },
      { $limit: limit + 1 },
      {
        $project: {
          _likesCount: 0,
          _commentsCount: 0,
          _repostCount: 0,
          _ageInHours: 0,
        },
      }
    );

    const docs = await Post.aggregate(pipeline);
    const hasMore = docs.length > limit;
    const rawPosts = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor =
      hasMore && rawPosts.length > 0 ? encodeTrendingCursor(rawPosts[rawPosts.length - 1]) : null;

    const populatedPosts = await Post.populate(rawPosts, POST_POPULATE);
    const posts = await attachCommentCounts(populatedPosts);

    return {
      message: 'Get trending news feed successfully',
      feed,
      sort: 'trending',
      data: posts,
      nextCursor,
      hasMore,
    };
  }

  const cursorFilter = buildCursorFilter(cursor);
  const finalQuery = cursorFilter ? { $and: [baseQuery, cursorFilter] } : baseQuery;

  const docs = await Post.find(finalQuery)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate(POST_POPULATE);

  const hasMore = docs.length > limit;
  const rawPosts = hasMore ? docs.slice(0, limit) : docs;
  const nextCursor =
    hasMore && rawPosts.length > 0 ? encodeCursor(rawPosts[rawPosts.length - 1]) : null;
  const posts = await attachCommentCounts(rawPosts);

  return {
    message:
      feed === 'following' ? 'Get following feed successfully' : 'Get news feed successfully',
    feed,
    sort: 'latest',
    data: posts,
    nextCursor,
    hasMore,
  };
};

const getPostsByHashtag = async ({ tag, userId, cursor = null, limit = DEFAULT_LIMIT }) => {
  const normalizedTag = typeof tag === 'string' ? tag.replace(/^#+/, '').trim().toLowerCase() : '';

  if (!normalizedTag) {
    throw createHttpError('Hashtag không hợp lệ', 400);
  }

  const currentUser = userId
    ? await User.findById(userId).select('following blockedUsers blockedBy mutedUsers')
    : null;
  const cursorFilter = buildCursorFilter(cursor);
  const excludedAuthorIds = buildExcludedAuthorIds(currentUser);

  let visibilityQuery;
  if (!currentUser) {
    visibilityQuery = { privacy: 'public' };
  } else {
    const followingIds = currentUser.following || [];
    const userObjectId = new mongoose.Types.ObjectId(userId);
    visibilityQuery = {
      $or: [{ user: { $in: followingIds } }, { user: userObjectId }, { privacy: 'public' }],
    };
  }

  const conditions = [{ hashtags: normalizedTag }, PUBLISHED_STATUS_FILTER, visibilityQuery];
  if (excludedAuthorIds.length > 0) {
    conditions.push({ user: { $nin: excludedAuthorIds } });
  }
  if (cursorFilter) conditions.push(cursorFilter);

  const docs = await Post.find({ $and: conditions })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate(POST_POPULATE);

  const hasMore = docs.length > limit;
  const rawPosts = hasMore ? docs.slice(0, limit) : docs;
  const nextCursor =
    hasMore && rawPosts.length > 0 ? encodeCursor(rawPosts[rawPosts.length - 1]) : null;
  const posts = await attachCommentCounts(rawPosts);

  return {
    message: `Lấy bài viết theo #${normalizedTag} thành công`,
    tag: normalizedTag,
    data: posts,
    nextCursor,
    hasMore,
  };
};

const getTrendingTags = async ({ limit = 10, days = 7 } = {}) => {
  const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const aggregateByMatch = (match) =>
    Post.aggregate([
      { $match: match },
      { $unwind: '$hashtags' },
      {
        $group: {
          _id: '$hashtags',
          count: { $sum: 1 },
          lastUsedAt: { $max: '$createdAt' },
        },
      },
      { $sort: { count: -1, lastUsedAt: -1 } },
      { $limit: limit },
    ]);

  let rows = await aggregateByMatch({
    privacy: 'public',
    ...PUBLISHED_STATUS_FILTER,
    hashtags: { $exists: true, $ne: [] },
    createdAt: { $gte: sinceDate },
  });

  if (!rows || rows.length === 0) {
    rows = await aggregateByMatch({
      privacy: 'public',
      ...PUBLISHED_STATUS_FILTER,
      hashtags: { $exists: true, $ne: [] },
    });
  }

  return {
    message: 'Lấy chủ đề nổi bật thành công',
    data: (rows || []).map((row) => ({
      tag: row._id,
      count: row.count,
    })),
  };
};

module.exports = {
  getNewsFeedForUser,
  getPostsByHashtag,
  getTrendingTags,
};
