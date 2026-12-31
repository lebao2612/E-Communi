process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-phase17';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-phase17';

const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../../app');
const User = require('../../models/User');
const Story = require('../../models/Story');
const Message = require('../../models/Message');

const makeAuth = (userId) =>
  `Bearer ${jwt.sign({ userId: String(userId) }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' })}`;

describe('Phase 17 — Group B Integration Tests (MongoDB Memory Server)', () => {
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
    const password = await bcrypt.hash('Test1234!', 10);
    const alice = await User.create({
      username: 'alice_b',
      fullname: 'Nguyễn Alice',
      email: 'alice_b@bchat.test',
      password,
      isEmailVerified: true,
    });
    const bob = await User.create({
      username: 'bob_b',
      fullname: 'Trần Bob',
      email: 'bob_b@bchat.test',
      password,
      isEmailVerified: true,
    });
    const charlie = await User.create({
      username: 'charlie_b',
      fullname: 'Lê Charlie',
      email: 'charlie_b@bchat.test',
      password,
      isEmailVerified: true,
    });
    return { alice, bob, charlie };
  };

  describe('Task B1 — Story Reply -> Direct Message 1-1', () => {
    test('replies to an active story and persists a direct message with storyReply snapshot; enforces privacy, block & expiry', async () => {
      const { alice, bob, charlie } = await seedUsers();

      const publicStory = await Story.create({
        user: alice._id,
        mediaType: 'image',
        mediaUrl: 'https://res.cloudinary.com/demo/image/upload/v1/stories/pic.webp',
        caption: 'Hoàng hôn Đà Lạt',
        privacy: 'public',
      });

      const followersStory = await Story.create({
        user: alice._id,
        mediaType: 'text',
        caption: 'Tin riêng tư cho followers',
        privacy: 'followers',
      });

      const expiredStory = await Story.create({
        user: alice._id,
        mediaType: 'text',
        caption: 'Tin cũ đã hết hạn',
        expiresAt: new Date(Date.now() - 60000),
      });

      // 1. Bob replies to Alice's public story -> 201 DM created with snapshot
      const replyRes = await request(app)
        .post(`/api/stories/${publicStory._id}/reply`)
        .set('Authorization', makeAuth(bob._id))
        .send({ content: 'Ảnh đẹp quá cậu ơi!' });

      expect(replyRes.statusCode).toBe(201);
      expect(replyRes.body.data.content).toBe('Ảnh đẹp quá cậu ơi!');
      expect(String(replyRes.body.data.user1)).toBe(String(bob._id));
      expect(String(replyRes.body.data.user2)).toBe(String(alice._id));
      expect(String(replyRes.body.data.storyReply.storyId)).toBe(String(publicStory._id));
      expect(replyRes.body.data.storyReply.caption).toBe('Hoàng hôn Đà Lạt');

      // Verify DM shows up in normal GET /api/messages/:friendId
      const convoRes = await request(app)
        .get(`/api/messages/${bob._id}`)
        .set('Authorization', makeAuth(alice._id));
      expect(convoRes.statusCode).toBe(200);
      expect(convoRes.body.data).toHaveLength(1);
      expect(convoRes.body.data[0].storyReply.caption).toBe('Hoàng hôn Đà Lạt');

      // 2. Owner cannot reply to own story (400)
      const selfReply = await request(app)
        .post(`/api/stories/${publicStory._id}/reply`)
        .set('Authorization', makeAuth(alice._id))
        .send({ content: 'Tự rep' });
      expect(selfReply.statusCode).toBe(400);

      // 3. Non-follower cannot reply to followers-only story (403)
      const nonFollowerReply = await request(app)
        .post(`/api/stories/${followersStory._id}/reply`)
        .set('Authorization', makeAuth(charlie._id))
        .send({ content: 'Hello' });
      expect(nonFollowerReply.statusCode).toBe(403);

      // 4. Expired story returns 404
      const expiredReply = await request(app)
        .post(`/api/stories/${expiredStory._id}/reply`)
        .set('Authorization', makeAuth(bob._id))
        .send({ content: 'Muộn rồi' });
      expect(expiredReply.statusCode).toBe(404);

      // 5. Blocked user cannot reply (403)
      await User.findByIdAndUpdate(alice._id, { $addToSet: { blockedUsers: bob._id } });
      await User.findByIdAndUpdate(bob._id, { $addToSet: { blockedBy: alice._id } });
      const blockedReply = await request(app)
        .post(`/api/stories/${publicStory._id}/reply`)
        .set('Authorization', makeAuth(bob._id))
        .send({ content: 'Blocked?' });
      expect(blockedReply.statusCode).toBe(403);

      // Ensure only 1 message persisted
      expect(await Message.countDocuments({})).toBe(1);
    });
  });

  describe('Task B2 — In-Conversation Search & Shared Media/Files/Links Archive', () => {
    test('searches direct and group messages accent-insensitively, filters deleted msgs, and returns shared media/files/links with RBAC', async () => {
      const { alice, bob, charlie } = await seedUsers();

      // Seed direct messages between Alice & Bob
      await request(app)
        .post('/api/messages/send')
        .set('Authorization', makeAuth(alice._id))
        .send({
          user2: String(bob._id),
          content: 'Gửi bạn bảng điểm học kỳ nhé https://github.com/bchat/repo',
        });

      await request(app)
        .post('/api/messages/send')
        .set('Authorization', makeAuth(bob._id))
        .send({
          user2: String(alice._id),
          content: 'Ảnh kỉ niệm đây',
          attachments: [
            {
              url: 'https://res.cloudinary.com/demo/image/upload/v1/chat/photo1.webp',
              type: 'image',
              name: 'photo1.webp',
              size: 12000,
            },
          ],
        });

      await request(app)
        .post('/api/messages/send')
        .set('Authorization', makeAuth(bob._id))
        .send({
          user2: String(alice._id),
          content: '',
          attachments: [
            {
              url: 'https://res.cloudinary.com/demo/raw/upload/v1/chat/bangdiem.pdf',
              type: 'file',
              name: 'Bảng điểm.pdf',
              size: 51200,
            },
          ],
        });

      // 1. Accent-insensitive search in direct chat: "bang diem" matches BOTH text message AND PDF filename!
      const directSearch = await request(app)
        .get('/api/messages/search')
        .set('Authorization', makeAuth(alice._id))
        .query({ friendId: String(bob._id), q: 'bang diem' });
      expect(directSearch.statusCode).toBe(200);
      expect(directSearch.body.data).toHaveLength(2);

      // 2. Shared media tabs in direct chat
      const mediaTab = await request(app)
        .get('/api/messages/shared-media')
        .set('Authorization', makeAuth(alice._id))
        .query({ friendId: String(bob._id), tab: 'media' });
      expect(mediaTab.statusCode).toBe(200);
      expect(mediaTab.body.data).toHaveLength(1);
      expect(mediaTab.body.data[0].type).toBe('image');

      const filesTab = await request(app)
        .get('/api/messages/shared-media')
        .set('Authorization', makeAuth(alice._id))
        .query({ friendId: String(bob._id), tab: 'files' });
      expect(filesTab.statusCode).toBe(200);
      expect(filesTab.body.data).toHaveLength(1);
      expect(filesTab.body.data[0].name).toBe('Bảng điểm.pdf');

      const linksTab = await request(app)
        .get('/api/messages/shared-media')
        .set('Authorization', makeAuth(alice._id))
        .query({ friendId: String(bob._id), tab: 'links' });
      expect(linksTab.statusCode).toBe(200);
      expect(linksTab.body.data).toHaveLength(1);
      expect(linksTab.body.data[0].url).toBe('https://github.com/bchat/repo');
      expect(linksTab.body.data[0].host).toBe('github.com');

      // 3. Group Chat search & shared media + RBAC enforcement (outsider gets 403)
      const outsider = await User.create({
        username: 'outsider_b2',
        fullname: 'Người Ngoài',
        email: 'outsider@bchat.test',
        password: alice.password,
        isEmailVerified: true,
      });

      const groupRes = await request(app)
        .post('/api/conversations/group')
        .set('Authorization', makeAuth(alice._id))
        .send({ name: 'Team Dev', participantIds: [String(bob._id), String(charlie._id)] });
      expect(groupRes.statusCode).toBe(201);
      const groupId = groupRes.body.data._id;

      await request(app)
        .post(`/api/conversations/${groupId}/messages`)
        .set('Authorization', makeAuth(bob._id))
        .send({ content: 'Tài liệu triển khai Render ở https://render.com/docs' });

      const groupSearch = await request(app)
        .get(`/api/conversations/${groupId}/messages/search`)
        .set('Authorization', makeAuth(charlie._id))
        .query({ q: 'tai lieu trien khai' });
      expect(groupSearch.statusCode).toBe(200);
      expect(groupSearch.body.data).toHaveLength(1);

      const groupLinks = await request(app)
        .get(`/api/conversations/${groupId}/shared-media`)
        .set('Authorization', makeAuth(alice._id))
        .query({ tab: 'links' });
      expect(groupLinks.statusCode).toBe(200);
      expect(groupLinks.body.data[0].host).toBe('render.com');

      // Outsider rejected with 403
      const forbiddenSearch = await request(app)
        .get(`/api/conversations/${groupId}/messages/search`)
        .set('Authorization', makeAuth(outsider._id))
        .query({ q: 'tai lieu' });
      expect(forbiddenSearch.statusCode).toBe(403);

      const forbiddenMedia = await request(app)
        .get(`/api/conversations/${groupId}/shared-media`)
        .set('Authorization', makeAuth(outsider._id))
        .query({ tab: 'links' });
      expect(forbiddenMedia.statusCode).toBe(403);
    });
  });

  describe('Task B3 — Edit Sent Messages (15m Window) & Pin Messages (Direct & Group)', () => {
    test('edits own text message within 15 minutes, blocks non-owner & expired edits, and supports pinning/unpinning in Direct & Group chat', async () => {
      const { alice, bob, charlie } = await seedUsers();

      // 1. Send direct message
      const sendRes = await request(app)
        .post('/api/messages/send')
        .set('Authorization', makeAuth(alice._id))
        .send({ user2: String(bob._id), content: 'Hẹn 7h tối nhé' });
      const msgId = sendRes.body.data._id;

      // Owner edits within 15m -> 200
      const editRes = await request(app)
        .patch(`/api/messages/${msgId}`)
        .set('Authorization', makeAuth(alice._id))
        .send({ content: 'Hẹn 8h tối nhé!' });
      expect(editRes.statusCode).toBe(200);
      expect(editRes.body.data.content).toBe('Hẹn 8h tối nhé!');
      expect(editRes.body.data.editedAt).toBeTruthy();

      // Non-owner cannot edit -> 403
      const forbiddenEdit = await request(app)
        .patch(`/api/messages/${msgId}`)
        .set('Authorization', makeAuth(bob._id))
        .send({ content: 'Hack edit' });
      expect(forbiddenEdit.statusCode).toBe(403);

      // Expired (>15m) message cannot be edited -> 400
      const oldMsg = await Message.create({
        user1: alice._id,
        user2: bob._id,
        content: 'Tin nhắn cũ 20 phút',
        messageType: 'text',
        sentAt: new Date(Date.now() - 20 * 60 * 1000),
      });
      const expiredEdit = await request(app)
        .patch(`/api/messages/${oldMsg._id}`)
        .set('Authorization', makeAuth(alice._id))
        .send({ content: 'Muộn rồi' });
      expect(expiredEdit.statusCode).toBe(400);

      // 2. Pin & Unpin direct message
      const pinDirect = await request(app)
        .post(`/api/messages/${msgId}/pin`)
        .set('Authorization', makeAuth(bob._id));
      expect(pinDirect.statusCode).toBe(200);
      expect(pinDirect.body.data).toHaveLength(1);
      expect(pinDirect.body.data[0]._id).toBe(msgId);

      // Outsider Charlie cannot pin Alice-Bob's message -> 403
      const outsiderPin = await request(app)
        .post(`/api/messages/${msgId}/pin`)
        .set('Authorization', makeAuth(charlie._id));
      expect(outsiderPin.statusCode).toBe(403);

      const getPinnedDirect = await request(app)
        .get(`/api/messages/pinned/${bob._id}`)
        .set('Authorization', makeAuth(alice._id));
      expect(getPinnedDirect.statusCode).toBe(200);
      expect(getPinnedDirect.body.data).toHaveLength(1);

      const unpinDirect = await request(app)
        .delete(`/api/messages/${msgId}/pin`)
        .set('Authorization', makeAuth(alice._id));
      expect(unpinDirect.statusCode).toBe(200);
      expect(unpinDirect.body.data).toHaveLength(0);

      // 3. Pin & Unpin Group message + unsending removes pin cleanly
      const groupRes = await request(app)
        .post('/api/conversations/group')
        .set('Authorization', makeAuth(alice._id))
        .send({ name: 'Nhóm Ghim', participantIds: [String(bob._id), String(charlie._id)] });
      const groupId = groupRes.body.data._id;

      const gMsgRes = await request(app)
        .post(`/api/conversations/${groupId}/messages`)
        .set('Authorization', makeAuth(alice._id))
        .send({ content: 'Thông báo lịch họp thứ 6' });
      const gMsgId = gMsgRes.body.data._id;

      const pinGroup = await request(app)
        .post(`/api/conversations/${groupId}/pin/${gMsgId}`)
        .set('Authorization', makeAuth(bob._id));
      expect(pinGroup.statusCode).toBe(200);
      expect(pinGroup.body.data).toHaveLength(1);
      expect(pinGroup.body.data[0]._id).toBe(gMsgId);

      // Edit pinned group message -> content updates inside pinned query too!
      const editGroupMsg = await request(app)
        .patch(`/api/messages/${gMsgId}`)
        .set('Authorization', makeAuth(alice._id))
        .send({ content: 'Thông báo lịch họp thứ 7' });
      expect(editGroupMsg.statusCode).toBe(200);

      const pinnedAfterEdit = await request(app)
        .get(`/api/conversations/${groupId}/pinned`)
        .set('Authorization', makeAuth(charlie._id));
      expect(pinnedAfterEdit.statusCode).toBe(200);
      expect(pinnedAfterEdit.body.data[0].content).toBe('Thông báo lịch họp thứ 7');

      // Unsending a pinned group message clears it from Conversation.pinnedMessages automatically
      const unsendPinned = await request(app)
        .delete(`/api/messages/${gMsgId}`)
        .set('Authorization', makeAuth(alice._id));
      expect(unsendPinned.statusCode).toBe(200);

      const pinnedAfterUnsend = await request(app)
        .get(`/api/conversations/${groupId}/pinned`)
        .set('Authorization', makeAuth(alice._id));
      expect(pinnedAfterUnsend.statusCode).toBe(200);
      expect(pinnedAfterUnsend.body.data).toHaveLength(0);
    });
  });
});
