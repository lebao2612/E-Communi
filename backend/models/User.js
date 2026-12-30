const mongoose = require('mongoose');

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
});

userSchema.index({ username: 'text', fullname: 'text' });

module.exports = mongoose.model('User', userSchema);
