process.env.ACCESS_TOKEN_SECRET = 'group1-access-secret-123456';
process.env.REFRESH_TOKEN_SECRET = 'group1-refresh-secret-123456';

const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../app');
const {
  extractCloudinaryAsset,
  destroyCloudinaryUrls,
} = require('../services/cloudinaryCleanupService');
const {
  markUserSuspended,
  markUserActive,
  clearSuspensionCache,
  isUserSuspended,
} = require('../services/suspensionGuard');

describe('Phase 15 Group 1 — Production Hardening & Cleanup', () => {
  afterEach(() => {
    clearSuspensionCache();
  });

  test('extractCloudinaryAsset parses image, video, raw URLs and ignores non-Cloudinary URLs', () => {
    expect(
      extractCloudinaryAsset(
        'https://res.cloudinary.com/demo/image/upload/v1712345678/e-community/posts/abc123.webp'
      )
    ).toEqual({
      publicId: 'e-community/posts/abc123',
      resourceType: 'image',
    });

    expect(
      extractCloudinaryAsset(
        'https://res.cloudinary.com/demo/video/upload/q_auto/v1712345678/e-community/posts/videos/clip_1.mp4'
      )
    ).toEqual({
      publicId: 'e-community/posts/videos/clip_1',
      resourceType: 'video',
    });

    expect(
      extractCloudinaryAsset(
        'https://res.cloudinary.com/demo/raw/upload/v1712345678/e-community/chat/report.pdf'
      )
    ).toEqual({
      publicId: 'e-community/chat/report.pdf',
      resourceType: 'raw',
    });

    expect(
      extractCloudinaryAsset('https://cdn-icons-png.flaticon.com/512/149/149071.png')
    ).toBeNull();
    expect(extractCloudinaryAsset('data:image/svg+xml;utf8,<svg/>')).toBeNull();
    expect(extractCloudinaryAsset('')).toBeNull();
    expect(extractCloudinaryAsset(null)).toBeNull();
  });

  test('destroyCloudinaryUrls safely no-ops in test environment without hitting external CDN', async () => {
    const result = await destroyCloudinaryUrls([
      'https://res.cloudinary.com/demo/image/upload/v1/e-community/sample.webp',
    ]);
    expect(result).toEqual({ attempted: 0, destroyed: 0 });
  });

  test('authMiddleware immediately rejects suspended user even with a valid Access Token', async () => {
    const userId = '507f1f77bcf86cd799439099';
    const validToken = jwt.sign({ userId }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: '15m' });

    markUserSuspended(userId);
    expect(await isUserSuspended(userId)).toBe(true);

    const blockedRes = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${validToken}`);

    expect(blockedRes.statusCode).toBe(403);
    expect(blockedRes.body.code).toBe('ACCOUNT_SUSPENDED');

    markUserActive(userId);
    expect(await isUserSuspended(userId)).toBe(false);
  });
});
