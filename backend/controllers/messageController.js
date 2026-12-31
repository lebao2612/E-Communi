const messageService = require('../services/messageService');
const chatArchiveService = require('../services/chatArchiveService');
const messageMutationService = require('../services/messageMutationService');
const asyncHandler = require('../utils/asyncHandler');

const sendMessage = asyncHandler(async (req, res) => {
  const result = await messageService.sendMessage({
    user1: req.validated.user1,
    user2: req.validated.user2,
    content: req.validated.content,
    attachments: req.validated.attachments,
    messageType: req.validated.messageType,
    replyTo: req.validated.replyTo,
    linkPreview: req.validated.linkPreview,
  });

  res.status(201).json(result);
});

const getMessagesBetweenUsers = asyncHandler(async (req, res) => {
  const result = await messageService.getMessagesBetweenUsers({
    user1: req.validated.user1,
    user2: req.validated.user2,
    limit: req.validated.limit,
    before: req.validated.before,
  });

  res.status(200).json(result);
});

const getUnreadSummary = asyncHandler(async (req, res) => {
  const result = await messageService.getUnreadSummary(req.userId);
  res.status(200).json(result);
});

const markConversationAsRead = asyncHandler(async (req, res) => {
  const result = await messageService.markConversationAsRead({
    friendId: req.validated.friendId,
    currentUserId: req.validated.currentUserId,
  });

  res.status(200).json(result);
});

const reactToMessage = asyncHandler(async (req, res) => {
  const result = await messageService.reactToMessage({
    messageId: req.validated.messageId,
    currentUserId: req.userId,
    emoji: req.validated.emoji,
  });

  res.status(200).json(result);
});

const unsendMessage = asyncHandler(async (req, res) => {
  const result = await messageService.unsendMessage({
    messageId: req.validated.messageId,
    currentUserId: req.userId,
  });

  res.status(200).json(result);
});

const searchDirectMessages = asyncHandler(async (req, res) => {
  const result = await chatArchiveService.searchDirectMessages({
    currentUserId: req.userId,
    friendId: req.query.friendId,
    q: req.query.q,
    limit: req.query.limit,
  });

  res.status(200).json(result);
});

const getDirectSharedMedia = asyncHandler(async (req, res) => {
  const result = await chatArchiveService.getDirectSharedMedia({
    currentUserId: req.userId,
    friendId: req.query.friendId,
    tab: req.query.tab,
    limit: req.query.limit,
    before: req.query.before || null,
  });

  res.status(200).json(result);
});

const editMessage = asyncHandler(async (req, res) => {
  const result = await messageMutationService.editMessage({
    messageId: req.validated.messageId,
    currentUserId: req.userId,
    content: req.body?.content,
  });

  res.status(200).json(result);
});

const getPinnedDirectMessages = asyncHandler(async (req, res) => {
  const result = await messageMutationService.getPinnedDirectMessages({
    currentUserId: req.userId,
    friendId: req.params.friendId,
  });

  res.status(200).json(result);
});

const pinDirectMessage = asyncHandler(async (req, res) => {
  const result = await messageMutationService.togglePinDirectMessage({
    messageId: req.validated.messageId,
    currentUserId: req.userId,
    pin: true,
  });

  res.status(200).json(result);
});

const unpinDirectMessage = asyncHandler(async (req, res) => {
  const result = await messageMutationService.togglePinDirectMessage({
    messageId: req.validated.messageId,
    currentUserId: req.userId,
    pin: false,
  });

  res.status(200).json(result);
});

module.exports = {
  sendMessage,
  getMessagesBetweenUsers,
  getUnreadSummary,
  markConversationAsRead,
  reactToMessage,
  unsendMessage,
  searchDirectMessages,
  getDirectSharedMedia,
  editMessage,
  getPinnedDirectMessages,
  pinDirectMessage,
  unpinDirectMessage,
};
