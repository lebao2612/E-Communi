process.env.ACCESS_TOKEN_SECRET = 'test-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'test-refresh-secret-123456';

const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../app');

const makeAuthHeader = (userId = new mongoose.Types.ObjectId().toString()) => {
  const token = jwt.sign({ userId }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });
  return { userId, header: `Bearer ${token}` };
};

describe('Health & Auth API Validation', () => {
  test('GET /health returns 200 OK with X-Request-Id correlation header', async () => {
    const res = await request(app).get('/health');
    expect(res.statusCode).toBe(200);
    expect(res.text).toBe('OK');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  test('GET /health/ready returns 503 degraded payload when MongoDB is disconnected', async () => {
    const res = await request(app).get('/health/ready');
    expect(res.statusCode).toBe(503);
    expect(res.body.status).toBe('degraded');
    expect(res.body.checks.mongodb.connected).toBe(false);
    expect(res.body.checks.redis.mode).toBe('memory');
  });

  test('POST /api/users/register rejects missing required fields with 400', async () => {
    const res = await request(app)
      .post('/api/users/register')
      .send({ username: 'tester' });

    expect(res.statusCode).toBe(400);
    expect(res.body.error || res.body.message).toBeTruthy();
  });

  test('PATCH /api/users/change-password requires authentication (401)', async () => {
    const res = await request(app)
      .patch('/api/users/change-password')
      .send({
        currentPassword: 'oldPassword',
        newPassword: 'newPassword123',
        confirmPassword: 'newPassword123',
      });

    expect(res.statusCode).toBe(401);
  });

  test('PATCH /api/users/change-password rejects mismatched confirmPassword (400)', async () => {
    const { header } = makeAuthHeader();
    const res = await request(app)
      .patch('/api/users/change-password')
      .set('Authorization', header)
      .send({
        currentPassword: 'oldPassword',
        newPassword: 'newPassword123',
        confirmPassword: 'differentPassword',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/không khớp/i);
  });

  test('PATCH /api/users/change-password rejects same newPassword as currentPassword (400)', async () => {
    const { header } = makeAuthHeader();
    const res = await request(app)
      .patch('/api/users/change-password')
      .set('Authorization', header)
      .send({
        currentPassword: 'samePassword123',
        newPassword: 'samePassword123',
        confirmPassword: 'samePassword123',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/không được trùng/i);
  });

  test('POST /api/users/verify-email rejects non-6-digit OTP (400)', async () => {
    const res = await request(app)
      .post('/api/users/verify-email')
      .send({ email: 'test@example.com', otp: '123' });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/6 chữ số/i);
  });

  test('GET /api/users/ requires authentication to prevent unauthenticated scraping (401)', async () => {
    const res = await request(app).get('/api/users/');
    expect(res.statusCode).toBe(401);
  });
});
