process.env.ACCESS_TOKEN_SECRET = 'integration-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'integration-refresh-secret-123456';

const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../../app');
const User = require('../../models/User');
const Post = require('../../models/Post');
const Comment = require('../../models/Comment');
const Message = require('../../models/Message');
const Notification = require('../../models/Notification');
const Report = require('../../models/Report');

const makeAuthHeader = (userId) => {
  const token = jwt.sign({ userId: String(userId) }, process.env.ACCESS_TOKEN_SECRET, {
    expiresIn: '15m',
  });
  return `Bearer ${token}`;
};

describe('Backend Multi-Domain Integration Suite (Real MongoDB)', () => {
  let mongoServer;
  let dbReady = false;

  beforeAll(async () => {
    try {
      mongoServer = await MongoMemoryServer.create({
        instance: { launchTimeout: 30000 },
      });
      await mongoose.connect(mongoServer.getUri());
      await Message.syncIndexes();
      dbReady = true;
    } catch (err) {
      console.warn('⚠️ Skipping multi-domain MongoMemoryServer suite:', err.message);
      dbReady = false;
    }
  }, 60000);

  afterEach(async () => {
    if (!dbReady) return;
    await Promise.all([
      User.deleteMany({}),
      Post.deleteMany({}),
      Comment.deleteMany({}),
      Message.deleteMany({}),
      Notification.deleteMany({}),
      Report.deleteMany({}),
    ]);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  const createFixtureUsers = async () => {
    const password = await bcrypt.hash('Test@123456', 10);
    return User.create([
      {
        username: 'alice_domain',
        fullname: 'Alice Nguyen',
        email: 'alice_domain@test.local',
        password,
        isEmailVerified: true,
      },
      {
        username: 'bob_domain',
        fullname: 'Bob Tran',
        email: 'bob_domain@test.local',
        password,
        isEmailVerified: true,
      },
    ]);
  };

  test('Message model builds compound conversation & unread indexes and supports full chat lifecycle', async () => {
    if (!dbReady) return;

    const indexes = await Message.collection.indexes();
    const indexKeys = indexes.map((idx) => JSON.stringify(idx.key));
    expect(indexKeys).toContain(JSON.stringify({ user1: 1, user2: 1, _id: -1 }));
    expect(indexKeys).toContain(JSON.stringify({ user2: 1, isRead: 1, user1: 1 }));

    const [alice, bob] = await createFixtureUsers();
    const aliceHeader = makeAuthHeader(alice._id);
    const bobHeader = makeAuthHeader(bob._id);

    const send1 = await request(app)
      .post('/api/messages/send')
      .set('Authorization', aliceHeader)
      .send({ user2: String(bob._id), content: 'Hello Bob!' });
    expect(send1.statusCode).toBe(201);
    const msgId = send1.body.data._id;

    // Unread summary for Bob should count 1 unread from Alice
    const unread = await request(app)
      .get('/api/messages/unread/summary')
      .set('Authorization', bobHeader);
    expect(unread.statusCode).toBe(200);
    expect(unread.body.data[String(alice._id)]).toBe(1);

    // Bob reacts to message
    const reactRes = await request(app)
      .put(`/api/messages/${msgId}/react`)
      .set('Authorization', bobHeader)
      .send({ emoji: '❤️' });
    expect(reactRes.statusCode).toBe(200);
    expect(reactRes.body.data.reactions).toHaveLength(1);

    // Bob marks conversation read
    const readRes = await request(app)
      .patch(`/api/messages/read/${alice._id}`)
      .set('Authorization', bobHeader);
    expect(readRes.statusCode).toBe(200);
    expect(readRes.body.data.modifiedCount).toBe(1);

    // Fetch messages with cursor pagination
    const history = await request(app)
      .get(`/api/messages/${bob._id}?limit=10`)
      .set('Authorization', aliceHeader);
    expect(history.statusCode).toBe(200);
    expect(history.body.data).toHaveLength(1);
    expect(history.body.data[0].isRead).toBe(true);

    // Alice unsends her own message
    const unsend = await request(app)
      .delete(`/api/messages/${msgId}`)
      .set('Authorization', aliceHeader);
    expect(unsend.statusCode).toBe(200);
    expect(unsend.body.data.isDeleted).toBe(true);
  });

  test('Comments support nested replies, likes, replyPolicy enforcement, and cascading delete', async () => {
    if (!dbReady) return;

    const [alice, bob] = await createFixtureUsers();
    const aliceHeader = makeAuthHeader(alice._id);
    const bobHeader = makeAuthHeader(bob._id);

    const post = await Post.create({
      user: alice._id,
      content: 'Discussion post #bchat',
      hashtags: ['bchat'],
      replyPolicy: 'everyone',
    });

    // Root comment by Bob
    const rootRes = await request(app)
      .post(`/api/comments/post/${post._id}`)
      .set('Authorization', bobHeader)
      .send({ content: 'Great post!' });
    expect(rootRes.statusCode).toBe(201);
    const rootId = rootRes.body.data._id;

    // Nested reply by Alice
    const replyRes = await request(app)
      .post(`/api/comments/post/${post._id}`)
      .set('Authorization', aliceHeader)
      .send({ content: 'Thanks Bob!', parentId: rootId });
    expect(replyRes.statusCode).toBe(201);

    // Like root comment
    const likeRes = await request(app)
      .put(`/api/comments/${rootId}/like`)
      .set('Authorization', aliceHeader);
    expect(likeRes.statusCode).toBe(200);
    expect(likeRes.body.likes.map(String)).toContain(String(alice._id));

    // Fetch tree
    const treeRes = await request(app)
      .get(`/api/comments/post/${post._id}`)
      .set('Authorization', aliceHeader);
    expect(treeRes.statusCode).toBe(200);
    expect(treeRes.body.data).toHaveLength(1);
    expect(treeRes.body.data[0].replies).toHaveLength(1);

    // Deleting root cascades nested reply
    const delRes = await request(app)
      .delete(`/api/comments/${rootId}`)
      .set('Authorization', aliceHeader);
    expect(delRes.statusCode).toBe(200);
    expect(await Comment.countDocuments({ postId: post._id })).toBe(0);
  });

  test('Notifications list, unread-count, markAsRead, and markAllAsRead work end-to-end', async () => {
    if (!dbReady) return;

    const [alice, bob] = await createFixtureUsers();
    const aliceHeader = makeAuthHeader(alice._id);

    const [n1] = await Notification.create([
      { recipient: alice._id, sender: bob._id, type: 'follow', read: false },
      { recipient: alice._id, sender: bob._id, type: 'like', read: false },
    ]);

    const count1 = await request(app)
      .get('/api/notifications/unread-count')
      .set('Authorization', aliceHeader);
    expect(count1.statusCode).toBe(200);
    expect(count1.body.unreadCount).toBe(2);

    const markOne = await request(app)
      .patch(`/api/notifications/${n1._id}/read`)
      .set('Authorization', aliceHeader);
    expect(markOne.statusCode).toBe(200);
    expect(markOne.body.unreadCount).toBe(1);

    const markAll = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', aliceHeader);
    expect(markAll.statusCode).toBe(200);

    const listRes = await request(app)
      .get('/api/notifications?page=1&limit=10')
      .set('Authorization', aliceHeader);
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.unreadCount).toBe(0);
    expect(listRes.body.notifications).toHaveLength(2);
  });

  test('Hybrid Search finds partial matches across users/posts/hashtags and excludes suspended users', async () => {
    if (!dbReady) return;

    const password = await bcrypt.hash('Test@123456', 10);
    const [alice, bob] = await createFixtureUsers();
    await User.create({
      username: 'suspended_alice',
      fullname: 'Suspended Alice',
      email: 'susp@test.local',
      password,
      isEmailVerified: true,
      isSuspended: true,
    });

    await Post.create({
      user: bob._id,
      content: 'Testing #architecture and modular harness!',
      hashtags: ['architecture'],
      privacy: 'public',
    });

    const aliceHeader = makeAuthHeader(alice._id);

    const userSearch = await request(app)
      .get('/api/search?q=alice&type=users')
      .set('Authorization', aliceHeader);
    expect(userSearch.statusCode).toBe(200);
    const foundUsernames = userSearch.body.data.users.map((u) => u.username);
    expect(foundUsernames).toContain('alice_domain');
    expect(foundUsernames).not.toContain('suspended_alice');

    const tagSearch = await request(app)
      .get('/api/search?q=arch&type=all')
      .set('Authorization', aliceHeader);
    expect(tagSearch.statusCode).toBe(200);
    expect(tagSearch.body.data.posts.length).toBeGreaterThanOrEqual(1);
    expect(tagSearch.body.data.hashtags.map((h) => h.tag)).toContain('architecture');
  });

  test('Reports endpoint creates report (201) and rejects duplicate report (409)', async () => {
    if (!dbReady) return;

    const [alice, bob] = await createFixtureUsers();
    const bobHeader = makeAuthHeader(bob._id);
    const post = await Post.create({ user: alice._id, content: 'Suspicious post' });

    const first = await request(app)
      .post('/api/reports')
      .set('Authorization', bobHeader)
      .send({
        targetType: 'post',
        targetId: String(post._id),
        reason: 'spam',
        details: 'Spam link',
      });
    expect(first.statusCode).toBe(201);

    const duplicate = await request(app)
      .post('/api/reports')
      .set('Authorization', bobHeader)
      .send({ targetType: 'post', targetId: String(post._id), reason: 'spam' });
    expect(duplicate.statusCode).toBe(409);
  });
});
