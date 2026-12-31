const mongoose = require('mongoose');
const { normalizeSearchText } = require('../utils/textNormalize');

const postSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },

  images: [
    {
      type: String,
    },
  ],

  media: [
    {
      url: {
        type: String,
        required: true,
      },
      type: {
        type: String,
        enum: ['image', 'video'],
        required: true,
      },
    },
  ],

  poll: {
    options: [
      {
        text: {
          type: String,
          required: true,
          trim: true,
          maxlength: 100,
        },
        votes: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
          },
        ],
      },
    ],
    expiresAt: {
      type: Date,
      default: null,
    },
  },

  content: {
    type: String,
    default: '',
  },

  contentNormalized: {
    type: String,
    default: '',
    index: true,
  },

  linkPreview: {
    url: { type: String, default: '' },
    title: { type: String, default: '' },
    description: { type: String, default: '' },
    image: { type: String, default: '' },
    siteName: { type: String, default: '' },
  },

  postType: {
    type: String,
    enum: ['original', 'repost', 'quote'],
    default: 'original',
  },

  repostOf: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Post',
    default: null,
  },

  quoteText: {
    type: String,
    default: '',
  },

  repostCount: {
    type: Number,
    default: 0,
  },

  repostedBy: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  hashtags: [
    {
      type: String,
      lowercase: true,
      trim: true,
    },
  ],

  privacy: {
    type: String,
    enum: ['public', 'followers'],
    default: 'public',
  },

  replyPolicy: {
    type: String,
    enum: ['everyone', 'followers', 'nobody'],
    default: 'everyone',
  },

  status: {
    type: String,
    enum: ['published', 'draft', 'scheduled'],
    default: 'published',
    index: true,
  },

  scheduledAt: {
    type: Date,
    default: null,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },

  likes: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  comments: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Comment',
    },
  ],
});

postSchema.pre('save', function syncNormalizedContent() {
  if (this.isModified('content') || this.isModified('quoteText') || !this.contentNormalized) {
    this.contentNormalized = normalizeSearchText(`${this.content || ''} ${this.quoteText || ''}`);
  }
});

postSchema.index({ content: 'text' });
postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ user: 1, createdAt: -1, _id: -1 });
postSchema.index({ repostOf: 1, user: 1 });
postSchema.index({ hashtags: 1, createdAt: -1, _id: -1 });
postSchema.index({ status: 1, scheduledAt: 1 });
postSchema.index({ user: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Post', postSchema);
