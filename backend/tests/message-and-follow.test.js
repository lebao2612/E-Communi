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

    const res = await request(app)
      .post('/api/messages/send')
      .set('Authorization', header)
      .send({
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
      select: jest.fn().mockResolvedValue({ blockedUsers: [targetId], following: [], followers: [] }),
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
    jest.spyOn(Report, 'findOne').mockResolvedValueOnce(null).mockResolvedValueOnce({ _id: new mongoose.Types.ObjectId() });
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
});
