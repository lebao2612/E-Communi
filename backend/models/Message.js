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
    type: { type: String, enum: ['image', 'video', 'file'], required: true },
    name: { type: String, default: '' },
    size: { type: Number, default: 0 },
    mimeType: { type: String, default: '' },
  }],

  messageType: {
    type: String,
    enum: ['text', 'media', 'system'],
    default: 'text',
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
