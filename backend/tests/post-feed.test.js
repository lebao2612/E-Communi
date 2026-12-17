process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-123456';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../app');
const Post = require('../models/Post');
const User = require('../models/User');

const makeAuthHeader = (userId = new mongoose.Types.ObjectId().toString()) => {
  const token = jwt.sign({ userId }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });
  return { userId, header: `Bearer ${token}` };
};

describe('Post Feed & Composite Cursor Pagination API', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('GET /api/posts/feed rejects invalid feed type (400)', async () => {
    const { header } = makeAuthHeader();
    const res = await request(app)
      .get('/api/posts/feed?feed=invalid_tab')
      .set('Authorization', header);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/all.*following/i);
  });

  test('GET /api/posts/feed rejects malformed cursor (400)', async () => {
    const { header } = makeAuthHeader();
    const res = await request(app)
      .get('/api/posts/feed?cursor=not-a-valid-cursor')
      .set('Authorization', header);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/cursor/i);
  });

  test('GET /api/posts/feed returns nextCursor and hasMore=true when limit+1 docs exist', async () => {
    const { userId, header } = makeAuthHeader();
    const id1 = new mongoose.Types.ObjectId();
    const id2 = new mongoose.Types.ObjectId();
    const id3 = new mongoose.Types.ObjectId();

    const mockDocs = [
      { _id: id1, content: 'Post 1', createdAt: new Date('2026-12-17T10:03:00.000Z') },
      { _id: id2, content: 'Post 2', createdAt: new Date('2026-12-17T10:02:00.000Z') },
      { _id: id3, content: 'Post 3', createdAt: new Date('2026-12-17T10:01:00.000Z') },
    ];

    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: userId, following: [] }),
    });

    const populateMock = jest.fn().mockResolvedValue(mockDocs);
    const limitMock = jest.fn().mockReturnValue({ populate: populateMock });
    const sortMock = jest.fn().mockReturnValue({ limit: limitMock });
    jest.spyOn(Post, 'find').mockReturnValue({ sort: sortMock });

    const res = await request(app)
      .get('/api/posts/feed?feed=following&limit=2')
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.feed).toBe('following');
    expect(res.body.data).toHaveLength(2);
    expect(res.body.hasMore).toBe(true);
    expect(res.body.nextCursor).toBe(`2026-12-17T10:02:00.000Z_${id2.toString()}`);
    expect(limitMock).toHaveBeenCalledWith(3); // limit + 1
  });
});
