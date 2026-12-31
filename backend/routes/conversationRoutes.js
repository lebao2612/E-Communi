const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const conversationController = require('../controllers/conversationController');
const {
  validateConversationIdParam,
  validateMemberIdParam,
  validateCreateGroupBody,
  validateGroupMessagesQuery,
  validateSendGroupMessageBody,
  validateUpdateGroupBody,
  validateAddMembersBody,
} = require('../middleware/conversationValidation');

router.get('/', authMiddleware, conversationController.getConversations);
router.post('/group', authMiddleware, validateCreateGroupBody, conversationController.createGroup);

router.get(
  '/:conversationId/messages/search',
  authMiddleware,
  validateConversationIdParam,
  conversationController.searchGroupMessages
);

router.get(
  '/:conversationId/shared-media',
  authMiddleware,
  validateConversationIdParam,
  conversationController.getGroupSharedMedia
);

router.get(
  '/:conversationId/pinned',
  authMiddleware,
  validateConversationIdParam,
  conversationController.getPinnedGroupMessages
);

router.post(
  '/:conversationId/pin/:messageId',
  authMiddleware,
  validateConversationIdParam,
  conversationController.pinGroupMessage
);

router.delete(
  '/:conversationId/pin/:messageId',
  authMiddleware,
  validateConversationIdParam,
  conversationController.unpinGroupMessage
);

router.get(
  '/:conversationId/messages',
  authMiddleware,
  validateConversationIdParam,
  validateGroupMessagesQuery,
  conversationController.getGroupMessages
);

router.post(
  '/:conversationId/messages',
  authMiddleware,
  validateConversationIdParam,
  validateSendGroupMessageBody,
  conversationController.sendGroupMessage
);

router.patch(
  '/:conversationId/read',
  authMiddleware,
  validateConversationIdParam,
  conversationController.markGroupAsRead
);

router.patch(
  '/:conversationId',
  authMiddleware,
  validateConversationIdParam,
  validateUpdateGroupBody,
  conversationController.updateGroup
);

router.post(
  '/:conversationId/members',
  authMiddleware,
  validateConversationIdParam,
  validateAddMembersBody,
  conversationController.addGroupMembers
);

router.delete(
  '/:conversationId/members/:memberId',
  authMiddleware,
  validateConversationIdParam,
  validateMemberIdParam,
  conversationController.removeOrLeaveMember
);

module.exports = router;
