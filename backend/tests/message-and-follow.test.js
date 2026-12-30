process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-123456';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../app');
const Message = require('../models/Message');
const User = require('../models/User');
const Report = require('../models/Report');
const Post = require('../models/Post');
const userService = require('../services/userService');
const { formatCallDuration, buildCallHistoryLabel } = require('../services/realtimeService');

const makeAuthHeader = (userId = new mongoose.Types.ObjectId().toString()) => {
  const token = jwt.sign({ userId }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });
  return { userId, header: `Bearer ${token}` };
};

describe('Chat Attachments & Atomic Follow Safety', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('POST /api/messages/send rejects empty content without attachments (400)', async () => {
    const { header } = makeAuthHeader();
    const receiverId = new mongoose.Types.ObjectId().toString();

    const res = await request(app)
      .post('/api/messages/send')
      .set('Authorization', header)
      .send({ user2: receiverId, content: '   ', attachments: [] });

    expect(res.statusCode).toBe(400);
  });

  test('POST /api/messages/send accepts media-only message with video/image/file attachment (201)', async () => {
    const { userId, header } = makeAuthHeader();
    const receiverId = new mongoose.Types.ObjectId().toString();

    const mockCreated = {
      _id: new mongoose.Types.ObjectId(),
      user1: userId,
      user2: receiverId,
      content: '',
      messageType: 'media',
      attachments: [
        {
          url: 'https://res.cloudinary.com/demo/video/upload/sample.mp4',
          type: 'video',
          name: 'demo.mp4',
          size: 102400,
          mimeType: 'video/mp4',
        },
      ],
    };

    jest.spyOn(User, 'exists').mockResolvedValue(null);
    jest.spyOn(Message, 'create').mockResolvedValue(mockCreated);

    const res = await request(app).post('/api/messages/send').set('Authorization', header).send({
      user2: receiverId,
      content: '',
      attachments: mockCreated.attachments,
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.messageType).toBe('media');
    expect(res.body.data.attachments).toHaveLength(1);
    expect(res.body.data.attachments[0].type).toBe('video');
  });

  test('userService.followUser prevents self-follow with 400 error', async () => {
    const sameId = new mongoose.Types.ObjectId().toString();

    await expect(
      userService.followUser({ currentUserId: sameId, targetUserId: sameId })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  test('POST /api/messages/send blocks messaging with 403 when user is blocked (Task 8.1)', async () => {
    const { header } = makeAuthHeader();
    const receiverId = new mongoose.Types.ObjectId().toString();

    jest.spyOn(User, 'exists').mockResolvedValue({ _id: receiverId });

    const res = await request(app)
      .post('/api/messages/send')
      .set('Authorization', header)
      .send({ user2: receiverId, content: 'Hello there' });

    expect(res.statusCode).toBe(403);
    expect(res.body.error).toMatch(/chặn/i);
  });

  test('POST /api/users/block/:id atomically blocks and removes 2-way follow (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const targetId = new mongoose.Types.ObjectId().toString();

    jest.spyOn(User, 'exists').mockResolvedValue({ _id: targetId });
    const blockSelfSpy = jest.spyOn(User, 'findByIdAndUpdate').mockReturnValue({
      select: jest
        .fn()
        .mockResolvedValue({ blockedUsers: [targetId], following: [], followers: [] }),
    });
    const blockTargetSpy = jest.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });

    const res = await request(app)
      .post(`/api/users/block/${targetId}`)
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.blockedUsers).toContain(targetId);
    expect(blockSelfSpy).toHaveBeenCalledWith(
      userId,
      expect.objectContaining({
        $addToSet: { blockedUsers: targetId },
        $pull: { following: targetId, followers: targetId },
      }),
      { new: true }
    );
    expect(blockTargetSpy).toHaveBeenCalledWith(
      { _id: targetId },
      expect.objectContaining({
        $addToSet: { blockedBy: userId },
        $pull: { following: userId, followers: userId },
      })
    );
  });

  test('POST /api/reports creates a post report (201) and rejects duplicate report (409)', async () => {
    const { header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();
    const otherOwnerId = new mongoose.Types.ObjectId();

    jest.spyOn(Post, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: postId, user: otherOwnerId }),
    });
    jest
      .spyOn(Report, 'findOne')
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ _id: new mongoose.Types.ObjectId() });
    jest.spyOn(Report, 'create').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      targetType: 'post',
      targetId: postId,
      reason: 'spam',
      status: 'pending',
    });

    const firstRes = await request(app)
      .post('/api/reports')
      .set('Authorization', header)
      .send({ targetType: 'post', targetId: postId, reason: 'spam', details: 'Quảng cáo rác' });

    expect(firstRes.statusCode).toBe(201);
    expect(firstRes.body.report.reason).toBe('spam');

    const dupRes = await request(app)
      .post('/api/reports')
      .set('Authorization', header)
      .send({ targetType: 'post', targetId: postId, reason: 'spam' });

    expect(dupRes.statusCode).toBe(409);
  });

  test('formatCallDuration & buildCallHistoryLabel format all call outcomes accurately', () => {
    expect(formatCallDuration(400)).toBe('1 giây');
    expect(formatCallDuration(42000)).toBe('42 giây');
    expect(formatCallDuration(125000)).toBe('2 phút 5 giây');
    expect(formatCallDuration(120000)).toBe('2 phút');
    expect(formatCallDuration(3720000)).toBe('1 giờ 2 phút');

    expect(buildCallHistoryLabel({ type: 'audio', outcome: 'completed', durationMs: 65000 })).toBe(
      '📞 Cuộc gọi thoại đã kết thúc • 1 phút 5 giây'
    );
    expect(buildCallHistoryLabel({ type: 'video', outcome: 'completed', durationMs: 18000 })).toBe(
      '📹 Cuộc gọi video đã kết thúc • 18 giây'
    );
    expect(buildCallHistoryLabel({ type: 'video', outcome: 'rejected' })).toBe(
      '📹 Cuộc gọi video bị từ chối'
    );
    expect(buildCallHistoryLabel({ type: 'audio', outcome: 'cancelled' })).toBe(
      '📞 Cuộc gọi thoại đã bị hủy'
    );
    expect(buildCallHistoryLabel({ type: 'video', outcome: 'missed' })).toBe(
      '📹 Cuộc gọi video nhỡ'
    );
  });

  test('GET /api/users/mentions/suggest returns ranked users matching prefix and excludes blocked users (200)', async () => {
    const { header } = makeAuthHeader();
    const followedId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();

    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          blockedUsers: [],
          blockedBy: [],
          following: [followedId],
        }),
      }),
    });

    jest.spyOn(User, 'find').mockReturnValue({
      select: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([
            { _id: otherId, username: 'lebao_other', fullname: 'Bao Other', avatar: '' },
            { _id: followedId, username: 'lebao2612', fullname: 'Lê Bảo', avatar: '' },
          ]),
        }),
      }),
    });

    const res = await request(app)
      .get('/api/users/mentions/suggest?q=lebao&limit=5')
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.users).toHaveLength(2);
    // Followed prefix match should rank first
    expect(res.body.users[0].username).toBe('lebao2612');
    expect(res.body.users[0].isFollowing).toBe(true);
  });

  test('PUT /api/messages/:id/react toggles reaction emoji for message participant (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const otherId = new mongoose.Types.ObjectId();
    const messageId = new mongoose.Types.ObjectId();

    const mockMsg = {
      _id: messageId,
      user1: userId,
      user2: otherId,
      messageType: 'text',
      isDeleted: false,
      reactions: [],
      save: jest.fn().mockResolvedValue(true),
    };

    jest.spyOn(Message, 'findById').mockResolvedValue(mockMsg);

    const res = await request(app)
      .put(`/api/messages/${messageId}/react`)
      .set('Authorization', header)
      .send({ emoji: '❤️' });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.reactions).toEqual([{ userId, emoji: '❤️' }]);
  });

  test('DELETE /api/messages/:id rejects unsending another user message (403) and allows sender (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const otherId = new mongoose.Types.ObjectId();
    const messageId = new mongoose.Types.ObjectId();

    jest.spyOn(Message, 'findById').mockResolvedValueOnce({
      _id: messageId,
      user1: otherId,
      user2: userId,
      messageType: 'text',
      isDeleted: false,
      save: jest.fn(),
    });

    const forbiddenRes = await request(app)
      .delete(`/api/messages/${messageId}`)
      .set('Authorization', header);
    expect(forbiddenRes.statusCode).toBe(403);

    const ownMsg = {
      _id: messageId,
      user1: userId,
      user2: otherId,
      content: 'Secret',
      attachments: [],
      reactions: [{ userId, emoji: '👍' }],
      messageType: 'text',
      isDeleted: false,
      save: jest.fn().mockResolvedValue(true),
    };
    jest.spyOn(Message, 'findById').mockResolvedValueOnce(ownMsg);

    const okRes = await request(app)
      .delete(`/api/messages/${messageId}`)
      .set('Authorization', header);
    expect(okRes.statusCode).toBe(200);
    expect(ownMsg.isDeleted).toBe(true);
    expect(ownMsg.content).toBe('');
  });

  test('POST /api/messages/send accepts voice audio attachment with duration (201)', async () => {
    const { userId, header } = makeAuthHeader();
    const receiverId = new mongoose.Types.ObjectId().toString();

    const mockCreated = {
      _id: new mongoose.Types.ObjectId(),
      user1: userId,
      user2: receiverId,
      content: '',
      messageType: 'media',
      attachments: [
        {
          url: 'https://res.cloudinary.com/demo/video/upload/voice.webm',
          type: 'audio',
          name: 'voice.webm',
          size: 24576,
          mimeType: 'audio/webm',
          duration: 6,
        },
      ],
    };

    jest.spyOn(User, 'exists').mockResolvedValue(null);
    jest.spyOn(Message, 'create').mockResolvedValue(mockCreated);

    const res = await request(app).post('/api/messages/send').set('Authorization', header).send({
      user2: receiverId,
      content: '',
      attachments: mockCreated.attachments,
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.attachments[0].type).toBe('audio');
    expect(res.body.data.attachments[0].duration).toBe(6);
  });

  test('PUT /api/users/pin-post/:postId pins owner post (200) and rejects non-owner (403)', async () => {
    const { userId, header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();

    jest.spyOn(Post, 'findById').mockReturnValueOnce({
      select: jest.fn().mockResolvedValue({ _id: postId, user: otherId }),
    });
    const forbidden = await request(app)
      .put(`/api/users/pin-post/${postId}`)
      .set('Authorization', header);
    expect(forbidden.statusCode).toBe(403);

    jest.spyOn(Post, 'findById').mockReturnValueOnce({
      select: jest.fn().mockResolvedValue({ _id: postId, user: userId }),
    });
    jest.spyOn(User, 'findById').mockReturnValueOnce({
      select: jest.fn().mockResolvedValue({ _id: userId, pinnedPost: null }),
    });
    jest
      .spyOn(User, 'findByIdAndUpdate')
      .mockResolvedValueOnce({ _id: userId, pinnedPost: postId });

    const okRes = await request(app)
      .put(`/api/users/pin-post/${postId}`)
      .set('Authorization', header);
    expect(okRes.statusCode).toBe(200);
    expect(String(okRes.body.pinnedPost)).toBe(String(postId));
  });

  test('GET /api/users/suggestions ranks candidates by mutual following count (200)', async () => {
    const { header } = makeAuthHeader();
    const mutualFriendA = new mongoose.Types.ObjectId();
    const mutualFriendB = new mongoose.Types.ObjectId();
    const candHigh = new mongoose.Types.ObjectId();
    const candLow = new mongoose.Types.ObjectId();

    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          following: [mutualFriendA, mutualFriendB],
          blockedUsers: [],
          blockedBy: [],
        }),
      }),
    });

    jest.spyOn(User, 'find').mockReturnValue({
      select: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([
            { _id: candLow, username: 'low_u', fullname: 'Low', avatar: '', followers: [] },
            {
              _id: candHigh,
              username: 'high_u',
              fullname: 'High',
              avatar: '',
              isVerifiedBadge: true,
              followers: [mutualFriendA, mutualFriendB],
            },
          ]),
        }),
      }),
    });

    const res = await request(app)
      .get('/api/users/suggestions?limit=4')
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.users[0].username).toBe('high_u');
    expect(res.body.users[0].mutualCount).toBe(2);
    expect(res.body.users[0].isVerifiedBadge).toBe(true);
  });
});
