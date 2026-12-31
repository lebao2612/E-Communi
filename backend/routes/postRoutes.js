const express = require('express');
const router = express.Router();
const postController = require('../controllers/postController');
const authMiddleware = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const cronAuth = require('../middleware/cronAuth');
const {
  validateGetNewsFeedQuery,
  validateGetPostsByUserQuery,
  validateCreatePostBody,
  validateUpdatePostBody,
  validatePostIdParam,
  validateHashtagQuery,
  validateVotePollBody,
} = require('../middleware/postValidation');

//GET
router.get('/', postController.getAllPosts);
router.get(
  '/getPostById',
  optionalAuth,
  validateGetPostsByUserQuery,
  postController.getPostsByUserId
);
router.get('/trending-tags', postController.getTrendingTags);
router.get('/saved', authMiddleware, postController.getSavedPosts);
router.get('/mine/drafts', authMiddleware, postController.getMyDrafts);
router.get('/hashtag/:tag', authMiddleware, validateHashtagQuery, postController.getPostsByHashtag);

router.post('/', authMiddleware, validateCreatePostBody, postController.upPost);
router.post('/internal/publish-scheduled', cronAuth, postController.publishDueScheduledPosts);

router.get('/feed', authMiddleware, validateGetNewsFeedQuery, postController.getNewsFeed);

router.get('/detail/:id', optionalAuth, validatePostIdParam, postController.getSinglePost);
router.post('/:id/publish-now', authMiddleware, validatePostIdParam, postController.publishPostNow);
router.put('/:id/like', authMiddleware, validatePostIdParam, postController.toggleLike);
router.post('/:id/repost', authMiddleware, validatePostIdParam, postController.toggleRepost);
router.put('/:id/bookmark', authMiddleware, validatePostIdParam, postController.toggleBookmark);
router.post(
  '/:id/vote',
  authMiddleware,
  validatePostIdParam,
  validateVotePollBody,
  postController.votePoll
);
router.patch(
  '/:id',
  authMiddleware,
  validatePostIdParam,
  validateUpdatePostBody,
  postController.updatePost
);
router.delete('/:id', authMiddleware, validatePostIdParam, postController.deletePost);

module.exports = router;
