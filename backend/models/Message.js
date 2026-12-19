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
    required: true,
  },

  content: {
    type: String,
    default: '',
  },

  attachments: [{
    url: { type: String, required: true },
    type: { type: String, enum: ['image', 'video', 'audio', 'file'], required: true },
    name: { type: String, default: '' },
    size: { type: Number, default: 0 },
    mimeType: { type: String, default: '' },
    duration: { type: Number, default: 0 },
  }],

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

  reactions: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    emoji: { type: String, required: true, maxlength: 16 },
  }],

  isDeleted: {
    type: Boolean,
    default: false,
  },

  isRead: {
    type: Boolean,
    default: false,
  },

  readAt: {
    type: Date,
    default: null,
  },
  
  sentAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model('Message', messageSchema);
