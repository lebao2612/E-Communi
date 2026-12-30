const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const storyController = require('../controllers/storyController');
const {
  validateStoryIdParam,
  validateCreateStoryBody,
  validateReactStoryBody,
} = require('../middleware/storyValidation');

router.get('/feed', authMiddleware, storyController.getStoryFeed);
router.post('/', authMiddleware, validateCreateStoryBody, storyController.createStory);
router.post('/:id/view', authMiddleware, validateStoryIdParam, storyController.markStoryViewed);
router.post(
  '/:id/react',
  authMiddleware,
  validateStoryIdParam,
  validateReactStoryBody,
  storyController.reactToStory
);
router.get('/:id/viewers', authMiddleware, validateStoryIdParam, storyController.getStoryViewers);
router.delete('/:id', authMiddleware, validateStoryIdParam, storyController.deleteStory);

module.exports = router;
