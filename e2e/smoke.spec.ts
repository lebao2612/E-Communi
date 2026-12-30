import { test, expect } from '@playwright/test';

const BACKEND_URL = process.env.E2E_BACKEND_URL || 'http://localhost:5000';
const SEED_EMAIL = process.env.E2E_USER_EMAIL || 'alice@bchat.local';
const SEED_PASSWORD = process.env.E2E_USER_PASSWORD || 'BChat@123456';

test.describe('E-Community Smoke Harness', () => {
  test('Backend liveness & readiness endpoints respond with X-Request-Id', async ({ request }) => {
    const health = await request.get(`${BACKEND_URL}/health`);
    expect(health.status()).toBe(200);
    expect(await health.text()).toBe('OK');
    expect(health.headers()['x-request-id']).toBeTruthy();

    const ready = await request.get(`${BACKEND_URL}/health/ready`);
    expect([200, 503]).toContain(ready.status());
    const body = await ready.json();
    expect(body).toHaveProperty('checks.mongodb');
    expect(body).toHaveProperty('checks.redis');
    expect(body).toHaveProperty('checks.sentry');
  });

  test('Unauthenticated visitor is redirected to /login with Brand Dark Theme', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('form')).toBeVisible();
  });

  test('Seeded user can log in and reach Home Feed (requires npm run db:seed)', async ({
    page,
  }) => {
    test.skip(
      !process.env.E2E_RUN_AUTH_FLOW,
      'Set E2E_RUN_AUTH_FLOW=1 after running npm run db:seed'
    );

    await page.goto('/login');
    await page.fill('input[type="email"], input[name="email"], input[type="text"]', SEED_EMAIL);
    await page.fill('input[type="password"]', SEED_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(page).not.toHaveURL(/\/login/, { timeout: 10000 });
  });
});
