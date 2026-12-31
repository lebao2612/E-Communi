const conversationService = require('../services/conversationService');
const chatArchiveService = require('../services/chatArchiveService');
const messageMutationService = require('../services/messageMutationService');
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
    linkPreview: req.validated.linkPreview,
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

const searchGroupMessages = asyncHandler(async (req, res) => {
  const result = await chatArchiveService.searchGroupMessages({
    conversationId: req.validated.conversationId,
    currentUserId: req.userId,
    q: req.query.q,
    limit: req.query.limit,
  });
  res.status(200).json(result);
});

const getGroupSharedMedia = asyncHandler(async (req, res) => {
  const result = await chatArchiveService.getGroupSharedMedia({
    conversationId: req.validated.conversationId,
    currentUserId: req.userId,
    tab: req.query.tab,
    limit: req.query.limit,
    before: req.query.before || null,
  });
  res.status(200).json(result);
});

const getPinnedGroupMessages = asyncHandler(async (req, res) => {
  const result = await messageMutationService.getPinnedGroupMessages({
    conversationId: req.validated.conversationId,
    currentUserId: req.userId,
  });
  res.status(200).json(result);
});

const pinGroupMessage = asyncHandler(async (req, res) => {
  const result = await messageMutationService.togglePinGroupMessage({
    conversationId: req.validated.conversationId,
    messageId: req.params.messageId,
    currentUserId: req.userId,
    pin: true,
  });
  res.status(200).json(result);
});

const unpinGroupMessage = asyncHandler(async (req, res) => {
  const result = await messageMutationService.togglePinGroupMessage({
    conversationId: req.validated.conversationId,
    messageId: req.params.messageId,
    currentUserId: req.userId,
    pin: false,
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
  searchGroupMessages,
  getGroupSharedMedia,
  getPinnedGroupMessages,
  pinGroupMessage,
  unpinGroupMessage,
};
