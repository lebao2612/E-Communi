process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-123456';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../app');
const Message = require('../models/Message');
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
});
