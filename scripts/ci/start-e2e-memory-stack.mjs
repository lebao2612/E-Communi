import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const backendDir = path.join(rootDir, 'backend');

const requireFromBackend = createRequire(path.join(backendDir, 'package.json'));

const port = Number(process.env.E2E_BACKEND_PORT || process.env.PORT || 5000);
const frontendUrl = process.env.E2E_FRONTEND_URL || 'http://localhost:3000';

// Isolated in-memory CI/E2E environment — never touches MongoDB Atlas, Redis Cloud, or Sentry.
process.env.PORT = String(port);
process.env.FE_URL = frontendUrl;
process.env.ACCESS_TOKEN_SECRET =
  process.env.ACCESS_TOKEN_SECRET || 'ci-e2e-access-token-secret-2026';
process.env.REFRESH_TOKEN_SECRET =
  process.env.REFRESH_TOKEN_SECRET || 'ci-e2e-refresh-token-secret-2026';
process.env.NODE_ENV = 'development';
process.env.SENTRY_DSN = '';
process.env.REDIS_URL = '';
process.env.SIGHTENGINE_MODERATION_ENABLED = 'false';

const mongoose = requireFromBackend('mongoose');
const bcrypt = requireFromBackend('bcryptjs');
const { MongoMemoryServer } = requireFromBackend('mongodb-memory-server');

const app = requireFromBackend('./app.js');
const { initRealtimeServices, closeRealtimeServices } = requireFromBackend(
  './services/realtimeService.js'
);
const User = requireFromBackend('./models/User.js');
const Post = requireFromBackend('./models/Post.js');
const Comment = requireFromBackend('./models/Comment.js');
const Message = requireFromBackend('./models/Message.js');
const Conversation = requireFromBackend('./models/Conversation.js');
const Story = requireFromBackend('./models/Story.js');
const Notification = requireFromBackend('./models/Notification.js');
const Report = requireFromBackend('./models/Report.js');

const makeAvatarSvg = (bg, initials) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" rx="80" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#1a1a1a" font-family="Arial,sans-serif" font-size="58" font-weight="700">${initials}</text></svg>`
  )}`;

const makeCardImgSvg = (c1, c2, title) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="540" viewBox="0 0 900 540"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="900" height="540" fill="url(#g)"/><text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="40" font-weight="700">${title}</text></svg>`
  )}`;

async function seedFixtures() {
  const passwordHash = await bcrypt.hash(process.env.E2E_USER_PASSWORD || 'BChat@123456', 10);

  const [alice, bob, charlie, dave] = await User.create([
    {
      username: 'alice_admin',
      fullname: 'Lê Bảo (Admin)',
      email: process.env.E2E_USER_EMAIL || 'alice@bchat.local',
      password: passwordHash,
      isEmailVerified: true,
      role: 'admin',
      isVerifiedBadge: true,
      avatar: makeAvatarSvg('#eab308', 'LB'),
      bio: 'BChat Core Team • CI E2E Admin',
    },
    {
      username: 'bob_dev',
      fullname: 'Nguyễn Minh Khoa',
      email: 'bob@bchat.local',
      password: passwordHash,
      isEmailVerified: true,
      role: 'user',
      isVerifiedBadge: true,
      avatar: makeAvatarSvg('#38bdf8', 'MK'),
      bio: 'Backend & Realtime Systems',
    },
    {
      username: 'charlie_ux',
      fullname: 'Trần Thảo Vy',
      email: 'charlie@bchat.local',
      password: passwordHash,
      isEmailVerified: true,
      role: 'user',
      isVerifiedBadge: false,
      avatar: makeAvatarSvg('#f472b6', 'TV'),
      bio: 'UI/UX Designer',
    },
    {
      username: 'dave_guest',
      fullname: 'Phạm Quốc Hưng',
      email: 'dave@bchat.local',
      password: passwordHash,
      isEmailVerified: true,
      role: 'user',
      isVerifiedBadge: false,
      avatar: makeAvatarSvg('#a78bfa', 'QH'),
      bio: 'Community Member',
    },
  ]);

  // Mutual friendships: Alice <-> Bob, Alice <-> Charlie, Bob <-> Charlie (Dave is non-mutual)
  await User.findByIdAndUpdate(alice._id, {
    following: [bob._id, charlie._id],
    followers: [bob._id, charlie._id],
  });
  await User.findByIdAndUpdate(bob._id, {
    following: [alice._id, charlie._id],
    followers: [alice._id, charlie._id],
  });
  await User.findByIdAndUpdate(charlie._id, {
    following: [alice._id, bob._id],
    followers: [alice._id, bob._id],
  });

  const img1 = makeCardImgSvg('#282828', '#eab308', 'BChat CI E2E');
  const img2 = makeCardImgSvg('#1a1a1a', '#ca8a04', 'Responsive Grid');

  const post1 = await Post.create({
    user: alice._id,
    content: 'Chào mừng đến với bản kiểm thử CI E2E của #ECommunity #DesignSystem',
    images: [img1, img2],
    media: [
      { url: img1, type: 'image' },
      { url: img2, type: 'image' },
    ],
    hashtags: ['ecommunity', 'designsystem'],
    privacy: 'public',
    replyPolicy: 'everyone',
    likes: [bob._id],
  });

  await User.findByIdAndUpdate(alice._id, { pinnedPost: post1._id, savedPosts: [post1._id] });

  const post2 = await Post.create({
    user: bob._id,
    content: 'Bạn thích tính năng nào nhất trên #BChat?',
    hashtags: ['bchat'],
    privacy: 'public',
    replyPolicy: 'everyone',
    poll: {
      options: [
        { text: 'Messenger-Pro & Group Chat', votes: [alice._id] },
        { text: 'Stories 24h TTL', votes: [bob._id] },
      ],
      expiresAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    },
  });

  const postDave = await Post.create({
    user: dave._id,
    content: 'Tối ưu hiệu năng ảnh lazy loading trên #Frontend',
    hashtags: ['frontend'],
    privacy: 'public',
  });

  const comment1 = await Comment.create({
    content: 'Layout chuẩn Dark & Gold!',
    user: bob._id,
    postId: post1._id,
  });
  await Post.findByIdAndUpdate(post1._id, { comments: [comment1._id] });

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const aliceStory = await Story.create({
    user: alice._id,
    mediaType: 'text',
    caption: 'BChat CI Smoke Story ✨',
    backgroundColor: 'linear-gradient(135deg, #eab308, #b45309)',
    privacy: 'public',
    expiresAt,
    reactions: [{ user: bob._id, emoji: '🔥', createdAt: new Date() }],
  });

  await Story.create({
    user: bob._id,
    mediaType: 'text',
    caption: 'Tin 24h từ Nguyễn Minh Khoa',
    backgroundColor: 'linear-gradient(135deg, #1f2937, #ca8a04)',
    privacy: 'public',
    expiresAt,
  });

  await Message.create({
    user1: bob._id,
    user2: alice._id,
    content: 'Chào Bảo, gửi link tài liệu https://github.com/bchat/docs nhé!',
    messageType: 'text',
  });

  const groupConv = await Conversation.create({
    type: 'group',
    name: 'BChat Core Team',
    participants: [alice._id, bob._id, charlie._id],
    admins: [alice._id],
    createdBy: alice._id,
    lastMessageAt: new Date(),
  });

  const groupMsg = await Message.create({
    user1: bob._id,
    user2: null,
    conversationId: groupConv._id,
    content: 'Nhóm đã sẵn sàng cho kiểm thử E2E!',
    messageType: 'text',
    readBy: [bob._id],
  });
  groupConv.lastMessage = groupMsg._id;
  groupConv.lastMessageAt = groupMsg.sentAt;
  await groupConv.save();

  await Notification.create({
    recipient: alice._id,
    sender: bob._id,
    type: 'story_react',
    story: aliceStory._id,
    reactionEmoji: '🔥',
    read: false,
  });

  await Report.create({
    reporter: charlie._id,
    targetType: 'post',
    targetId: postDave._id,
    reason: 'spam',
    details: 'Seeded pending report for Admin E2E smoke test',
    status: 'pending',
  });

  console.log(
    `[E2E-Stack] Seeded 4 users, 3 posts (${post2._id}), 1 story, 1 group chat, 1 notification, 1 report.`
  );
}

async function main() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await seedFixtures();

  const server = http.createServer(app);
  await initRealtimeServices({
    app,
    server,
    allowedOrigins: [frontendUrl, 'http://localhost:3000', 'http://127.0.0.1:3000'],
  });

  server.listen(port, () => {
    console.log(`[E2E-Stack] Isolated in-memory backend ready at http://localhost:${port}`);
  });

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await closeRealtimeServices().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('[E2E-Stack] Failed to boot isolated stack:', err);
  process.exit(1);
});
