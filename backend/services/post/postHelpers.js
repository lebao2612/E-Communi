const mongoose = require('mongoose');
const Comment = require('../../models/Comment');

const DEFAULT_LIMIT = 10;
const HOT_SCORE_GRAVITY = 1.5;

const POST_POPULATE = [
  { path: 'user', select: 'username fullname avatar isVerifiedBadge' },
  {
    path: 'repostOf',
    populate: { path: 'user', select: 'username fullname avatar isVerifiedBadge' },
  },
];

const attachCommentCounts = async (posts) => {
  if (!Array.isArray(posts) || posts.length === 0) return posts;

  const postIds = posts
    .map((p) => p?._id)
    .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (postIds.length === 0) return posts;

  let countMap = new Map();
  try {
    const counts = await Comment.aggregate([
      { $match: { postId: { $in: postIds } } },
      { $group: { _id: '$postId', count: { $sum: 1 } } },
    ]);
    if (Array.isArray(counts)) {
      countMap = new Map(counts.map((row) => [row._id.toString(), row.count]));
    }
  } catch {
    return posts;
  }

  return posts.map((post) => {
    const plain = typeof post.toObject === 'function' ? post.toObject() : { ...post };
    const idStr = plain._id ? plain._id.toString() : '';
    plain.commentsCount = countMap.has(idStr)
      ? countMap.get(idStr)
      : Array.isArray(plain.comments)
        ? plain.comments.length
        : 0;
    return plain;
  });
};

const encodeCursor = (post) => {
  if (!post || !post.createdAt || !post._id) return null;
  return `${new Date(post.createdAt).toISOString()}_${post._id.toString()}`;
};

const buildCursorFilter = (cursor) => {
  if (!cursor) return null;
  const separatorIdx = cursor.lastIndexOf('_');
  if (separatorIdx <= 0) return null;

  const cursorDate = new Date(cursor.slice(0, separatorIdx));
  const cursorId = cursor.slice(separatorIdx + 1);
  if (Number.isNaN(cursorDate.getTime()) || !mongoose.Types.ObjectId.isValid(cursorId)) {
    return null;
  }

  const cursorObjectId = new mongoose.Types.ObjectId(cursorId);
  return {
    $or: [
      { createdAt: { $lt: cursorDate } },
      { createdAt: cursorDate, _id: { $lt: cursorObjectId } },
    ],
  };
};

const encodeTrendingCursor = (post) => {
  if (!post || typeof post.hotScore !== 'number' || !post._id) return null;
  return `${post.hotScore}_${post._id.toString()}`;
};

const buildTrendingCursorFilter = (cursor) => {
  if (!cursor) return null;
  const separatorIdx = cursor.lastIndexOf('_');
  if (separatorIdx <= 0) return null;

  const cursorScore = Number(cursor.slice(0, separatorIdx));
  const cursorId = cursor.slice(separatorIdx + 1);
  if (!Number.isFinite(cursorScore) || !mongoose.Types.ObjectId.isValid(cursorId)) {
    return null;
  }

  const cursorObjectId = new mongoose.Types.ObjectId(cursorId);
  return {
    $or: [
      { hotScore: { $lt: cursorScore } },
      { hotScore: cursorScore, _id: { $lt: cursorObjectId } },
    ],
  };
};

const buildExcludedAuthorIds = (currentUser) => {
  if (!currentUser) return [];
  const rawIds = [
    ...(currentUser.blockedUsers || []),
    ...(currentUser.blockedBy || []),
    ...(currentUser.mutedUsers || []),
  ];
  const uniqueStr = Array.from(
    new Set(
      rawIds.filter((id) => id && mongoose.Types.ObjectId.isValid(id)).map((id) => id.toString())
    )
  );
  return uniqueStr.map((id) => new mongoose.Types.ObjectId(id));
};

module.exports = {
  DEFAULT_LIMIT,
  HOT_SCORE_GRAVITY,
  POST_POPULATE,
  attachCommentCounts,
  encodeCursor,
  buildCursorFilter,
  encodeTrendingCursor,
  buildTrendingCursorFilter,
  buildExcludedAuthorIds,
};
