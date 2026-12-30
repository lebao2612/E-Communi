process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-123456';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../app');
const Post = require('../models/Post');
const User = require('../models/User');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const { extractHashtags, extractMentions } = require('../utils/textParser');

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
    jest.spyOn(Comment, 'aggregate').mockResolvedValue([
      { _id: id1, count: 5 },
      { _id: id2, count: 2 },
    ]);

    const res = await request(app)
      .get('/api/posts/feed?feed=following&limit=2')
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.feed).toBe('following');
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0].commentsCount).toBe(5);
    expect(res.body.data[1].commentsCount).toBe(2);
    expect(res.body.hasMore).toBe(true);
    expect(res.body.nextCursor).toBe(`2026-12-17T10:02:00.000Z_${id2.toString()}`);
    expect(limitMock).toHaveBeenCalledWith(3); // limit + 1
  });

  test('PATCH /api/posts/:id returns 403 when non-owner tries to edit', async () => {
    const { header } = makeAuthHeader();
    const otherOwnerId = new mongoose.Types.ObjectId();
    const postId = new mongoose.Types.ObjectId().toString();

    jest.spyOn(Post, 'findById').mockResolvedValue({
      _id: postId,
      user: otherOwnerId,
      content: 'Original',
      images: [],
    });

    const res = await request(app)
      .patch(`/api/posts/${postId}`)
      .set('Authorization', header)
      .send({ content: 'Hacked' });

    expect(res.statusCode).toBe(403);
  });

  test('PATCH /api/posts/:id updates post content and privacy for owner (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();
    const mockPost = {
      _id: postId,
      user: userId,
      content: 'Old text',
      privacy: 'public',
      images: [],
      save: jest.fn().mockResolvedValue(true),
      populate: jest.fn().mockResolvedValue(true),
    };

    jest.spyOn(Post, 'findById').mockResolvedValue(mockPost);

    const res = await request(app)
      .patch(`/api/posts/${postId}`)
      .set('Authorization', header)
      .send({ content: 'Updated text', privacy: 'followers' });

    expect(res.statusCode).toBe(200);
    expect(mockPost.content).toBe('Updated text');
    expect(mockPost.privacy).toBe('followers');
    expect(mockPost.save).toHaveBeenCalledTimes(1);
  });

  test('DELETE /api/posts/:id cascades comments & notifications for owner (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();

    jest.spyOn(Post, 'findById').mockResolvedValue({
      _id: postId,
      user: userId,
    });
    const deleteCommentsSpy = jest
      .spyOn(Comment, 'deleteMany')
      .mockResolvedValue({ deletedCount: 2 });
    const deleteNotifsSpy = jest
      .spyOn(Notification, 'deleteMany')
      .mockResolvedValue({ deletedCount: 1 });
    const deletePostSpy = jest.spyOn(Post, 'deleteOne').mockResolvedValue({ deletedCount: 1 });
    const pullBookmarksSpy = jest.spyOn(User, 'updateMany').mockResolvedValue({ modifiedCount: 1 });

    const res = await request(app).delete(`/api/posts/${postId}`).set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(deleteCommentsSpy).toHaveBeenCalledWith({ postId });
    expect(deleteNotifsSpy).toHaveBeenCalledWith({ post: postId });
    expect(deletePostSpy).toHaveBeenCalledWith({ _id: postId });
    expect(pullBookmarksSpy).toHaveBeenCalledWith(
      { savedPosts: postId },
      { $pull: { savedPosts: postId } }
    );
  });

  test('PUT /api/comments/:id/like atomically toggles like with $addToSet (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const commentId = new mongoose.Types.ObjectId().toString();

    jest.spyOn(Comment, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: commentId, likes: [] }),
    });
    const updateSpy = jest.spyOn(Comment, 'findByIdAndUpdate').mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: commentId, likes: [userId] }),
    });

    const res = await request(app)
      .put(`/api/comments/${commentId}/like`)
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.isLiked).toBe(true);
    expect(res.body.likes).toContain(userId);
    expect(updateSpy).toHaveBeenCalledWith(
      commentId,
      { $addToSet: { likes: userId } },
      { new: true }
    );
  });

  test('POST /api/posts/:id/repost blocks self-repost with 400 error', async () => {
    const { userId, header } = makeAuthHeader();
    const ownPostId = new mongoose.Types.ObjectId();

    jest.spyOn(Post, 'findById').mockResolvedValue({
      _id: ownPostId,
      user: new mongoose.Types.ObjectId(userId),
      postType: 'original',
    });

    const res = await request(app)
      .post(`/api/posts/${ownPostId.toString()}/repost`)
      .set('Authorization', header);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/chính mình/i);
  });

  test('POST /api/posts/:id/repost toggles pure repost off when already reposted (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const originalId = new mongoose.Types.ObjectId();
    const existingRepostId = new mongoose.Types.ObjectId();

    jest.spyOn(Post, 'findById').mockResolvedValue({
      _id: originalId,
      user: new mongoose.Types.ObjectId(),
      postType: 'original',
    });
    jest.spyOn(Post, 'findOne').mockResolvedValue({
      _id: existingRepostId,
      user: userId,
      repostOf: originalId,
      postType: 'repost',
    });
    const deleteSpy = jest.spyOn(Post, 'deleteOne').mockResolvedValue({ deletedCount: 1 });
    jest.spyOn(Post, 'findByIdAndUpdate').mockReturnValue({
      select: jest.fn().mockResolvedValue({ repostCount: 0, repostedBy: [] }),
    });

    const res = await request(app)
      .post(`/api/posts/${originalId.toString()}/repost`)
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.isReposted).toBe(false);
    expect(res.body.repostCount).toBe(0);
    expect(deleteSpy).toHaveBeenCalledWith({ _id: existingRepostId });
  });

  test('PUT /api/posts/:id/bookmark atomically saves post with $addToSet (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();

    jest.spyOn(Post, 'exists').mockResolvedValue({ _id: postId });
    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: userId, savedPosts: [] }),
    });
    const updateSpy = jest.spyOn(User, 'findByIdAndUpdate').mockReturnValue({
      select: jest.fn().mockResolvedValue({ savedPosts: [postId] }),
    });

    const res = await request(app)
      .put(`/api/posts/${postId}/bookmark`)
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.isBookmarked).toBe(true);
    expect(res.body.savedPosts).toContain(postId);
    expect(updateSpy).toHaveBeenCalledWith(
      userId,
      { $addToSet: { savedPosts: postId } },
      { new: true }
    );
  });

  test('GET /api/posts/trending-tags returns top public hashtags (200)', async () => {
    jest.spyOn(Post, 'aggregate').mockResolvedValue([
      { _id: 'ecommunity', count: 12 },
      { _id: 'react', count: 7 },
    ]);

    const res = await request(app).get('/api/posts/trending-tags');

    expect(res.statusCode).toBe(200);
    expect(res.body.data).toEqual([
      { tag: 'ecommunity', count: 12 },
      { tag: 'react', count: 7 },
    ]);
  });

  test('GET /api/posts/hashtag/:tag returns cursor-paginated posts for normalized tag (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const id1 = new mongoose.Types.ObjectId();

    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: userId, following: [] }),
    });
    const populateMock = jest
      .fn()
      .mockResolvedValue([
        {
          _id: id1,
          content: 'Hello #ReactJS',
          hashtags: ['reactjs'],
          createdAt: new Date('2026-12-17T12:00:00.000Z'),
        },
      ]);
    const limitMock = jest.fn().mockReturnValue({ populate: populateMock });
    const sortMock = jest.fn().mockReturnValue({ limit: limitMock });
    jest.spyOn(Post, 'find').mockReturnValue({ sort: sortMock });
    jest.spyOn(Comment, 'aggregate').mockResolvedValue([{ _id: id1, count: 3 }]);

    const res = await request(app)
      .get('/api/posts/hashtag/ReactJS?limit=5')
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.tag).toBe('reactjs');
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].commentsCount).toBe(3);
    expect(res.body.hasMore).toBe(false);
  });

  test('textParser extracts deduplicated lowercase Unicode hashtags and valid mentions', () => {
    const sample =
      'Xin chào @lebao2612 và @Alice_01! Cùng học #ReactJS #việt_nam #reactjs #2026 nhé @lebao2612';
    expect(extractHashtags(sample)).toEqual(['reactjs', 'việt_nam', '2026']);
    expect(extractMentions(sample)).toEqual(['lebao2612', 'Alice_01']);
  });

  test('GET /api/posts/feed rejects invalid sort mode (400)', async () => {
    const { header } = makeAuthHeader();
    const res = await request(app)
      .get('/api/posts/feed?feed=all&sort=viral_magic')
      .set('Authorization', header);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/latest.*trending/i);
  });

  test('GET /api/posts/feed?feed=all&sort=trending ranks posts via aggregation and returns score cursor (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const id1 = new mongoose.Types.ObjectId();
    const id2 = new mongoose.Types.ObjectId();
    const id3 = new mongoose.Types.ObjectId();

    const aggregatedDocs = [
      { _id: id1, content: 'Hot 1', hotScore: 4.5, createdAt: new Date() },
      { _id: id2, content: 'Hot 2', hotScore: 2.1, createdAt: new Date() },
      { _id: id3, content: 'Hot 3', hotScore: 0.8, createdAt: new Date() },
    ];

    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: userId, following: [] }),
    });
    const aggregateSpy = jest.spyOn(Post, 'aggregate').mockResolvedValue(aggregatedDocs);
    jest.spyOn(Post, 'populate').mockResolvedValue(aggregatedDocs.slice(0, 2));
    jest.spyOn(Comment, 'aggregate').mockResolvedValue([{ _id: id1, count: 6 }]);

    const res = await request(app)
      .get('/api/posts/feed?feed=all&sort=trending&limit=2')
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.sort).toBe('trending');
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0].commentsCount).toBe(6);
    expect(res.body.hasMore).toBe(true);
    expect(res.body.nextCursor).toBe(`2.1_${id2.toString()}`);

    const firstStage = aggregateSpy.mock.calls[0][0][0];
    expect(firstStage.$match.$and).toContainEqual({ postType: { $ne: 'repost' } });
  });

  test('POST /api/posts rejects poll with fewer than 2 options (400)', async () => {
    const { header } = makeAuthHeader();
    const res = await request(app)
      .post('/api/posts')
      .set('Authorization', header)
      .send({
        content: 'Poll test',
        poll: { options: ['Only one'] },
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/2.*4/i);
  });

  test('POST /api/posts rejects more than 1 video in media array (400)', async () => {
    const { header } = makeAuthHeader();
    const res = await request(app)
      .post('/api/posts')
      .set('Authorization', header)
      .send({
        content: 'Two videos',
        media: [
          { url: 'https://cdn.example.com/v1.mp4', type: 'video' },
          { url: 'https://cdn.example.com/v2.mp4', type: 'video' },
        ],
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/1 video/i);
  });

  test('POST /api/posts/:id/vote atomically records a single vote (200)', async () => {
    const { userId, header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

    jest.spyOn(Post, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({
        _id: postId,
        poll: {
          options: [
            { text: 'React', votes: [] },
            { text: 'Vue', votes: [] },
          ],
          expiresAt: futureDate,
        },
      }),
    });

    const updateSpy = jest.spyOn(Post, 'findOneAndUpdate').mockReturnValue({
      select: jest.fn().mockResolvedValue({
        poll: {
          options: [
            { text: 'React', votes: [userId] },
            { text: 'Vue', votes: [] },
          ],
          expiresAt: futureDate,
        },
      }),
    });

    const res = await request(app)
      .post(`/api/posts/${postId}/vote`)
      .set('Authorization', header)
      .send({ optionIndex: 0 });

    expect(res.statusCode).toBe(200);
    expect(res.body.poll.options[0].votes).toContain(userId);
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: postId,
        'poll.options.votes': expect.objectContaining({ $ne: expect.any(mongoose.Types.ObjectId) }),
      }),
      expect.objectContaining({
        $addToSet: expect.objectContaining({
          'poll.options.0.votes': expect.any(mongoose.Types.ObjectId),
        }),
      }),
      { new: true }
    );
  });

  test('POST /api/posts/:id/vote rejects voting on an expired poll (400)', async () => {
    const { header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();
    const pastDate = new Date(Date.now() - 60 * 1000);

    jest.spyOn(Post, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({
        _id: postId,
        poll: {
          options: [
            { text: 'A', votes: [] },
            { text: 'B', votes: [] },
          ],
          expiresAt: pastDate,
        },
      }),
    });

    const res = await request(app)
      .post(`/api/posts/${postId}/vote`)
      .set('Authorization', header)
      .send({ optionIndex: 0 });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/kết thúc/i);
  });

  test('POST /api/posts/:id/vote rejects duplicate vote atomically (400)', async () => {
    const { header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);

    jest.spyOn(Post, 'findById').mockReturnValue({
      select: jest.fn().mockResolvedValue({
        _id: postId,
        poll: {
          options: [
            { text: 'A', votes: [] },
            { text: 'B', votes: [] },
          ],
          expiresAt: futureDate,
        },
      }),
    });
    jest.spyOn(Post, 'findOneAndUpdate').mockReturnValue({
      select: jest.fn().mockResolvedValue(null),
    });

    const res = await request(app)
      .post(`/api/posts/${postId}/vote`)
      .set('Authorization', header)
      .send({ optionIndex: 1 });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/đã tham gia/i);
  });

  test('POST /api/posts rejects invalid replyPolicy (400)', async () => {
    const { header } = makeAuthHeader();
    const res = await request(app)
      .post('/api/posts')
      .set('Authorization', header)
      .send({ content: 'Hello', replyPolicy: 'vip_only' });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/replyPolicy/i);
  });

  test('POST /api/comments/post/:postId returns 403 when replyPolicy is nobody (Task 8.2)', async () => {
    const { header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();
    const authorId = new mongoose.Types.ObjectId();

    jest.spyOn(Post, 'findById').mockResolvedValue({
      _id: postId,
      user: authorId,
      replyPolicy: 'nobody',
    });
    jest.spyOn(User, 'exists').mockResolvedValue(null);

    const res = await request(app)
      .post(`/api/comments/post/${postId}`)
      .set('Authorization', header)
      .send({ content: 'Thử bình luận' });

    expect(res.statusCode).toBe(403);
    expect(res.body.error).toMatch(/tắt tính năng bình luận/i);
  });

  test('POST /api/comments/post/:postId returns 403 when replyPolicy is followers and user does not follow (Task 8.2)', async () => {
    const { header } = makeAuthHeader();
    const postId = new mongoose.Types.ObjectId().toString();
    const authorId = new mongoose.Types.ObjectId();

    jest.spyOn(Post, 'findById').mockResolvedValue({
      _id: postId,
      user: authorId,
      replyPolicy: 'followers',
    });
    jest.spyOn(User, 'exists').mockResolvedValue(null);

    const res = await request(app)
      .post(`/api/comments/post/${postId}`)
      .set('Authorization', header)
      .send({ content: 'Thử bình luận' });

    expect(res.statusCode).toBe(403);
    expect(res.body.error).toMatch(/người theo dõi/i);
  });

  test('GET /api/search?q=leb&type=all returns partial-match users, posts, and hashtags (Task 9.1)', async () => {
    const { header } = makeAuthHeader();

    jest.spyOn(User, 'findById').mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({ blockedUsers: [], blockedBy: [] }),
      }),
    });
    jest.spyOn(User, 'find').mockReturnValue({
      select: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest
              .fn()
              .mockResolvedValue([
                { _id: new mongoose.Types.ObjectId(), username: 'lebao2612', fullname: 'Lê Bảo' },
              ]),
          }),
        }),
      }),
    });
    jest.spyOn(Post, 'find').mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            skip: jest.fn().mockReturnValue({
              limit: jest.fn().mockReturnValue({
                lean: jest
                  .fn()
                  .mockResolvedValue([
                    {
                      _id: new mongoose.Types.ObjectId(),
                      content: 'Hello #lebao',
                      privacy: 'public',
                    },
                  ]),
              }),
            }),
          }),
        }),
      }),
    });
    jest.spyOn(Post, 'aggregate').mockResolvedValue([{ tag: 'lebao', count: 3 }]);

    const res = await request(app).get('/api/search?q=leb&type=all').set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.users).toHaveLength(1);
    expect(res.body.data.posts).toHaveLength(1);
    expect(res.body.data.hashtags).toEqual([{ tag: 'lebao', count: 3 }]);
  });
});
