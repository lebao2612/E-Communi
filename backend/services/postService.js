const {
  getPostsByUserId,
  getAllPosts,
  createPost,
  getSinglePostById,
  updatePost,
  deletePost,
} = require('./post/postCrudService');
const {
  getNewsFeedForUser,
  getPostsByHashtag,
  getTrendingTags,
} = require('./post/postFeedService');
const {
  toggleLike,
  toggleRepost,
  toggleBookmark,
  getSavedPosts,
  votePoll,
} = require('./post/postInteractionService');
const {
  publishDueScheduledPosts,
  getMyDraftsAndScheduled,
  publishPostNow,
} = require('./post/postSchedulerService');

module.exports = {
  getPostsByUserId,
  getAllPosts,
  createPost,
  getNewsFeedForUser,
  toggleLike,
  toggleRepost,
  toggleBookmark,
  getSavedPosts,
  getPostsByHashtag,
  getTrendingTags,
  getSinglePostById,
  updatePost,
  deletePost,
  votePoll,
  publishDueScheduledPosts,
  getMyDraftsAndScheduled,
  publishPostNow,
};
