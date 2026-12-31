const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const cronAuth = require('../middleware/cronAuth');
const storyController = require('../controllers/storyController');
const {
  validateStoryIdParam,
  validateCreateStoryBody,
  validateReactStoryBody,
  validateReplyStoryBody,
} = require('../middleware/storyValidation');

router.get('/feed', authMiddleware, storyController.getStoryFeed);
router.post('/internal/cleanup-expired', cronAuth, storyController.cleanupExpiredStories);
router.post('/', authMiddleware, validateCreateStoryBody, storyController.createStory);
router.post('/:id/view', authMiddleware, validateStoryIdParam, storyController.markStoryViewed);
router.post(
  '/:id/react',
  authMiddleware,
  validateStoryIdParam,
  validateReactStoryBody,
  storyController.reactToStory
);
router.post(
  '/:id/reply',
  authMiddleware,
  validateStoryIdParam,
  validateReplyStoryBody,
  storyController.replyToStory
);
router.get('/:id/viewers', authMiddleware, validateStoryIdParam, storyController.getStoryViewers);
router.delete('/:id', authMiddleware, validateStoryIdParam, storyController.deleteStory);

module.exports = router;
