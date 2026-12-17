const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },

    images: [{
        type: String,
    }],

    content: {
        type: String,
        default: '',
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

    repostedBy: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    }],

    hashtags: [{
        type: String,
        lowercase: true,
        trim: true,
    }],

    privacy: {
        type: String,
        enum: ['public', 'followers'],
        default: 'public'
    },

    createdAt: {
        type: Date,
        default: Date.now,
    },

    likes: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],

    comments: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Comment'
    }]
});

postSchema.index({ content: 'text' });
postSchema.index({ createdAt: -1, _id: -1 });
postSchema.index({ user: 1, createdAt: -1, _id: -1 });
postSchema.index({ repostOf: 1, user: 1 });
postSchema.index({ hashtags: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('Post', postSchema);