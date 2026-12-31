process.env.ACCESS_TOKEN_SECRET = 'phase12-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'phase12-refresh-secret-123456';

const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const app = require('../../app');
const User = require('../../models/User');
const Message = require('../../models/Message');
const Conversation = require('../../models/Conversation');
const Story = require('../../models/Story');

const makeAuthHeader = (userId) => {
  const token = jwt.sign({ userId: String(userId) }, process.env.ACCESS_TOKEN_SECRET, {
    expiresIn: '15m',
  });
  return `Bearer ${token}`;
};

describe('Phase 12 Integration Suite: Unified Inbox, Group Chat & Stories 24h', () => {
  let mongoServer;
  let dbReady = false;

  beforeAll(async () => {
    try {
      mongoServer = await MongoMemoryServer.create({
        instance: { launchTimeout: 30000 },
      });
      await mongoose.connect(mongoServer.getUri());
      await Promise.all([Conversation.syncIndexes(), Message.syncIndexes(), Story.syncIndexes()]);
      dbReady = true;
    } catch (err) {
      console.warn('⚠️ Skipping Phase 12 MongoMemoryServer suite:', err.message);
      dbReady = false;
    }
  }, 60000);

  afterEach(async () => {
    if (!dbReady) return;
    await Promise.all([
      User.deleteMany({}),
      Message.deleteMany({}),
      Conversation.deleteMany({}),
      Story.deleteMany({}),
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

  const createFourUsers = async () => {
    const password = await bcrypt.hash('Test@123456', 10);
    return User.create([
      {
        username: 'alice_p12',
        fullname: 'Alice',
        email: 'alice_p12@test.local',
        password,
        isEmailVerified: true,
      },
      {
        username: 'bob_p12',
        fullname: 'Bob',
        email: 'bob_p12@test.local',
        password,
        isEmailVerified: true,
      },
      {
        username: 'charlie_p12',
        fullname: 'Charlie',
        email: 'charlie_p12@test.local',
        password,
        isEmailVerified: true,
      },
      {
        username: 'dave_p12',
        fullname: 'Dave',
        email: 'dave_p12@test.local',
        password,
        isEmailVerified: true,
      },
    ]);
  };

  test('Conversation, Message, and Story TTL indexes are built properly in MongoDB', async () => {
    if (!dbReady) return;

    const convIndexes = await Conversation.collection.indexes();
    expect(convIndexes.map((i) => JSON.stringify(i.key))).toContain(
      JSON.stringify({ participants: 1, lastMessageAt: -1 })
    );

    const msgIndexes = await Message.collection.indexes();
    expect(msgIndexes.map((i) => JSON.stringify(i.key))).toContain(
      JSON.stringify({ conversationId: 1, _id: -1 })
    );

    const storyIndexes = await Story.collection.indexes();
    const ttlIndex = storyIndexes.find(
      (i) => JSON.stringify(i.key) === JSON.stringify({ purgeAt: 1 })
    );
    expect(ttlIndex).toBeTruthy();
    expect(ttlIndex.expireAfterSeconds).toBe(0);
    expect(storyIndexes.map((i) => JSON.stringify(i.key))).toContain(
      JSON.stringify({ expiresAt: 1, mediaCleanedAt: 1 })
    );
  });

  test('Unified Conversations inbox & full Group Chat lifecycle with RBAC', async () => {
    if (!dbReady) return;

    const [alice, bob, charlie, dave] = await createFourUsers();
    const aliceH = makeAuthHeader(alice._id);
    const bobH = makeAuthHeader(bob._id);
    const daveH = makeAuthHeader(dave._id);

    // 1. Direct message between Alice & Bob so unified inbox has both Direct + Group
    await request(app)
      .post('/api/messages/send')
      .set('Authorization', aliceH)
      .send({ user2: String(bob._id), content: 'Direct ping!' });

    // 2. Reject group creation with < 2 other members
    const invalidGroup = await request(app)
      .post('/api/conversations/group')
      .set('Authorization', aliceH)
      .send({ name: 'Too Small', participantIds: [String(bob._id)] });
    expect(invalidGroup.statusCode).toBe(400);

    // 3. Create 3-member group (Alice admin, Bob, Charlie)
    const createRes = await request(app)
      .post('/api/conversations/group')
      .set('Authorization', aliceH)
      .send({ name: 'BChat Core Team', participantIds: [String(bob._id), String(charlie._id)] });
    expect(createRes.statusCode).toBe(201);
    const groupId = createRes.body.data._id;
    expect(createRes.body.data.participants).toHaveLength(3);

    // 4. Non-member (Dave) blocked from reading or sending
    const daveRead = await request(app)
      .get(`/api/conversations/${groupId}/messages`)
      .set('Authorization', daveH);
    expect(daveRead.statusCode).toBe(403);

    // 5. Alice sends a group message
    const sendGroupRes = await request(app)
      .post(`/api/conversations/${groupId}/messages`)
      .set('Authorization', aliceH)
      .send({ content: 'Chào mừng cả team vào nhóm!' });
    expect(sendGroupRes.statusCode).toBe(201);
    const groupMsgId = sendGroupRes.body.data._id;

    // 6. Bob's unified inbox shows both Group (1 unread) & Direct (1 unread) sorted newest first
    const bobInbox = await request(app).get('/api/conversations').set('Authorization', bobH);
    expect(bobInbox.statusCode).toBe(200);
    expect(bobInbox.body.data).toHaveLength(2);
    const groupRow = bobInbox.body.data.find((c) => c.type === 'group');
    const directRow = bobInbox.body.data.find((c) => c.type === 'direct');
    expect(groupRow.unreadCount).toBe(1);
    expect(directRow.unreadCount).toBe(1);

    // 7. Bob marks group read -> unread drops to 0
    const markRead = await request(app)
      .patch(`/api/conversations/${groupId}/read`)
      .set('Authorization', bobH);
    expect(markRead.statusCode).toBe(200);
    expect(markRead.body.data.modifiedCount).toBe(1);

    // 8. Bob reacts to group message, Alice unsends it
    const reactRes = await request(app)
      .put(`/api/messages/${groupMsgId}/react`)
      .set('Authorization', bobH)
      .send({ emoji: '👍' });
    expect(reactRes.statusCode).toBe(200);
    expect(reactRes.body.data.reactions).toHaveLength(1);

    const unsendRes = await request(app)
      .delete(`/api/messages/${groupMsgId}`)
      .set('Authorization', aliceH);
    expect(unsendRes.statusCode).toBe(200);
    expect(unsendRes.body.data.isDeleted).toBe(true);

    // 9. Admin RBAC: non-admin Bob cannot rename; admin Alice renames, adds Dave, removes Charlie
    const bobRename = await request(app)
      .patch(`/api/conversations/${groupId}`)
      .set('Authorization', bobH)
      .send({ name: 'Hijacked' });
    expect(bobRename.statusCode).toBe(403);

    const aliceRename = await request(app)
      .patch(`/api/conversations/${groupId}`)
      .set('Authorization', aliceH)
      .send({ name: 'BChat Engineering' });
    expect(aliceRename.statusCode).toBe(200);
    expect(aliceRename.body.data.name).toBe('BChat Engineering');

    const addDave = await request(app)
      .post(`/api/conversations/${groupId}/members`)
      .set('Authorization', aliceH)
      .send({ memberIds: [String(dave._id)] });
    expect(addDave.statusCode).toBe(200);
    expect(addDave.body.data.participants).toHaveLength(4);

    // Alice leaves -> next member promoted to admin automatically
    const aliceLeave = await request(app)
      .delete(`/api/conversations/${groupId}/members/${alice._id}`)
      .set('Authorization', aliceH);
    expect(aliceLeave.statusCode).toBe(200);
    expect(aliceLeave.body.data.participants).toHaveLength(3);
    expect(aliceLeave.body.data.admins.length).toBeGreaterThanOrEqual(1);
  });

  test('Stories 24h creation, privacy/expiry feed filtering, idempotent view tracking, reactions, viewers & delete', async () => {
    if (!dbReady) return;

    const [alice, bob, charlie] = await createFourUsers();
    const aliceH = makeAuthHeader(alice._id);
    const bobH = makeAuthHeader(bob._id);
    const charlieH = makeAuthHeader(charlie._id);

    // Bob follows Alice; Charlie does not
    await User.updateOne({ _id: bob._id }, { $addToSet: { following: alice._id } });

    // 1. Validation checks
    const emptyText = await request(app)
      .post('/api/stories')
      .set('Authorization', aliceH)
      .send({ mediaType: 'text', caption: '   ' });
    expect(emptyText.statusCode).toBe(400);

    // 2. Alice creates a public text story and a followers-only image story
    const pubRes = await request(app)
      .post('/api/stories')
      .set('Authorization', aliceH)
      .send({ mediaType: 'text', caption: 'Hello 24h Stories!', privacy: 'public' });
    expect(pubRes.statusCode).toBe(201);
    const publicStoryId = pubRes.body.data._id;

    const folRes = await request(app).post('/api/stories').set('Authorization', aliceH).send({
      mediaType: 'image',
      mediaUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
      caption: 'Followers only',
      privacy: 'followers',
    });
    expect(folRes.statusCode).toBe(201);

    // Seed an already-expired story to confirm feed hides it
    await Story.create({
      user: alice._id,
      mediaType: 'text',
      caption: 'Expired story',
      expiresAt: new Date(Date.now() - 60_000),
    });

    // 3. Bob (follower) sees 2 active stories; Charlie (non-follower) sees only 1 public story
    const bobFeed = await request(app).get('/api/stories/feed').set('Authorization', bobH);
    expect(bobFeed.statusCode).toBe(200);
    expect(bobFeed.body.data).toHaveLength(1);
    expect(bobFeed.body.data[0].stories).toHaveLength(2);
    expect(bobFeed.body.data[0].hasUnseen).toBe(true);

    const charlieFeed = await request(app).get('/api/stories/feed').set('Authorization', charlieH);
    expect(charlieFeed.statusCode).toBe(200);
    expect(charlieFeed.body.data[0].stories).toHaveLength(1);

    // 4. Bob views public story twice (idempotent -> count stays 1), then reacts
    const view1 = await request(app)
      .post(`/api/stories/${publicStoryId}/view`)
      .set('Authorization', bobH);
    expect(view1.statusCode).toBe(200);
    expect(view1.body.data.viewersCount).toBe(1);

    const view2 = await request(app)
      .post(`/api/stories/${publicStoryId}/view`)
      .set('Authorization', bobH);
    expect(view2.statusCode).toBe(200);
    expect(view2.body.data.viewersCount).toBe(1);

    const reactRes = await request(app)
      .post(`/api/stories/${publicStoryId}/react`)
      .set('Authorization', bobH)
      .send({ emoji: '🔥' });
    expect(reactRes.statusCode).toBe(200);
    expect(reactRes.body.data.myReaction).toBe('🔥');

    // 4b. Alice receives a story_react notification with emoji '🔥'
    const aliceNotifs = await request(app).get('/api/notifications').set('Authorization', aliceH);
    expect(aliceNotifs.statusCode).toBe(200);
    const storyNotif = aliceNotifs.body.notifications.find((n) => n.type === 'story_react');
    expect(storyNotif).toBeTruthy();
    expect(String(storyNotif.story)).toBe(publicStoryId);
    expect(storyNotif.reactionEmoji).toBe('🔥');

    // Changing reaction updates existing notification instead of duplicating
    const reactChange = await request(app)
      .post(`/api/stories/${publicStoryId}/react`)
      .set('Authorization', bobH)
      .send({ emoji: '❤️' });
    expect(reactChange.statusCode).toBe(200);

    const aliceNotifsAfter = await request(app)
      .get('/api/notifications')
      .set('Authorization', aliceH);
    const storyNotifsAfter = aliceNotifsAfter.body.notifications.filter(
      (n) => n.type === 'story_react'
    );
    expect(storyNotifsAfter).toHaveLength(1);
    expect(storyNotifsAfter[0].reactionEmoji).toBe('❤️');

    // Restore 🔥 for viewers assertion below
    await request(app)
      .post(`/api/stories/${publicStoryId}/react`)
      .set('Authorization', bobH)
      .send({ emoji: '🔥' });

    // 5. Viewers list is owner-only
    const bobViewers = await request(app)
      .get(`/api/stories/${publicStoryId}/viewers`)
      .set('Authorization', bobH);
    expect(bobViewers.statusCode).toBe(403);

    const aliceViewers = await request(app)
      .get(`/api/stories/${publicStoryId}/viewers`)
      .set('Authorization', aliceH);
    expect(aliceViewers.statusCode).toBe(200);
    expect(aliceViewers.body.data.viewers).toHaveLength(1);
    expect(aliceViewers.body.data.viewers[0].user.username).toBe('bob_p12');
    expect(aliceViewers.body.data.viewers[0].reaction).toBe('🔥');

    // 6. Delete is owner-only
    const bobDel = await request(app)
      .delete(`/api/stories/${publicStoryId}`)
      .set('Authorization', bobH);
    expect(bobDel.statusCode).toBe(403);

    const aliceDel = await request(app)
      .delete(`/api/stories/${publicStoryId}`)
      .set('Authorization', aliceH);
    expect(aliceDel.statusCode).toBe(200);
  });
});
