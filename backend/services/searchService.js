const Post = require('../models/Post');
const User = require('../models/User');
const {
  escapeRegex,
  normalizeSearchText,
  buildAccentInsensitiveRegex,
  scoreTextRelevance,
} = require('../utils/textNormalize');

const search = async ({ q, type, page = 1, limit = 15, currentUserId = null }) => {
  const safePage = Math.max(Number(page) || 1, 1);
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 1), 50);
  const skip = (safePage - 1) * safeLimit;
  const results = {};
  const trimmed = String(q || '').trim();
  const cleanedTag = trimmed.replace(/^#+/, '').toLowerCase();
  const cleanedUser = trimmed.replace(/^@+/, '').trim();
  const normalizedQuery = normalizeSearchText(trimmed);
  const normalizedUserQuery = normalizeSearchText(cleanedUser || trimmed);
  const normalizedTagQuery = normalizeSearchText(cleanedTag || trimmed);

  let blockedIds = [];
  if (currentUserId) {
    const viewer = await User.findById(currentUserId).select('blockedUsers blockedBy').lean();
    if (viewer) {
      blockedIds = [...(viewer.blockedUsers || []), ...(viewer.blockedBy || [])];
    }
  }

  if (!type || type === 'users' || type === 'all') {
    const rawRegex = new RegExp(escapeRegex(cleanedUser || trimmed), 'i');
    const normalizedRegex = normalizedUserQuery
      ? new RegExp(escapeRegex(normalizedUserQuery), 'i')
      : rawRegex;
    const legacyAccentRegex = buildAccentInsensitiveRegex(cleanedUser || trimmed) || rawRegex;

    const userOr = [
      { username: rawRegex },
      { fullname: legacyAccentRegex },
      { fullnameNormalized: normalizedRegex },
    ];

    const userQuery = {
      $or: userOr,
      isSuspended: { $ne: true },
    };
    if (blockedIds.length > 0) {
      userQuery._id = { $nin: blockedIds };
    }

    // Fetch a slightly wider candidate pool so relevance sorting stays accurate across pages
    const fetchCap = Math.min(skip + safeLimit * 3, 150);
    const candidates = await User.find(userQuery)
      .select('_id username fullname avatar bio followers following isVerifiedBadge')
      .skip(0)
      .limit(fetchCap)
      .lean();

    candidates.sort((a, b) => {
      const scoreUser = (u) => {
        const usernameScore = scoreTextRelevance(u.username, normalizedUserQuery) * 1.15;
        const fullnameScore = scoreTextRelevance(u.fullname, normalizedUserQuery);
        const verifiedBonus = u.isVerifiedBadge ? 3 : 0;
        const followerBonus =
          Math.min(Array.isArray(u.followers) ? u.followers.length : 0, 50) * 0.05;
        return Math.max(usernameScore, fullnameScore) + verifiedBonus + followerBonus;
      };
      return scoreUser(b) - scoreUser(a);
    });

    results.users = candidates.slice(skip, skip + safeLimit);
  }

  if (!type || type === 'posts' || type === 'all') {
    const rawRegex = new RegExp(escapeRegex(trimmed), 'i');
    const normalizedRegex = normalizedQuery
      ? new RegExp(escapeRegex(normalizedQuery), 'i')
      : rawRegex;
    const legacyAccentRegex = buildAccentInsensitiveRegex(trimmed) || rawRegex;
    const tagAccentRegex = buildAccentInsensitiveRegex(cleanedTag || trimmed) || rawRegex;

    const postQuery = {
      privacy: 'public',
      status: { $nin: ['draft', 'scheduled'] },
      $or: [
        { contentNormalized: normalizedRegex },
        { content: legacyAccentRegex },
        { quoteText: legacyAccentRegex },
        { hashtags: tagAccentRegex },
      ],
    };
    if (blockedIds.length > 0) {
      postQuery.user = { $nin: blockedIds };
    }

    const fetchCap = Math.min(skip + safeLimit * 3, 150);
    const candidates = await Post.find(postQuery)
      .populate('user', 'username fullname avatar isVerifiedBadge')
      .populate({
        path: 'repostOf',
        populate: { path: 'user', select: 'username fullname avatar isVerifiedBadge' },
      })
      .sort({ createdAt: -1 })
      .skip(0)
      .limit(fetchCap)
      .lean();

    candidates.sort((a, b) => {
      const scorePost = (p) => {
        const contentScore = scoreTextRelevance(
          `${p.content || ''} ${p.quoteText || ''}`,
          normalizedQuery
        );
        const hasExactTag = Array.isArray(p.hashtags)
          ? p.hashtags.some((t) => normalizeSearchText(t) === normalizedTagQuery)
          : false;
        const tagBonus = hasExactTag ? 50 : 0;
        return contentScore + tagBonus;
      };
      const diff = scorePost(b) - scorePost(a);
      if (diff !== 0) return diff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    results.posts = candidates.slice(skip, skip + safeLimit);
  }

  if (!type || type === 'hashtags' || type === 'all') {
    const tagRegex =
      buildAccentInsensitiveRegex(cleanedTag || trimmed) ||
      new RegExp(escapeRegex(cleanedTag || trimmed), 'i');
    const matchStage = {
      privacy: 'public',
      status: { $nin: ['draft', 'scheduled'] },
      hashtags: tagRegex,
    };
    if (blockedIds.length > 0) {
      matchStage.user = { $nin: blockedIds };
    }

    const hashtags = await Post.aggregate([
      { $match: matchStage },
      { $unwind: '$hashtags' },
      { $match: { hashtags: tagRegex } },
      { $group: { _id: '$hashtags', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: safeLimit },
      { $project: { _id: 0, tag: '$_id', count: 1 } },
    ]);

    hashtags.sort((a, b) => {
      const scoreA = scoreTextRelevance(a.tag, normalizedTagQuery);
      const scoreB = scoreTextRelevance(b.tag, normalizedTagQuery);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.count - a.count;
    });

    results.hashtags = hashtags;
  }

  return {
    success: true,
    data: results,
    page: safePage,
    limit: safeLimit,
  };
};

module.exports = {
  search,
};
