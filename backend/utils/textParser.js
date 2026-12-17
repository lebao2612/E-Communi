const User = require('../models/User');
const { createNotification } = require('../services/notificationService');

const HASHTAG_REGEX = /#([\p{L}\p{N}_]{1,50})/gu;
const MENTION_REGEX = /(?:^|[^\w@])@([a-zA-Z0-9_.-]{2,32})/g;

const extractHashtags = (text) => {
    if (typeof text !== 'string' || !text.trim()) return [];
    const tags = new Set();
    let match;
    HASHTAG_REGEX.lastIndex = 0;
    while ((match = HASHTAG_REGEX.exec(text)) !== null) {
        const tag = match[1].toLowerCase().trim();
        if (tag) {
            tags.add(tag);
            if (tags.size >= 20) break;
        }
    }
    return Array.from(tags);
};

const extractMentions = (text) => {
    if (typeof text !== 'string' || !text.trim()) return [];
    const usernames = new Set();
    let match;
    MENTION_REGEX.lastIndex = 0;
    while ((match = MENTION_REGEX.exec(text)) !== null) {
        const username = match[1].trim();
        if (username) {
            usernames.add(username);
            if (usernames.size >= 20) break;
        }
    }
    return Array.from(usernames);
};

const notifyMentionedUsers = async ({
    content,
    senderId,
    postId = null,
    commentId = null,
    excludeUserIds = [],
}) => {
    const usernames = extractMentions(content);
    if (usernames.length === 0) return [];

    const excluded = new Set([
        senderId ? senderId.toString() : '',
        ...excludeUserIds.filter(Boolean).map((id) => id.toString()),
    ]);

    const mentionedUsers = await User.find({ username: { $in: usernames } }).select('_id username');
    if (!Array.isArray(mentionedUsers) || mentionedUsers.length === 0) return [];

    const recipients = mentionedUsers.filter((u) => !excluded.has(u._id.toString()));

    await Promise.allSettled(
        recipients.map((recipient) =>
            createNotification({
                recipientId: recipient._id,
                senderId,
                type: 'mention',
                postId,
                commentId,
            })
        )
    );

    return recipients.map((u) => u._id);
};

module.exports = {
    extractHashtags,
    extractMentions,
    notifyMentionedUsers,
};
