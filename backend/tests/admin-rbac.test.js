process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-123456';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Report = require('../models/Report');

const makeAuthHeader = (userId = new mongoose.Types.ObjectId().toString()) => {
  const token = jwt.sign({ userId }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });
  return { userId, header: `Bearer ${token}` };
};

const mockAdminRole = (role = 'admin', isSuspended = false) => {
  jest.spyOn(User, 'findById').mockReturnValueOnce({
    select: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue({ role, isSuspended }),
    }),
  });
};

describe('Admin Moderation Dashboard RBAC (Task 11.2)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('GET /api/admin/stats rejects non-admin users with 403', async () => {
    const { header } = makeAuthHeader();
    mockAdminRole('user', false);

    const res = await request(app).get('/api/admin/stats').set('Authorization', header);

    expect(res.statusCode).toBe(403);
    expect(res.body.error).toMatch(/quyền truy cập/i);
  });

  test('GET /api/admin/stats returns overview KPIs and 7-day activity for admin (200)', async () => {
    const { header } = makeAuthHeader();
    mockAdminRole('admin', false);

    jest.spyOn(User, 'countDocuments').mockResolvedValue(12);
    jest.spyOn(Post, 'countDocuments').mockResolvedValue(45);
    jest.spyOn(Comment, 'countDocuments').mockResolvedValue(80);
    jest.spyOn(Message, 'countDocuments').mockResolvedValue(200);
    jest.spyOn(Report, 'countDocuments').mockResolvedValue(3);
    jest.spyOn(User, 'aggregate').mockResolvedValue([]);
    jest.spyOn(Post, 'aggregate').mockResolvedValue([]);

    const res = await request(app).get('/api/admin/stats').set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.overview.totalUsers).toBe(12);
    expect(res.body.overview.pendingReports).toBe(3);
    expect(res.body.dailyActivity).toHaveLength(7);
  });

  test('PATCH /api/admin/users/:id/verify toggles verified badge for admin (200)', async () => {
    const { header } = makeAuthHeader();
    const targetId = new mongoose.Types.ObjectId();

    mockAdminRole('admin', false);
    const mockTarget = {
      _id: targetId,
      username: 'creator_pro',
      isVerifiedBadge: false,
      save: jest.fn().mockResolvedValue(true),
    };
    jest.spyOn(User, 'findById').mockReturnValueOnce({
      select: jest.fn().mockResolvedValue(mockTarget),
    });

    const res = await request(app)
      .patch(`/api/admin/users/${targetId}/verify`)
      .set('Authorization', header);

    expect(res.statusCode).toBe(200);
    expect(res.body.user.isVerifiedBadge).toBe(true);
    expect(mockTarget.save).toHaveBeenCalled();
  });

  test('PATCH /api/admin/users/:id/suspend blocks self-suspension (400) and suspending another admin (403)', async () => {
    const { userId, header } = makeAuthHeader();
    mockAdminRole('admin', false);

    const selfRes = await request(app)
      .patch(`/api/admin/users/${userId}/suspend`)
      .set('Authorization', header);
    expect(selfRes.statusCode).toBe(400);

    const otherAdminId = new mongoose.Types.ObjectId();
    mockAdminRole('admin', false);
    jest.spyOn(User, 'findById').mockReturnValueOnce({
      select: jest
        .fn()
        .mockResolvedValue({
          _id: otherAdminId,
          username: 'boss',
          role: 'admin',
          isSuspended: false,
        }),
    });

    const otherAdminRes = await request(app)
      .patch(`/api/admin/users/${otherAdminId}/suspend`)
      .set('Authorization', header);
    expect(otherAdminRes.statusCode).toBe(403);
  });

  test('PATCH /api/admin/reports/:id deletes reported post and marks report resolved (200)', async () => {
    const { header } = makeAuthHeader();
    const reportId = new mongoose.Types.ObjectId();
    const postId = new mongoose.Types.ObjectId();

    mockAdminRole('admin', false);
    const mockReport = {
      _id: reportId,
      targetType: 'post',
      targetId: postId,
      status: 'pending',
      save: jest.fn().mockResolvedValue(true),
    };
    jest.spyOn(Report, 'findById').mockResolvedValue(mockReport);
    const delPostSpy = jest.spyOn(Post, 'findByIdAndDelete').mockResolvedValue({ _id: postId });
    const delCommentsSpy = jest.spyOn(Comment, 'deleteMany').mockResolvedValue({ deletedCount: 2 });
    const delNotifSpy = jest
      .spyOn(Notification, 'deleteMany')
      .mockResolvedValue({ deletedCount: 1 });

    const res = await request(app)
      .patch(`/api/admin/reports/${reportId}`)
      .set('Authorization', header)
      .send({ action: 'delete_post' });

    expect(res.statusCode).toBe(200);
    expect(mockReport.status).toBe('resolved');
    expect(delPostSpy).toHaveBeenCalledWith(postId);
    expect(delCommentsSpy).toHaveBeenCalledWith({ postId });
    expect(delNotifSpy).toHaveBeenCalledWith({ post: postId });
  });
});
