process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-phase18';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-phase18';

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../../app');
const User = require('../../models/User');
const Post = require('../../models/Post');
const Notification = require('../../models/Notification');
const { createNotification } = require('../../services/notificationService');
const {
  isPrivateOrReservedIp,
  assertPublicHttpUrl,
  fetchLinkPreview,
  clearLinkPreviewCache,
} = require('../../services/linkPreviewService');
const { generateTotpCode } = require('../../utils/totpUtils');

const makeAuth = (userId) =>
  `Bearer ${jwt.sign({ userId: String(userId) }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' })}`;

describe('Phase 18 — Group C Integration Tests (MongoDB Memory Server)', () => {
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

  const seedUsers = async () => {
    const password = await bcrypt.hash('Pass1234!', 10);
    const alice = await User.create({
      username: 'alice_c',
      fullname: 'Nguyễn Alice',
      email: 'alice_c@bchat.test',
      password,
      isEmailVerified: true,
    });
    const bob = await User.create({
      username: 'bob_c',
      fullname: 'Trần Bob',
      email: 'bob_c@bchat.test',
      password,
      isEmailVerified: true,
    });
    const charlie = await User.create({
      username: 'charlie_c',
      fullname: 'Lê Charlie',
      email: 'charlie_c@bchat.test',
      password,
      isEmailVerified: true,
    });
    const dave = await User.create({
      username: 'dave_c',
      fullname: 'Phạm Dave',
      email: 'dave_c@bchat.test',
      password,
      isEmailVerified: true,
    });
    return { alice, bob, charlie, dave };
  };

  describe('Task C1 — Smart Notifications (Grouping, Filters, Preferences & Group Events)', () => {
    test('groups duplicate likes on the same post, filters unread/mentions, respects preferences, and emits group_added & group_mention', async () => {
      const { alice, bob, charlie, dave } = await seedUsers();

      const post = await Post.create({
        user: alice._id,
        content: 'Bài viết test thông báo gom nhóm',
        privacy: 'public',
      });

      // 3 different users like Alice's post -> should collapse into 1 grouped notification when grouped=true
      await createNotification({
        recipientId: alice._id,
        senderId: bob._id,
        type: 'like',
        postId: post._id,
      });
      await createNotification({
        recipientId: alice._id,
        senderId: charlie._id,
        type: 'like',
        postId: post._id,
      });
      await createNotification({
        recipientId: alice._id,
        senderId: dave._id,
        type: 'like',
        postId: post._id,
      });

      // Group creation emits group_added, and @mention in group emits group_mention
      const groupRes = await request(app)
        .post('/api/conversations/group')
        .set('Authorization', makeAuth(bob._id))
        .send({ name: 'Nhóm C1', participantIds: [String(alice._id), String(charlie._id)] });
      expect(groupRes.statusCode).toBe(201);
      const groupId = groupRes.body.data._id;

      await request(app)
        .post(`/api/conversations/${groupId}/messages`)
        .set('Authorization', makeAuth(charlie._id))
        .send({ content: 'Chào @alice_c xem tài liệu nhé!' });

      // Allow async fire-and-forget group notification promises to settle
      await new Promise((r) => setTimeout(r, 80));

      // 1. Grouped query collapses 3 likes into 1 item with groupCount === 3
      const groupedRes = await request(app)
        .get('/api/notifications?grouped=true&filter=all')
        .set('Authorization', makeAuth(alice._id));
      expect(groupedRes.statusCode).toBe(200);
      const likeBucket = groupedRes.body.notifications.find((n) => n.type === 'like');
      expect(likeBucket).toBeTruthy();
      expect(likeBucket.groupCount).toBe(3);
      expect(likeBucket.groupedIds).toHaveLength(3);
      expect(groupedRes.body.notifications.some((n) => n.type === 'group_added')).toBe(true);
      expect(groupedRes.body.notifications.some((n) => n.type === 'group_mention')).toBe(true);

      // 2. Mentions filter returns only mention/group_mention
      const mentionsRes = await request(app)
        .get('/api/notifications?grouped=true&filter=mentions')
        .set('Authorization', makeAuth(alice._id));
      expect(mentionsRes.statusCode).toBe(200);
      expect(
        mentionsRes.body.notifications.every((n) => ['mention', 'group_mention'].includes(n.type))
      ).toBe(true);
      expect(mentionsRes.body.notifications.length).toBeGreaterThanOrEqual(1);

      // 3. Marking grouped notification as read marks all 3 underlying like records read
      const markRes = await request(app)
        .patch(`/api/notifications/${likeBucket._id}/read`)
        .set('Authorization', makeAuth(alice._id))
        .send({ ids: likeBucket.groupedIds });
      expect(markRes.statusCode).toBe(200);
      const remainingUnreadLikes = await Notification.countDocuments({
        recipient: alice._id,
        type: 'like',
        read: false,
      });
      expect(remainingUnreadLikes).toBe(0);

      // 4. Updating notification preferences to disable likes prevents future like notifications
      const prefRes = await request(app)
        .patch('/api/users/notification-preferences')
        .set('Authorization', makeAuth(alice._id))
        .send({ likes: false });
      expect(prefRes.statusCode).toBe(200);
      expect(prefRes.body.preferences.likes).toBe(false);

      const post2 = await Post.create({ user: alice._id, content: 'Post 2', privacy: 'public' });
      const suppressed = await createNotification({
        recipientId: alice._id,
        senderId: bob._id,
        type: 'like',
        postId: post2._id,
      });
      expect(suppressed).toBeNull();
    });
  });

  describe('Task C2 — SSRF-Safe Link Preview (OpenGraph Card)', () => {
    beforeEach(() => {
      clearLinkPreviewCache();
    });

    test('blocks all internal/private IPv4, IPv6, localhost, metadata & redirect SSRF vectors', async () => {
      expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
      expect(isPrivateOrReservedIp('10.0.0.5')).toBe(true);
      expect(isPrivateOrReservedIp('172.16.0.1')).toBe(true);
      expect(isPrivateOrReservedIp('192.168.1.10')).toBe(true);
      expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
      expect(isPrivateOrReservedIp('::1')).toBe(true);
      expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
      expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
      expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);

      const { alice } = await seedUsers();

      // HTTP endpoint rejects localhost, metadata IP, file://, and private IPs with 400
      for (const badUrl of [
        'http://localhost:5000/health',
        'http://127.0.0.1:27017/',
        'http://169.254.169.254/latest/meta-data/',
        'http://192.168.1.1/admin',
        'file:///etc/passwd',
      ]) {
        const res = await request(app)
          .get('/api/utils/link-preview')
          .set('Authorization', makeAuth(alice._id))
          .query({ url: badUrl });
        expect(res.statusCode).toBe(400);
      }

      // Redirect to internal metadata IP is blocked
      await expect(
        fetchLinkPreview('https://example.com/start', {
          lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
          fetchFn: async () => ({
            status: 302,
            ok: false,
            headers: { get: () => 'http://169.254.169.254/latest/meta-data/' },
          }),
        })
      ).rejects.toMatchObject({ statusCode: 400 });

      // DNS resolving to private IP is blocked
      await expect(
        assertPublicHttpUrl('https://evil-rebind.example', {
          lookupFn: async () => [{ address: '10.0.0.1', family: 4 }],
        })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test('extracts OpenGraph metadata cleanly and persists linkPreview on Posts & Messages', async () => {
      const preview = await fetchLinkPreview('https://docs.bchat.dev/guide', {
        lookupFn: async () => [{ address: '93.184.216.34', family: 4 }],
        fetchFn: async () => ({
          status: 200,
          ok: true,
          headers: {
            get: (k) => (k.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null),
          },
          text: async () =>
            '<html><head><meta property="og:title" content="BChat &amp; Guide" /><meta property="og:description" content="Realtime Social Platform" /><meta property="og:image" content="/og-cover.png" /><meta property="og:site_name" content="BChat Docs" /></head><body>ok</body></html>',
        }),
      });

      expect(preview.title).toBe('BChat & Guide');
      expect(preview.description).toBe('Realtime Social Platform');
      expect(preview.image).toBe('https://docs.bchat.dev/og-cover.png');
      expect(preview.siteName).toBe('BChat Docs');

      const { alice, bob } = await seedUsers();

      // Persist linkPreview on Post
      const postRes = await request(app)
        .post('/api/posts')
        .set('Authorization', makeAuth(alice._id))
        .send({
          content: 'Đọc hướng dẫn mới https://docs.bchat.dev/guide',
          linkPreview: preview,
        });
      expect(postRes.statusCode).toBe(201);
      expect(postRes.body.post.linkPreview.title).toBe('BChat & Guide');

      // Persist linkPreview on Direct Message
      const msgRes = await request(app)
        .post('/api/messages/send')
        .set('Authorization', makeAuth(alice._id))
        .send({
          user2: String(bob._id),
          content: 'Link nè https://docs.bchat.dev/guide',
          linkPreview: preview,
        });
      expect(msgRes.statusCode).toBe(201);
      expect(msgRes.body.data.linkPreview.siteName).toBe('BChat Docs');
    });
  });

  describe('Task C3 — Private Account, 2FA TOTP & Self Account Deletion', () => {
    test('C3.1: Private Account gates posts behind follow request approval', async () => {
      const { alice, bob } = await seedUsers();

      await Post.create({ user: alice._id, content: 'Bài viết riêng tư', privacy: 'public' });

      // Enable private account for Alice
      const privRes = await request(app)
        .patch('/api/users/privacy')
        .set('Authorization', makeAuth(alice._id))
        .send({ isPrivateAccount: true });
      expect(privRes.statusCode).toBe(200);
      expect(privRes.body.isPrivateAccount).toBe(true);

      // Non-follower Bob cannot see Alice's posts
      const restrictedRes = await request(app)
        .get(`/api/posts/getPostById?user=${alice._id}`)
        .set('Authorization', makeAuth(bob._id));
      expect(restrictedRes.statusCode).toBe(200);
      expect(restrictedRes.body.isPrivateRestricted).toBe(true);
      expect(restrictedRes.body.data).toHaveLength(0);

      // Bob follows Alice -> creates pending follow request instead of immediate follow
      const reqRes = await request(app)
        .post(`/api/users/follow/${alice._id}`)
        .set('Authorization', makeAuth(bob._id));
      expect(reqRes.statusCode).toBe(200);
      expect(reqRes.body.status).toBe('requested');

      // Alice lists and accepts Bob's request
      const listRes = await request(app)
        .get('/api/users/follow-requests')
        .set('Authorization', makeAuth(alice._id));
      expect(listRes.statusCode).toBe(200);
      expect(listRes.body.requests).toHaveLength(1);

      const acceptRes = await request(app)
        .post(`/api/users/follow-requests/${bob._id}/accept`)
        .set('Authorization', makeAuth(alice._id));
      expect(acceptRes.statusCode).toBe(200);

      // Now Bob can see Alice's posts!
      const unlockedRes = await request(app)
        .get(`/api/posts/getPostById?user=${alice._id}`)
        .set('Authorization', makeAuth(bob._id));
      expect(unlockedRes.statusCode).toBe(200);
      expect(unlockedRes.body.isPrivateRestricted).toBe(false);
      expect(unlockedRes.body.data).toHaveLength(1);
    });

    test('C3.2: 2FA TOTP setup, verification, 2-step login with TOTP & one-time backup code, and disable', async () => {
      const { alice } = await seedUsers();

      // 1. Setup 2FA -> returns Base32 secret & otpauth URI
      const setupRes = await request(app)
        .post('/api/users/2fa/setup')
        .set('Authorization', makeAuth(alice._id));
      expect(setupRes.statusCode).toBe(200);
      expect(setupRes.body.secret).toBeTruthy();
      expect(setupRes.body.otpauthUrl).toContain('otpauth://totp/');

      // 2. Verify with live TOTP code -> enables 2FA and issues 8 backup codes
      const liveCode = generateTotpCode(setupRes.body.secret);
      const enableRes = await request(app)
        .post('/api/users/2fa/verify-enable')
        .set('Authorization', makeAuth(alice._id))
        .send({ code: liveCode });
      expect(enableRes.statusCode).toBe(200);
      expect(enableRes.body.twoFactorEnabled).toBe(true);
      expect(enableRes.body.backupCodes).toHaveLength(8);

      // 3. Standard login now requires 2FA step (no accessToken leaked yet)
      const loginStep1 = await request(app)
        .post('/api/users/login')
        .send({ identifier: 'alice_c', password: 'Pass1234!' });
      expect(loginStep1.statusCode).toBe(200);
      expect(loginStep1.body.requireTwoFactor).toBe(true);
      expect(loginStep1.body.twoFactorToken).toBeTruthy();
      expect(loginStep1.body.accessToken).toBeUndefined();

      // 4. Wrong 2FA code rejected (401)
      const badCodeRes = await request(app)
        .post('/api/users/login/2fa')
        .send({ twoFactorToken: loginStep1.body.twoFactorToken, code: '000000' });
      expect(badCodeRes.statusCode).toBe(401);

      // 5. Valid backup code succeeds ONCE and is consumed
      const firstBackup = enableRes.body.backupCodes[0];
      const loginStep2 = await request(app)
        .post('/api/users/login/2fa')
        .send({ twoFactorToken: loginStep1.body.twoFactorToken, code: firstBackup });
      expect(loginStep2.statusCode).toBe(200);
      expect(loginStep2.body.accessToken).toBeTruthy();

      // Reusing same backup code fails
      const reuseBackup = await request(app)
        .post('/api/users/login/2fa')
        .send({ twoFactorToken: loginStep1.body.twoFactorToken, code: firstBackup });
      expect(reuseBackup.statusCode).toBe(401);

      // 6. Disable 2FA with password
      const disableRes = await request(app)
        .post('/api/users/2fa/disable')
        .set('Authorization', `Bearer ${loginStep2.body.accessToken}`)
        .send({ password: 'Pass1234!' });
      expect(disableRes.statusCode).toBe(200);
      expect(disableRes.body.twoFactorEnabled).toBe(false);
    });

    test('C3.3: Self Account Deletion verifies confirmation & password and wipes user + posts', async () => {
      const { alice } = await seedUsers();
      await Post.create({ user: alice._id, content: 'Post to delete', privacy: 'public' });

      // Missing confirmation text rejected (400)
      const badConfirm = await request(app)
        .delete('/api/users/me')
        .set('Authorization', makeAuth(alice._id))
        .send({ password: 'Pass1234!', confirmText: 'WRONG' });
      expect(badConfirm.statusCode).toBe(400);

      // Wrong password rejected (401)
      const badPwd = await request(app)
        .delete('/api/users/me')
        .set('Authorization', makeAuth(alice._id))
        .send({ password: 'WrongPassword!', confirmText: 'XOA TAI KHOAN' });
      expect(badPwd.statusCode).toBe(401);

      // Valid request deletes user and their posts
      const delRes = await request(app)
        .delete('/api/users/me')
        .set('Authorization', makeAuth(alice._id))
        .send({ password: 'Pass1234!', confirmText: 'XOA TAI KHOAN' });
      expect(delRes.statusCode).toBe(200);
      expect(delRes.body.deleted).toBe(true);
      expect(await User.findById(alice._id)).toBeNull();
      expect(await Post.countDocuments({ user: alice._id })).toBe(0);
    });
  });
});
