const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  user1: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },

  user2: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },

  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    default: null,
  },

  content: {
    type: String,
    default: '',
  },

  attachments: [
    {
      url: { type: String, required: true },
      type: { type: String, enum: ['image', 'video', 'audio', 'file'], required: true },
      name: { type: String, default: '' },
      size: { type: Number, default: 0 },
      mimeType: { type: String, default: '' },
      duration: { type: Number, default: 0 },
    },
  ],

  messageType: {
    type: String,
    enum: ['text', 'media', 'system'],
    default: 'text',
  },

  replyTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Message',
    default: null,
  },

  storyReply: {
    storyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Story', default: null },
    mediaUrl: { type: String, default: '' },
    mediaType: { type: String, enum: ['image', 'video', 'text', ''], default: '' },
    caption: { type: String, default: '' },
    backgroundColor: { type: String, default: '' },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    expiresAt: { type: Date, default: null },
  },

  linkPreview: {
    url: { type: String, default: '' },
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    siteName: { type: String, default: '' },
  },

  reactions: [
    {
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
      emoji: { type: String, required: true, maxlength: 16 },
    },
  ],

  isDeleted: {
    type: Boolean,
    default: false,
  },

  editedAt: {
    type: Date,
    default: null,
  },

  pinnedAt: {
    type: Date,
    default: null,
  },

  pinnedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },

  isRead: {
    type: Boolean,
    default: false,
  },

  readAt: {
    type: Date,
    default: null,
  },

  readBy: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  sentAt: {
    type: Date,
    default: Date.now,
  },
});

// Compound indexes for 1-1 & group conversation cursor pagination and unread aggregation
messageSchema.index({ user1: 1, user2: 1, _id: -1 });
messageSchema.index({ user2: 1, isRead: 1, user1: 1 });
messageSchema.index({ conversationId: 1, _id: -1 });

module.exports = mongoose.model('Message', messageSchema);
