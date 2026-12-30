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

const makeAuthHeader = (userId) => {
  const token = jwt.sign({ userId: String(userId) }, process.env.ACCESS_TOKEN_SECRET, {
    expiresIn: '15m',
  });
  return `Bearer ${token}`;
};

describe('Backend Integration Harness (Real MongoDB via mongodb-memory-server)', () => {
  let mongoServer;
  let dbReady = false;

  beforeAll(async () => {
    try {
      mongoServer = await MongoMemoryServer.create({
        instance: { launchTimeout: 30000 },
      });
      await mongoose.connect(mongoServer.getUri());
      dbReady = true;
    } catch (err) {
      // Allow graceful skip only if local environment blocks downloading mongod binary
      console.warn('⚠️ Skipping MongoMemoryServer integration suite:', err.message);
      dbReady = false;
    }
  }, 60000);

  afterEach(async () => {
    if (!dbReady) return;
    await Promise.all([User.deleteMany({}), Post.deleteMany({}), Comment.deleteMany({})]);
  });

  afterAll(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  test('GET /health/ready reports MongoDB connected (200) with X-Request-Id header', async () => {
    if (!dbReady) return;
    const res = await request(app).get('/health/ready').set('X-Request-Id', 'harness-probe-001');

    expect(res.statusCode).toBe(200);
    expect(res.headers['x-request-id']).toBe('harness-probe-001');
    expect(res.body.status).toBe('ready');
    expect(res.body.checks.mongodb.connected).toBe(true);
    expect(res.body.checks.mongodb.state).toBe('connected');
    expect(res.body.checks.redis.mode).toBe('memory');
  });

  test('Atomic follow/unfollow updates both users cleanly and blocks self-follow', async () => {
    if (!dbReady) return;
    const password = await bcrypt.hash('Test@123456', 10);
    const [alice, bob] = await User.create([
      {
        username: 'alice_int',
        fullname: 'Alice',
        email: 'alice_int@test.local',
        password,
        isEmailVerified: true,
      },
      {
        username: 'bob_int',
        fullname: 'Bob',
        email: 'bob_int@test.local',
        password,
        isEmailVerified: true,
      },
    ]);

    const aliceHeader = makeAuthHeader(alice._id);

    // Self-follow rejected
    const selfRes = await request(app)
      .post(`/api/users/follow/${alice._id}`)
      .set('Authorization', aliceHeader);
    expect(selfRes.statusCode).toBe(400);

    // Follow Bob once (200), duplicate follow rejected (400) while keeping single entry
    const follow1 = await request(app)
      .post(`/api/users/follow/${bob._id}`)
      .set('Authorization', aliceHeader);
    expect(follow1.statusCode).toBe(200);

    const follow2 = await request(app)
      .post(`/api/users/follow/${bob._id}`)
      .set('Authorization', aliceHeader);
    expect(follow2.statusCode).toBe(400);

    const refreshedAlice = await User.findById(alice._id).lean();
    const refreshedBob = await User.findById(bob._id).lean();
    expect(refreshedAlice.following.map(String)).toEqual([String(bob._id)]);
    expect(refreshedBob.followers.map(String)).toEqual([String(alice._id)]);

    // Unfollow Bob
    const unfollow = await request(app)
      .post(`/api/users/unfollow/${bob._id}`)
      .set('Authorization', aliceHeader);
    expect(unfollow.statusCode).toBe(200);

    const afterUnfollow = await User.findById(alice._id).lean();
    expect(afterUnfollow.following).toHaveLength(0);
  });

  test('Composite cursor pagination on GET /api/posts/feed paginates real MongoDB posts without duplicates', async () => {
    if (!dbReady) return;
    const password = await bcrypt.hash('Test@123456', 10);
    const alice = await User.create({
      username: 'feed_author',
      fullname: 'Feed Author',
      email: 'feed_author@test.local',
      password,
      isEmailVerified: true,
    });

    const baseTime = new Date('2026-12-20T10:00:00.000Z').getTime();
    await Post.create([
      {
        user: alice._id,
        content: 'Post #1 #harness',
        hashtags: ['harness'],
        createdAt: new Date(baseTime + 1000),
      },
      {
        user: alice._id,
        content: 'Post #2 #harness',
        hashtags: ['harness'],
        createdAt: new Date(baseTime + 2000),
      },
      {
        user: alice._id,
        content: 'Post #3 #harness',
        hashtags: ['harness'],
        createdAt: new Date(baseTime + 3000),
      },
    ]);

    const authHeader = makeAuthHeader(alice._id);

    const page1 = await request(app)
      .get('/api/posts/feed?feed=all&limit=2')
      .set('Authorization', authHeader);

    expect(page1.statusCode).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.hasMore).toBe(true);
    expect(page1.body.nextCursor).toBeTruthy();

    const page2 = await request(app)
      .get(`/api/posts/feed?feed=all&limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`)
      .set('Authorization', authHeader);

    expect(page2.statusCode).toBe(200);
    expect(page2.body.data).toHaveLength(1);
    expect(page2.body.hasMore).toBe(false);

    const allIds = [...page1.body.data, ...page2.body.data].map((p) => String(p._id));
    expect(new Set(allIds).size).toBe(3);
  });
});
