const express = require('express');
const router = express.Router();
const messageController = require('../controllers/messageController');
const authMiddleware = require('../middleware/auth');
const {
  validateSendMessageBody,
  validateGetMessagesByFriendParams,
  validateMarkConversationAsReadParams,
  validateReactMessageBody,
  validateMessageIdParam,
} = require('../middleware/messageValidation');

// POST /api/messages/send
router.post('/send', authMiddleware, validateSendMessageBody, messageController.sendMessage);

// GET /api/messages/unread/summary
router.get('/unread/summary', authMiddleware, messageController.getUnreadSummary);

// GET /api/messages/search?friendId=...&q=... (Task B2 - declared before /:friendId)
router.get('/search', authMiddleware, messageController.searchDirectMessages);

// GET /api/messages/shared-media?friendId=...&tab=media|files|links (Task B2 - declared before /:friendId)
router.get('/shared-media', authMiddleware, messageController.getDirectSharedMedia);

// GET /api/messages/pinned/:friendId (Task B3 - declared before /:friendId)
router.get('/pinned/:friendId', authMiddleware, messageController.getPinnedDirectMessages);

// PATCH /api/messages/read/:friendId
router.patch(
  '/read/:friendId',
  authMiddleware,
  validateMarkConversationAsReadParams,
  messageController.markConversationAsRead
);

// PATCH /api/messages/:id (Chỉnh sửa tin nhắn trong 15 phút - Task B3)
router.patch('/:id', authMiddleware, validateMessageIdParam, messageController.editMessage);

// POST / DELETE /api/messages/:id/pin (Ghim / Bỏ ghim tin nhắn cá nhân - Task B3)
router.post('/:id/pin', authMiddleware, validateMessageIdParam, messageController.pinDirectMessage);
router.delete(
  '/:id/pin',
  authMiddleware,
  validateMessageIdParam,
  messageController.unpinDirectMessage
);

// PUT /api/messages/:id/react (Thả / gỡ cảm xúc tin nhắn)
router.put(
  '/:id/react',
  authMiddleware,
  validateReactMessageBody,
  messageController.reactToMessage
);

// DELETE /api/messages/:id (Thu hồi tin nhắn)
router.delete('/:id', authMiddleware, validateMessageIdParam, messageController.unsendMessage);

// GET /api/messages/:friendId
router.get(
  '/:friendId',
  authMiddleware,
  validateGetMessagesByFriendParams,
  messageController.getMessagesBetweenUsers
);

module.exports = router;
