const postService = require('../services/postService');
const asyncHandler = require('../utils/asyncHandler');

exports.getPostsByUserId = asyncHandler(async (req, res) => {
  const result = await postService.getPostsByUserId(req.validated.userId, req.userId || null);
  res.status(200).json(result);
});

exports.getAllPosts = asyncHandler(async (req, res) => {
  const result = await postService.getAllPosts();
  res.status(200).json(result);
});

exports.upPost = asyncHandler(async (req, res) => {
  const result = await postService.createPost({
    userId: req.userId,
    content: req.validated.content,
    images: req.validated.images,
    media: req.validated.media,
    poll: req.validated.poll,
    privacy: req.validated.privacy,
    replyPolicy: req.validated.replyPolicy,
    repostOf: req.validated.repostOf,
    quoteText: req.validated.quoteText,
    linkPreview: req.validated.linkPreview,
    status: req.validated.status,
    scheduledAt: req.validated.scheduledAt,
  });

  res.status(201).json(result);
});

exports.getNewsFeed = asyncHandler(async (req, res) => {
  const result = await postService.getNewsFeedForUser({
    userId: req.validated.userId,
    cursor: req.validated.cursor,
    feed: req.validated.feed,
    sort: req.validated.sort,
    limit: req.validated.limit,
  });
  res.status(200).json(result);
});

exports.toggleLike = asyncHandler(async (req, res) => {
  const result = await postService.toggleLike({
    postId: req.validated.postId,
    userId: req.userId,
  });

  res.status(200).json(result);
});

exports.toggleRepost = asyncHandler(async (req, res) => {
  const result = await postService.toggleRepost({
    postId: req.validated.postId,
    userId: req.userId,
  });

  res.status(200).json(result);
});

exports.toggleBookmark = asyncHandler(async (req, res) => {
  const result = await postService.toggleBookmark({
    postId: req.validated.postId,
    userId: req.userId,
  });

  res.status(200).json(result);
});

exports.getSavedPosts = asyncHandler(async (req, res) => {
  const result = await postService.getSavedPosts(req.userId);
  res.status(200).json(result);
});

exports.getPostsByHashtag = asyncHandler(async (req, res) => {
  const result = await postService.getPostsByHashtag({
    tag: req.validated.tag,
    userId: req.userId,
    cursor: req.validated.cursor,
    limit: req.validated.limit,
  });
  res.status(200).json(result);
});

exports.getTrendingTags = asyncHandler(async (req, res) => {
  const result = await postService.getTrendingTags();
  res.status(200).json(result);
});

exports.getSinglePost = asyncHandler(async (req, res) => {
  const result = await postService.getSinglePostById(req.validated.postId, req.userId || null);
  res.status(200).json(result);
});

exports.updatePost = asyncHandler(async (req, res) => {
  const result = await postService.updatePost({
    postId: req.validated.postId,
    userId: req.userId,
    content: req.validated.content,
    privacy: req.validated.privacy,
    replyPolicy: req.validated.replyPolicy,
    status: req.validated.status,
    scheduledAt: req.validated.scheduledAt,
  });
  res.status(200).json(result);
});

exports.getMyDrafts = asyncHandler(async (req, res) => {
  const result = await postService.getMyDraftsAndScheduled(req.userId);
  res.status(200).json(result);
});

exports.publishPostNow = asyncHandler(async (req, res) => {
  const result = await postService.publishPostNow({
    postId: req.validated.postId,
    userId: req.userId,
  });
  res.status(200).json(result);
});

exports.publishDueScheduledPosts = asyncHandler(async (req, res) => {
  const result = await postService.publishDueScheduledPosts({
    batchSize: req.body?.batchSize || req.query?.batchSize,
  });
  res.status(200).json(result);
});

exports.votePoll = asyncHandler(async (req, res) => {
  const result = await postService.votePoll({
    postId: req.validated.postId,
    userId: req.userId,
    optionIndex: req.validated.optionIndex,
  });
  res.status(200).json(result);
});

exports.deletePost = asyncHandler(async (req, res) => {
  const result = await postService.deletePost({
    postId: req.validated.postId,
    userId: req.userId,
  });
  res.status(200).json(result);
});
