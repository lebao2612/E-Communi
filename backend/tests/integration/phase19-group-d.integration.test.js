process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-phase19';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-phase19';
process.env.CRON_SECRET = 'test-cron-secret-phase19';

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../../app');
const User = require('../../models/User');
const Post = require('../../models/Post');
const AuditLog = require('../../models/AuditLog');

const makeAuth = (userId) =>
  `Bearer ${jwt.sign({ userId: String(userId) }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' })}`;

describe('Phase 19 — Group D Integration Tests (Tasks D1 & D2)', () => {
  let mongod;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongod) {
      await mongod.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  });

  const seedAdminAndUser = async () => {
    const password = await bcrypt.hash('Pass1234!', 10);
    const admin = await User.create({
      username: 'admin_d',
      fullname: 'Quản Trị D',
      email: 'admin_d@bchat.test',
      password,
      role: 'admin',
      isEmailVerified: true,
    });
    const member = await User.create({
      username: 'member_d',
      fullname: 'Thành Viên D',
      email: 'member_d@bchat.test',
      password,
      role: 'user',
      isEmailVerified: true,
    });
    return { admin, member };
  };

  describe('Task D1 — Admin Audit Log & Direct Post Moderation', () => {
    test('records AuditLog for admin verify/suspend/direct-delete actions and blocks non-admins (403)', async () => {
      const { admin, member } = await seedAdminAndUser();

      const post = await Post.create({
        user: member._id,
        content: 'Bài viết cần kiểm duyệt trực tiếp #spam',
        hashtags: ['spam'],
        privacy: 'public',
      });

      // Non-admin rejected with 403
      const nonAdminLogs = await request(app)
        .get('/api/admin/audit-logs')
        .set('Authorization', makeAuth(member._id));
      expect(nonAdminLogs.statusCode).toBe(403);

      // Admin searches posts accent-insensitively
      const postsRes = await request(app)
        .get('/api/admin/posts?q=kiem+duyet')
        .set('Authorization', makeAuth(admin._id));
      expect(postsRes.statusCode).toBe(200);
      expect(postsRes.body.posts).toHaveLength(1);
      expect(String(postsRes.body.posts[0]._id)).toBe(String(post._id));

      // Admin toggles verified badge -> logged
      const verifyRes = await request(app)
        .patch(`/api/admin/users/${member._id}/verify`)
        .set('Authorization', makeAuth(admin._id));
      expect(verifyRes.statusCode).toBe(200);

      // Admin suspends user -> logged
      const suspendRes = await request(app)
        .patch(`/api/admin/users/${member._id}/suspend`)
        .set('Authorization', makeAuth(admin._id));
      expect(suspendRes.statusCode).toBe(200);
      expect(suspendRes.body.user.isSuspended).toBe(true);

      // Admin deletes post directly with reason -> logged & deleted from DB
      const delRes = await request(app)
        .delete(`/api/admin/posts/${post._id}`)
        .set('Authorization', makeAuth(admin._id))
        .send({ reason: 'Vi phạm quy định cộng đồng' });
      expect(delRes.statusCode).toBe(200);
      expect(await Post.findById(post._id)).toBeNull();

      // Verify AuditLog contains all 3 actions ordered newest first
      const logsRes = await request(app)
        .get('/api/admin/audit-logs')
        .set('Authorization', makeAuth(admin._id));
      expect(logsRes.statusCode).toBe(200);
      expect(logsRes.body.logs).toHaveLength(3);
      expect(logsRes.body.logs[0].action).toBe('delete_post');
      expect(logsRes.body.logs[0].reason).toBe('Vi phạm quy định cộng đồng');
      expect(logsRes.body.logs[1].action).toBe('suspend_user');
      expect(logsRes.body.logs[2].action).toBe('verify_user');
      expect(await AuditLog.countDocuments({})).toBe(3);
    });
  });

  describe('Task D2 — Drafts & Scheduled Posts (Zero Leak & Cron Publish)', () => {
    test('isolates drafts and scheduled posts from Feed, Search, Hashtag, Profile, and Detail (404 for strangers)', async () => {
      const { admin: stranger, member: author } = await seedAdminAndUser();

      // Create draft post
      const draftRes = await request(app)
        .post('/api/posts')
        .set('Authorization', makeAuth(author._id))
        .send({
          content: 'Bản nháp bí mật #secretphase19',
          privacy: 'public',
          status: 'draft',
        });
      expect(draftRes.statusCode).toBe(201);
      expect(draftRes.body.post.status).toBe('draft');
      const draftId = draftRes.body.post._id;

      // Reject scheduled post in the past (400)
      const pastScheduleRes = await request(app)
        .post('/api/posts')
        .set('Authorization', makeAuth(author._id))
        .send({
          content: 'Quá khứ',
          status: 'scheduled',
          scheduledAt: new Date(Date.now() - 60_000).toISOString(),
        });
      expect(pastScheduleRes.statusCode).toBe(400);

      // Create future scheduled post
      const futureDate = new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const schedRes = await request(app)
        .post('/api/posts')
        .set('Authorization', makeAuth(author._id))
        .send({
          content: 'Bài hẹn giờ tương lai #secretphase19',
          privacy: 'public',
          status: 'scheduled',
          scheduledAt: futureDate,
        });
      expect(schedRes.statusCode).toBe(201);
      expect(schedRes.body.post.status).toBe('scheduled');
      const schedId = schedRes.body.post._id;

      // Zero leak: Feed, Search, Hashtag, Profile, All Posts, and Post Detail for stranger
      const [feedRes, searchRes, tagRes, profileRes, detailStrangerRes, detailOwnerRes, mineRes] =
        await Promise.all([
          request(app).get('/api/posts/feed?feed=all').set('Authorization', makeAuth(stranger._id)),
          request(app)
            .get('/api/search?q=secretphase19')
            .set('Authorization', makeAuth(stranger._id)),
          request(app)
            .get('/api/posts/hashtag/secretphase19')
            .set('Authorization', makeAuth(stranger._id)),
          request(app)
            .get(`/api/posts/getPostById?userId=${author._id}`)
            .set('Authorization', makeAuth(stranger._id)),
          request(app)
            .get(`/api/posts/detail/${draftId}`)
            .set('Authorization', makeAuth(stranger._id)),
          request(app)
            .get(`/api/posts/detail/${draftId}`)
            .set('Authorization', makeAuth(author._id)),
          request(app).get('/api/posts/mine/drafts').set('Authorization', makeAuth(author._id)),
        ]);

      expect(feedRes.statusCode).toBe(200);
      expect(feedRes.body.data).toHaveLength(0);
      expect(searchRes.statusCode).toBe(200);
      expect(searchRes.body.data.posts).toHaveLength(0);
      expect(searchRes.body.data.hashtags).toHaveLength(0);
      expect(tagRes.statusCode).toBe(200);
      expect(tagRes.body.data).toHaveLength(0);
      expect(profileRes.statusCode).toBe(200);
      expect(profileRes.body.data).toHaveLength(0);
      expect(detailStrangerRes.statusCode).toBe(404);
      expect(detailOwnerRes.statusCode).toBe(200);
      expect(mineRes.statusCode).toBe(200);
      expect(mineRes.body.data).toHaveLength(2);

      // Non-owner cannot publish-now (403)
      const forbiddenPub = await request(app)
        .post(`/api/posts/${draftId}/publish-now`)
        .set('Authorization', makeAuth(stranger._id));
      expect(forbiddenPub.statusCode).toBe(403);

      // Owner publishes draft now -> visible in feed immediately
      const pubNowRes = await request(app)
        .post(`/api/posts/${draftId}/publish-now`)
        .set('Authorization', makeAuth(author._id));
      expect(pubNowRes.statusCode).toBe(200);
      expect(pubNowRes.body.post.status).toBe('published');

      const feedAfterPub = await request(app)
        .get('/api/posts/feed?feed=all')
        .set('Authorization', makeAuth(stranger._id));
      expect(feedAfterPub.body.data).toHaveLength(1);
      expect(String(feedAfterPub.body.data[0]._id)).toBe(String(draftId));

      // Create another scheduled post whose time is already due (simulated directly in DB)
      const duePost = await Post.create({
        user: author._id,
        content: 'Bài hẹn giờ đã đến hạn #scheduleddue',
        hashtags: ['scheduleddue'],
        privacy: 'public',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 5000),
      });

      // Cron endpoint rejects missing/wrong secret (401)
      const badCron = await request(app)
        .post('/api/posts/internal/publish-scheduled')
        .set('x-cron-secret', 'wrong-secret');
      expect(badCron.statusCode).toBe(401);

      // Valid cron publishes duePost ONLY, leaving future schedId untouched
      const cronRes = await request(app)
        .post('/api/posts/internal/publish-scheduled')
        .set('x-cron-secret', process.env.CRON_SECRET);
      expect(cronRes.statusCode).toBe(200);
      expect(cronRes.body.publishedCount).toBe(1);
      expect(cronRes.body.postIds).toEqual([String(duePost._id)]);

      // Re-running cron is idempotent (0 published)
      const cronRes2 = await request(app)
        .post('/api/posts/internal/publish-scheduled')
        .set('x-cron-secret', process.env.CRON_SECRET);
      expect(cronRes2.statusCode).toBe(200);
      expect(cronRes2.body.publishedCount).toBe(0);

      // Future scheduled post is still scheduled
      const stillFuture = await Post.findById(schedId);
      expect(stillFuture.status).toBe('scheduled');
    });
  });
});
