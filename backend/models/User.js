const mongoose = require('mongoose');
const { normalizeSearchText } = require('../utils/textNormalize');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
  },

  fullname: {
    type: String,
    required: true,
  },

  fullnameNormalized: {
    type: String,
    default: '',
    index: true,
  },

  email: {
    type: String,
    required: [true, 'Email là bắt buộc'],
    trim: true,
    lowercase: true,
    unique: true,
    sparse: true,
    default: undefined,
  },

  password: {
    type: String,
    required: true,
  },

  googleId: {
    type: String,
    sparse: true,
    unique: true,
  },

  authProvider: {
    type: String,
    enum: ['local', 'google'],
    default: 'local',
  },

  isEmailVerified: {
    type: Boolean,
    default: false,
  },

  refreshToken: {
    type: String,
  },

  sessions: [
    {
      sessionId: {
        type: String,
        required: true,
      },
      tokenHash: {
        type: String,
        required: true,
      },
      deviceName: {
        type: String,
        default: 'Thiết bị không xác định',
      },
      userAgent: {
        type: String,
        default: '',
      },
      ip: {
        type: String,
        default: '',
      },
      createdAt: {
        type: Date,
        default: Date.now,
      },
      lastActiveAt: {
        type: Date,
        default: Date.now,
      },
      expiresAt: {
        type: Date,
        required: true,
      },
    },
  ],

  createdAt: {
    type: Date,
    default: Date.now,
  },

  avatar: {
    type: String,
    default: 'https://cdn-icons-png.flaticon.com/512/149/149071.png',
  },

  coverImage: {
    type: String,
    default: '',
  },

  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user',
  },

  isVerifiedBadge: {
    type: Boolean,
    default: false,
  },

  isSuspended: {
    type: Boolean,
    default: false,
  },

  isPrivateAccount: {
    type: Boolean,
    default: false,
  },

  followRequests: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  twoFactorEnabled: {
    type: Boolean,
    default: false,
  },

  twoFactorSecret: {
    type: String,
    default: '',
  },

  twoFactorTempSecret: {
    type: String,
    default: '',
  },

  twoFactorBackupCodes: [
    {
      type: String,
    },
  ],

  pinnedPost: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Post',
    default: null,
  },

  bio: {
    type: String,
    default: '',
  },

  socialLinks: {
    type: Array,
    default: [],
  },

  followers: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  following: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  savedPosts: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
    },
  ],

  blockedUsers: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  blockedBy: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  mutedUsers: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  ],

  notificationPreferences: {
    likes: { type: Boolean, default: true },
    comments: { type: Boolean, default: true },
    follows: { type: Boolean, default: true },
    mentions: { type: Boolean, default: true },
    stories: { type: Boolean, default: true },
    groups: { type: Boolean, default: true },
  },
});

userSchema.pre('save', function syncNormalizedFullname() {
  if (this.isModified('fullname') || !this.fullnameNormalized) {
    this.fullnameNormalized = normalizeSearchText(this.fullname);
  }
});

userSchema.index({ username: 'text', fullname: 'text' });

module.exports = mongoose.model('User', userSchema);
