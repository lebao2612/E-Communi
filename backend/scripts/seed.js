/**
 * Deterministic local/E2E seed script for E-Community (BChat).
 *
 * Usage:
 *   node backend/scripts/seed.js           # Upsert fixtures idempotently
 *   node backend/scripts/seed.js --reset   # Wipe & re-seed local DB
 *   node backend/scripts/seed.js --force   # Required if MONGO_URI is non-local
 */
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Message = require('../models/Message');

const args = new Set(process.argv.slice(2));
const shouldReset = args.has('--reset');
const forceRemote = args.has('--force');
const allowProd = args.has('--allow-prod');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ecommunity_dev';
const DEFAULT_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'BChat@123456';

const extractDbName = (uri) => {
  const match = String(uri || '').match(/\/([^/?]+)(?:\?|$)/);
  return match ? match[1].toLowerCase() : '';
};

const isSafeDevUri = (uri) => {
  const dbName = extractDbName(uri);
  if (/^mongodb:\/\/(localhost|127\.0\.0\.1|mongodb)(:|\/)/i.test(uri)) {
    return true;
  }
  return dbName.endsWith('_dev') || dbName.endsWith('_test');
};

const run = async () => {
  const dbName = extractDbName(MONGO_URI);
  if (dbName === 'ecommunity' && !allowProd) {
    console.error('❌ Refusing to seed/reset production database "ecommunity".');
    console.error('   Switch MONGO_URI to /ecommunity_dev for local development.');
    process.exit(1);
  }

  if (!isSafeDevUri(MONGO_URI) && !forceRemote) {
    console.error('❌ Refusing to seed a non-local/non-dev MONGO_URI without --force.');
    console.error(`   Detected URI: ${MONGO_URI.replace(/\/\/[^@]+@/, '//***@')}`);
    process.exit(1);
  }

  await mongoose.connect(MONGO_URI);
  console.log('✅ Connected to MongoDB for seeding.');

  if (shouldReset) {
    await Promise.all([
      User.deleteMany({}),
      Post.deleteMany({}),
      Comment.deleteMany({}),
      Message.deleteMany({}),
    ]);
    console.log('🧹 Cleared User, Post, Comment, and Message collections.');
  }

  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);

  const fixtureUsers = [
    {
      username: 'admin_bchat',
      fullname: 'BChat Administrator',
      email: 'admin@bchat.local',
      role: 'admin',
      isVerifiedBadge: true,
      bio: 'System moderator & community steward.',
    },
    {
      username: 'alice_dev',
      fullname: 'Alice Nguyen',
      email: 'alice@bchat.local',
      role: 'user',
      isVerifiedBadge: true,
      bio: 'Fullstack engineer building realtime apps #bchat #engineering',
    },
    {
      username: 'bob_designer',
      fullname: 'Bob Tran',
      email: 'bob@bchat.local',
      role: 'user',
      isVerifiedBadge: false,
      bio: 'UI/UX designer — dark mode enthusiast.',
    },
    {
      username: 'charlie_ops',
      fullname: 'Charlie Le',
      email: 'charlie@bchat.local',
      role: 'user',
      isVerifiedBadge: false,
      bio: 'DevOps, Docker & reliability testing.',
    },
  ];

  const usersByUsername = {};
  for (const item of fixtureUsers) {
    const doc = await User.findOneAndUpdate(
      { username: item.username },
      {
        $setOnInsert: {
          ...item,
          password: passwordHash,
          authProvider: 'local',
          isEmailVerified: true,
        },
      },
      { upsert: true, new: true }
    );
    usersByUsername[item.username] = doc;
  }

  const admin = usersByUsername.admin_bchat;
  const alice = usersByUsername.alice_dev;
  const bob = usersByUsername.bob_designer;
  const charlie = usersByUsername.charlie_ops;

  // Mutual follow graph for feed & chat testing
  await User.updateOne(
    { _id: alice._id },
    { $addToSet: { following: { $each: [bob._id, charlie._id] }, followers: bob._id } }
  );
  await User.updateOne(
    { _id: bob._id },
    { $addToSet: { following: { $each: [alice._id, admin._id] }, followers: alice._id } }
  );
  await User.updateOne({ _id: charlie._id }, { $addToSet: { followers: alice._id } });
  await User.updateOne({ _id: admin._id }, { $addToSet: { followers: bob._id } });

  const existingPosts = await Post.countDocuments();
  if (existingPosts === 0) {
    const [post1, post2] = await Post.create([
      {
        user: alice._id,
        content:
          'Chào mừng đến với #bchat! Hệ thống harness & CI đã sẵn sàng. @bob_designer xem thử nhé!',
        hashtags: ['bchat', 'engineering'],
        likes: [bob._id, admin._id],
        privacy: 'public',
        replyPolicy: 'everyone',
      },
      {
        user: bob._id,
        content: 'Mọi người thích tính năng nào nhất trên #bchat tuần này?',
        hashtags: ['bchat', 'poll'],
        poll: {
          options: [
            { text: 'Chat Realtime & Voice', votes: [alice._id] },
            { text: 'WebRTC Video Call', votes: [charlie._id] },
            { text: 'Dark Theme Gold Accent', votes: [admin._id] },
          ],
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
        privacy: 'public',
        replyPolicy: 'everyone',
      },
    ]);

    const comment = await Comment.create({
      content: 'Giao diện Dark Theme + Gold rất nét!',
      user: bob._id,
      postId: post1._id,
      likes: [alice._id],
    });
    await Post.updateOne({ _id: post1._id }, { $addToSet: { comments: comment._id } });

    await Message.create({
      user1: alice._id,
      user2: bob._id,
      content: 'Hey Bob, test tin nhắn realtime 1-1 từ seed fixture!',
      messageType: 'text',
      isRead: false,
    });

    console.log(
      `✅ Created 2 sample posts (${post1._id}, ${post2._id}), 1 comment, and 1 message.`
    );
  } else {
    console.log(
      `ℹ️ Skipped sample posts (${existingPosts} post(s) already exist). Use --reset to recreate.`
    );
  }

  console.log('✅ Seed completed. Demo accounts (password: ' + DEFAULT_PASSWORD + '):');
  for (const u of fixtureUsers) {
    console.log(`   - ${u.role.padEnd(5)} | ${u.email.padEnd(20)} | @${u.username}`);
  }

  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error('❌ Seed failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
