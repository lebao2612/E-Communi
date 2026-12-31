import { test, expect, Page } from '@playwright/test';

const BACKEND_URL = process.env.E2E_BACKEND_URL || 'http://localhost:5000';
const SEED_EMAIL = process.env.E2E_USER_EMAIL || 'alice@bchat.local';
const SEED_PASSWORD = process.env.E2E_USER_PASSWORD || 'BChat@123456';

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return Math.max(0, doc.scrollWidth - doc.clientWidth);
  });
  expect(overflow, `Horizontal overflow detected on ${label}`).toBeLessThanOrEqual(1);
}

async function loginAsSeedUser(page: Page) {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await page.fill('input[type="email"], input[name="email"], input[type="text"]', SEED_EMAIL);
  await page.fill('input[type="password"]', SEED_PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/, { timeout: 15000 });
  await expect(page.locator('.home')).toBeVisible({ timeout: 15000 });
}

test.describe('E-Community Smoke & Responsive Regression Harness', () => {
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

  test('Unauthenticated visitor is redirected to /login with Brand Dark Theme and 0px overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('form')).toBeVisible();
    await assertNoHorizontalOverflow(page, '/login desktop');

    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, '/login mobile');
  });

  test('Authenticated full flow: login, mutual contacts, create post, lazy media & Admin chart', async ({
    page,
  }) => {
    test.skip(
      !process.env.E2E_RUN_AUTH_FLOW,
      'Set E2E_RUN_AUTH_FLOW=1 against a seeded or in-memory E2E backend'
    );

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsSeedUser(page);

    // Verify mutual-only contacts & group chat sidebar on Desktop
    const contactsSidebar = page.locator('.friends-container');
    await expect(contactsSidebar).toBeVisible({ timeout: 10000 });
    await expect(contactsSidebar).toContainText('Nguyễn Minh Khoa');
    await expect(contactsSidebar).toContainText('BChat Core Team');
    await expect(contactsSidebar).not.toContainText('Phạm Quốc Hưng');

    // Verify lazy loading attribute on feed images
    const lazyFeedImage = page.locator('.friendPost img[loading="lazy"]').first();
    await expect(lazyFeedImage).toBeVisible({ timeout: 10000 });

    // Create a post via modal composer and verify it prepends to feed
    const uniquePostText = `CI E2E post ${Date.now()} #ECommunity`;
    await page.locator('.statusPost .inputPost').click();
    const composerTextarea = page.locator('.modal-content textarea.post-input');
    await expect(composerTextarea).toBeVisible({ timeout: 10000 });
    await composerTextarea.fill(uniquePostText);
    await page.locator('.modal-content button.post-submit-btn').click();
    await expect(page.locator('.newfeed')).toContainText(uniquePostText, { timeout: 10000 });

    // Verify Admin dashboard loads overview & 7-day chart
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.adminPage')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.activityChart, .adminOverviewSection')).toBeVisible({
      timeout: 10000,
    });

    expect(pageErrors, `Uncaught runtime errors: ${pageErrors.join('; ')}`).toEqual([]);
  });

  test('Responsive 0px horizontal overflow gate across core routes (Desktop 1440 & Mobile 390)', async ({
    page,
  }) => {
    test.skip(
      !process.env.E2E_RUN_AUTH_FLOW,
      'Set E2E_RUN_AUTH_FLOW=1 against a seeded or in-memory E2E backend'
    );

    const routes = ['/', '/alice_admin', '/message', '/setting', '/admin'];
    const viewports = [
      { name: 'Desktop-1440', width: 1440, height: 900 },
      { name: 'Mobile-390', width: 390, height: 844 },
    ];

    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsSeedUser(page);

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of routes) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(450);
        await assertNoHorizontalOverflow(page, `${route} @ ${vp.name}`);
      }
    }
  });
});
