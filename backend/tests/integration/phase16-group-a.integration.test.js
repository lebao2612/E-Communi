process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-phase16';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-phase16';

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../../app');
const User = require('../../models/User');
const Post = require('../../models/Post');
const Story = require('../../models/Story');
const storyService = require('../../services/storyService');
const { clearRevokedSessionsCache } = require('../../services/auth/sessionRevocationCache');

describe('Phase 16 — Group A Integration Tests (MongoDB Memory Server)', () => {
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
    clearRevokedSessionsCache();
    await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
  });

  describe('Task A1 — Multi-Device Sessions & Device Management', () => {
    const createVerifiedUser = async () => {
      const passwordHash = await bcrypt.hash('Secret123!', 10);
      return User.create({
        username: 'multi_dev_user',
        fullname: 'Nguyễn Văn Đa Thiết Bị',
        email: 'multi@bchat.test',
        password: passwordHash,
        isEmailVerified: true,
      });
    };

    test('supports concurrent logins on PC and Phone without kicking each other out, and rotates independently', async () => {
      await createVerifiedUser();

      // 1. Login on PC (Chrome / Windows)
      const pcLogin = await request(app)
        .post('/api/users/login')
        .set(
          'User-Agent',
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0 Safari/537.36'
        )
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });
      expect(pcLogin.statusCode).toBe(200);
      expect(pcLogin.body.accessToken).toBeTruthy();
      expect(pcLogin.body.refreshToken).toBeTruthy();

      // 2. Login on iPhone (Safari / iPhone)
      const phoneLogin = await request(app)
        .post('/api/users/login')
        .set(
          'User-Agent',
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'
        )
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });
      expect(phoneLogin.statusCode).toBe(200);

      // 3. List active sessions from PC: should see 2 sessions, PC marked isCurrent=true, NO tokenHash leaked
      const sessionsRes = await request(app)
        .get('/api/users/sessions')
        .set('Authorization', `Bearer ${pcLogin.body.accessToken}`);
      expect(sessionsRes.statusCode).toBe(200);
      expect(sessionsRes.body.sessions).toHaveLength(2);
      const pcSession = sessionsRes.body.sessions.find((s) => s.isCurrent);
      const phoneSession = sessionsRes.body.sessions.find((s) => !s.isCurrent);
      expect(pcSession.deviceName).toBe('Chrome trên Windows');
      expect(phoneSession.deviceName).toBe('Safari trên iPhone');
      expect(pcSession.tokenHash).toBeUndefined();

      // 4. Refresh token on PC succeeds and does NOT kick out Phone
      const pcRefresh = await request(app)
        .post('/api/users/refresh-token')
        .send({ refreshToken: pcLogin.body.refreshToken });
      expect(pcRefresh.statusCode).toBe(200);
      expect(pcRefresh.body.accessToken).toBeTruthy();
      expect(pcRefresh.body.refreshToken).not.toBe(pcLogin.body.refreshToken);

      // 5. Phone refresh still succeeds independently!
      const phoneRefresh = await request(app)
        .post('/api/users/refresh-token')
        .send({ refreshToken: phoneLogin.body.refreshToken });
      expect(phoneRefresh.statusCode).toBe(200);

      // 6. Reuse detection: replaying OLD PC refresh token revokes ONLY PC, Phone remains alive!
      const replayRes = await request(app)
        .post('/api/users/refresh-token')
        .send({ refreshToken: pcLogin.body.refreshToken });
      expect(replayRes.statusCode).toBe(403);

      // Phone can still call /api/users/me cleanly
      const phoneMe = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${phoneRefresh.body.accessToken}`);
      expect(phoneMe.statusCode).toBe(200);
      expect(phoneMe.body.sessions).toBeUndefined();
    });

    test('remote revoke from PC immediately invalidates Phone access token (401 SESSION_REVOKED) and blocks refresh', async () => {
      await createVerifiedUser();

      const pcLogin = await request(app)
        .post('/api/users/login')
        .set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0) Chrome/126.0')
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });
      const phoneLogin = await request(app)
        .post('/api/users/login')
        .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14) Chrome/126.0')
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });

      const sessionsRes = await request(app)
        .get('/api/users/sessions')
        .set('Authorization', `Bearer ${pcLogin.body.accessToken}`);
      const phoneSession = sessionsRes.body.sessions.find((s) => !s.isCurrent);

      // Revoke Phone session from PC
      const revokeRes = await request(app)
        .delete(`/api/users/sessions/${phoneSession.sessionId}`)
        .set('Authorization', `Bearer ${pcLogin.body.accessToken}`);
      expect(revokeRes.statusCode).toBe(200);
      expect(revokeRes.body.revokedSessionId).toBe(phoneSession.sessionId);

      // Phone access token is immediately rejected with 401 SESSION_REVOKED
      const phoneMe = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${phoneLogin.body.accessToken}`);
      expect(phoneMe.statusCode).toBe(401);
      expect(phoneMe.body.code).toBe('SESSION_REVOKED');

      // Phone refresh token is also rejected
      const phoneRefresh = await request(app)
        .post('/api/users/refresh-token')
        .send({ refreshToken: phoneLogin.body.refreshToken });
      expect(phoneRefresh.statusCode).toBe(403);

      // PC still works normally
      const pcMe = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${pcLogin.body.accessToken}`);
      expect(pcMe.statusCode).toBe(200);
    });

    test('DELETE /api/users/sessions revokes all other devices and keeps current device active', async () => {
      await createVerifiedUser();

      const dev1 = await request(app)
        .post('/api/users/login')
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });
      const dev2 = await request(app)
        .post('/api/users/login')
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });
      const dev3 = await request(app)
        .post('/api/users/login')
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });

      const revokeAllOthers = await request(app)
        .delete('/api/users/sessions')
        .set('Authorization', `Bearer ${dev1.body.accessToken}`);
      expect(revokeAllOthers.statusCode).toBe(200);
      expect(revokeAllOthers.body.revokedCount).toBe(2);

      const dev2Check = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${dev2.body.accessToken}`);
      expect(dev2Check.statusCode).toBe(401);

      const dev3Check = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${dev3.body.accessToken}`);
      expect(dev3Check.statusCode).toBe(401);

      const dev1Check = await request(app)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${dev1.body.accessToken}`);
      expect(dev1Check.statusCode).toBe(200);
    });

    test('single-device logout only removes that device session and keeps other device logged in', async () => {
      await createVerifiedUser();

      const pc = await request(app)
        .post('/api/users/login')
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });
      const phone = await request(app)
        .post('/api/users/login')
        .send({ identifier: 'multi_dev_user', password: 'Secret123!' });

      const logoutPhone = await request(app)
        .post('/api/users/logout')
        .send({ refreshToken: phone.body.refreshToken });
      expect(logoutPhone.statusCode).toBe(200);

      // Phone refresh fails, PC refresh still works
      const phoneRefresh = await request(app)
        .post('/api/users/refresh-token')
        .send({ refreshToken: phone.body.refreshToken });
      expect(phoneRefresh.statusCode).toBe(403);

      const pcRefresh = await request(app)
        .post('/api/users/refresh-token')
        .send({ refreshToken: pc.body.refreshToken });
      expect(pcRefresh.statusCode).toBe(200);
    });
  });

  describe('Task A2 — Accent-Insensitive Vietnamese Search & Relevance Ranking', () => {
    test('finds Vietnamese accented users, posts, and hashtags when searching without diacritics and ranks exact/prefix higher', async () => {
      const passwordHash = await bcrypt.hash('Pass123!', 10);
      const u1 = await User.create({
        username: 'mattob2612',
        fullname: 'Lê Bảo',
        email: 'lebao@bchat.test',
        password: passwordHash,
        isEmailVerified: true,
      });
      const u2 = await User.create({
        username: 'tran_minh',
        fullname: 'Trần Lê Bảo Khang',
        email: 'khang@bchat.test',
        password: passwordHash,
        isEmailVerified: true,
      });
      const u3 = await User.create({
        username: 'daklak_dev',
        fullname: 'Người Đắk Lắk',
        email: 'daklak@bchat.test',
        password: passwordHash,
        isEmailVerified: true,
      });
      // Simulate legacy document inserted directly without fullnameNormalized
      await User.collection.insertOne({
        username: 'legacy_vn',
        fullname: 'Lê Bảo Cũ',
        email: 'legacy@bchat.test',
        password: passwordHash,
        isEmailVerified: true,
        isSuspended: false,
      });

      await Post.create({
        user: u1._id,
        content: 'Chia sẻ bảng điểm tổng kết kỳ này #tiếngviệt #bchat',
        hashtags: ['tiếngviệt', 'bchat'],
        privacy: 'public',
      });
      await Post.create({
        user: u2._id,
        content: 'Hôm nay đi chơi ở Đắk Lắk quá đẹp',
        privacy: 'public',
      });

      // 1. Search "le bao" -> matches "Lê Bảo", "Trần Lê Bảo Khang", AND legacy "Lê Bảo Cũ"; exact "Lê Bảo" ranks #1!
      const userSearch = await request(app)
        .get('/api/search')
        .query({ q: 'le bao', type: 'users' });
      expect(userSearch.statusCode).toBe(200);
      const names = userSearch.body.data.users.map((u) => u.fullname);
      expect(names).toContain('Lê Bảo');
      expect(names).toContain('Trần Lê Bảo Khang');
      expect(names).toContain('Lê Bảo Cũ');
      expect(names[0]).toBe('Lê Bảo');

      // 2. Search "dak lak" (tests đ/Đ normalization!) -> finds both user and post
      const dakLakSearch = await request(app)
        .get('/api/search')
        .query({ q: 'dak lak', type: 'all' });
      expect(dakLakSearch.statusCode).toBe(200);
      expect(dakLakSearch.body.data.users.some((u) => u._id === String(u3._id))).toBe(true);
      expect(dakLakSearch.body.data.posts.some((p) => p.content.includes('Đắk Lắk'))).toBe(true);

      // 3. Search "bang diem" -> finds post "bảng điểm"
      const postSearch = await request(app)
        .get('/api/search')
        .query({ q: 'bang diem', type: 'posts' });
      expect(postSearch.statusCode).toBe(200);
      expect(postSearch.body.data.posts).toHaveLength(1);
      expect(postSearch.body.data.posts[0].content).toContain('bảng điểm');

      // 4. Search hashtag without accents "tiengviet" -> finds "tiếngviệt"
      const tagSearch = await request(app)
        .get('/api/search')
        .query({ q: 'tiengviet', type: 'hashtags' });
      expect(tagSearch.statusCode).toBe(200);
      expect(tagSearch.body.data.hashtags.some((h) => h.tag === 'tiếngviệt')).toBe(true);
    });
  });

  describe('Task A3 — Automatic Cloudinary Cleanup for Expired 24h Stories', () => {
    const savedCronSecret = process.env.CRON_SECRET;

    afterEach(() => {
      if (savedCronSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = savedCronSecret;
      }
    });

    test('protects /api/stories/internal/cleanup-expired with CRON_SECRET (503 unconfigured, 401 invalid, 200 valid + idempotent)', async () => {
      delete process.env.CRON_SECRET;
      const unconfiguredRes = await request(app).post('/api/stories/internal/cleanup-expired');
      expect(unconfiguredRes.statusCode).toBe(503);

      process.env.CRON_SECRET = 'super-secret-cron-token-2026';

      const missingHeaderRes = await request(app).post('/api/stories/internal/cleanup-expired');
      expect(missingHeaderRes.statusCode).toBe(401);

      const wrongHeaderRes = await request(app)
        .post('/api/stories/internal/cleanup-expired')
        .set('x-cron-secret', 'wrong-secret');
      expect(wrongHeaderRes.statusCode).toBe(401);

      const passwordHash = await bcrypt.hash('Pass123!', 10);
      const author = await User.create({
        username: 'story_cleanup_owner',
        fullname: 'Story Owner',
        email: 'storyowner@bchat.test',
        password: passwordHash,
        isEmailVerified: true,
      });

      const expiredUrl =
        'https://res.cloudinary.com/demo/image/upload/v1700000001/stories/old.webp';
      const activeUrl =
        'https://res.cloudinary.com/demo/image/upload/v1700000002/stories/live.webp';

      await Story.create({
        user: author._id,
        mediaType: 'image',
        mediaUrl: expiredUrl,
        caption: 'Expired story',
        expiresAt: new Date(Date.now() - 60 * 60 * 1000), // expired 1h ago
      });
      await Story.create({
        user: author._id,
        mediaType: 'image',
        mediaUrl: activeUrl,
        caption: 'Active story',
        expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000), // 12h left
      });

      // Verify exact Cloudinary URLs passed to destroyFn via service call
      const destroyedUrls = [];
      const serviceRes = await storyService.cleanupExpiredStoriesMedia({
        purgeExpiredDocs: false,
        destroyFn: async (urls) => {
          destroyedUrls.push(...urls);
          return { attempted: urls.length, destroyed: urls.length };
        },
      });
      expect(serviceRes.data.scanned).toBe(1);
      expect(serviceRes.data.cloudinaryDestroyed).toBe(1);
      expect(destroyedUrls).toEqual([expiredUrl]);

      // Reset mediaCleanedAt to test HTTP endpoint full purge + idempotency
      await Story.updateMany({ mediaUrl: expiredUrl }, { $set: { mediaCleanedAt: null } });

      const firstRun = await request(app)
        .post('/api/stories/internal/cleanup-expired')
        .set('x-cron-secret', 'super-secret-cron-token-2026');
      expect(firstRun.statusCode).toBe(200);
      expect(firstRun.body.data.scanned).toBe(1);
      expect(firstRun.body.data.purgedDocuments).toBe(1);

      // Active story MUST remain untouched in DB
      const remaining = await Story.find({}).lean();
      expect(remaining).toHaveLength(1);
      expect(remaining[0].mediaUrl).toBe(activeUrl);

      // Second run is 100% idempotent
      const secondRun = await request(app)
        .post('/api/stories/internal/cleanup-expired')
        .set('x-cron-secret', 'super-secret-cron-token-2026');
      expect(secondRun.statusCode).toBe(200);
      expect(secondRun.body.data.scanned).toBe(0);
    });
  });
});
