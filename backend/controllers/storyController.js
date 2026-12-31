const storyService = require('../services/storyService');
const asyncHandler = require('../utils/asyncHandler');

const getStoryFeed = asyncHandler(async (req, res) => {
  storyService.triggerOpportunisticStoryCleanup();
  const result = await storyService.getStoryFeed(req.userId);
  res.status(200).json(result);
});

const createStory = asyncHandler(async (req, res) => {
  const result = await storyService.createStory({
    userId: req.userId,
    mediaUrl: req.validated.mediaUrl,
    mediaType: req.validated.mediaType,
    caption: req.validated.caption,
    backgroundColor: req.validated.backgroundColor,
    privacy: req.validated.privacy,
  });
  res.status(201).json(result);
});

const markStoryViewed = asyncHandler(async (req, res) => {
  const result = await storyService.markStoryViewed({
    storyId: req.validated.storyId,
    viewerId: req.userId,
  });
  res.status(200).json(result);
});

const reactToStory = asyncHandler(async (req, res) => {
  const result = await storyService.reactToStory({
    storyId: req.validated.storyId,
    userId: req.userId,
    emoji: req.validated.emoji,
  });
  res.status(200).json(result);
});

const replyToStory = asyncHandler(async (req, res) => {
  const result = await storyService.replyToStory({
    storyId: req.validated.storyId,
    senderId: req.userId,
    content: req.validated.content,
  });
  res.status(201).json(result);
});

const getStoryViewers = asyncHandler(async (req, res) => {
  const result = await storyService.getStoryViewers({
    storyId: req.validated.storyId,
    currentUserId: req.userId,
  });
  res.status(200).json(result);
});

const deleteStory = asyncHandler(async (req, res) => {
  const result = await storyService.deleteStory({
    storyId: req.validated.storyId,
    currentUserId: req.userId,
  });
  res.status(200).json(result);
});

const cleanupExpiredStories = asyncHandler(async (req, res) => {
  const result = await storyService.cleanupExpiredStoriesMedia({
    batchSize: req.body?.batchSize || req.query?.batchSize,
  });
  res.status(200).json(result);
});

module.exports = {
  getStoryFeed,
  createStory,
  markStoryViewed,
  reactToStory,
  replyToStory,
  getStoryViewers,
  deleteStory,
  cleanupExpiredStories,
};
