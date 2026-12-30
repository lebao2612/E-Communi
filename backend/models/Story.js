const mongoose = require('mongoose');

const STORY_TTL_MS = 24 * 60 * 60 * 1000;

const storySchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  mediaUrl: {
    type: String,
    default: '',
    trim: true,
  },
  mediaType: {
    type: String,
    enum: ['image', 'video', 'text'],
    default: 'text',
    required: true,
  },
  caption: {
    type: String,
    default: '',
    trim: true,
    maxlength: 300,
  },
  backgroundColor: {
    type: String,
    default: 'linear-gradient(135deg, #1f1f1f 0%, #3a2d0a 100%)',
    maxlength: 120,
  },
  privacy: {
    type: String,
    enum: ['public', 'followers'],
    default: 'public',
  },
  viewers: [
    {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
      viewedAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  reactions: [
    {
      user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
      emoji: {
        type: String,
        required: true,
        maxlength: 16,
      },
      createdAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  createdAt: {
    type: Date,
    default: Date.now,
  },
  expiresAt: {
    type: Date,
    required: true,
    default: () => new Date(Date.now() + STORY_TTL_MS),
  },
});

// MongoDB TTL index: automatically purges expired stories after 24 hours
storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
storySchema.index({ user: 1, expiresAt: -1, createdAt: 1 });
storySchema.index({ expiresAt: -1, createdAt: -1 });

module.exports = mongoose.model('Story', storySchema);
