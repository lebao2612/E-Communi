const conversationService = require('../services/conversationService');
const asyncHandler = require('../utils/asyncHandler');

const getConversations = asyncHandler(async (req, res) => {
  const result = await conversationService.getUnifiedConversations(req.userId);
  res.status(200).json(result);
});

const createGroup = asyncHandler(async (req, res) => {
  const result = await conversationService.createGroupConversation({
    creatorId: req.userId,
    name: req.validated.name,
    participantIds: req.validated.participantIds,
    avatar: req.validated.avatar,
  });
  res.status(201).json(result);
});

const getGroupMessages = asyncHandler(async (req, res) => {
  const result = await conversationService.getGroupMessages({
    conversationId: req.validated.conversationId,
    currentUserId: req.userId,
    limit: req.validated.limit,
    before: req.validated.before,
  });
  res.status(200).json(result);
});

const sendGroupMessage = asyncHandler(async (req, res) => {
  const result = await conversationService.sendGroupMessage({
    conversationId: req.validated.conversationId,
    senderId: req.userId,
    content: req.validated.content,
    attachments: req.validated.attachments,
    messageType: req.validated.messageType,
    replyTo: req.validated.replyTo,
  });
  res.status(201).json(result);
});

const markGroupAsRead = asyncHandler(async (req, res) => {
  const result = await conversationService.markGroupConversationAsRead({
    conversationId: req.validated.conversationId,
    currentUserId: req.userId,
  });
  res.status(200).json(result);
});

const updateGroup = asyncHandler(async (req, res) => {
  const result = await conversationService.updateGroupConversation({
    conversationId: req.validated.conversationId,
    currentUserId: req.userId,
    name: req.validated.name,
    avatar: req.validated.avatar,
  });
  res.status(200).json(result);
});

const addGroupMembers = asyncHandler(async (req, res) => {
  const result = await conversationService.addGroupMembers({
    conversationId: req.validated.conversationId,
    currentUserId: req.userId,
    memberIds: req.validated.memberIds,
  });
  res.status(200).json(result);
});

const removeOrLeaveMember = asyncHandler(async (req, res) => {
  const result = await conversationService.removeOrLeaveGroupMember({
    conversationId: req.validated.conversationId,
    currentUserId: req.userId,
    targetMemberId: req.validated.memberId,
  });
  res.status(200).json(result);
});

module.exports = {
  getConversations,
  createGroup,
  getGroupMessages,
  sendGroupMessage,
  markGroupAsRead,
  updateGroup,
  addGroupMembers,
  removeOrLeaveMember,
};
