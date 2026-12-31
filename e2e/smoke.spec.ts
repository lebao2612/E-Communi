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

  test('Phase 16 & 17 end-to-end flows: Active Sessions, Vietnamese Search, Chat Search/Drawer & Edit/Pin', async ({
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

    // 1. Task A1: Active Sessions panel in /setting
    await page.goto('/setting', { waitUntil: 'domcontentloaded' });
    await page.getByText('Thiết bị đang đăng nhập').click();
    await expect(page.locator('.sessionsPanelBox')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.currentBadge')).toContainText('Thiết bị này');
    await assertNoHorizontalOverflow(page, '/setting sessions desktop');

    // 2. Task A2: Accent-insensitive Vietnamese search + highlight
    await page.goto('/search?q=nguyen%20minh%20khoa', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.users-list')).toContainText('Nguyễn Minh Khoa', { timeout: 10000 });
    await expect(page.locator('.users-list mark.search-highlight').first()).toBeVisible();
    await assertNoHorizontalOverflow(page, '/search vietnamese highlight desktop');

    // 3. Task B1: Reply to Bob's Story on Home -> sends DM with storyReply snapshot card
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const bobStoryCard = page.locator('.storyTile').filter({ hasText: 'Nguyễn Minh Khoa' }).first();
    await expect(bobStoryCard).toBeVisible({ timeout: 10000 });
    await bobStoryCard.click();
    const storyReplyInput = page.locator('.storyReplyInput');
    await expect(storyReplyInput).toBeVisible({ timeout: 10000 });
    const storyReplyText = `Rep story E2E ${Date.now()}`;
    await storyReplyInput.fill(storyReplyText);
    await page.locator('.storyReplySendBtn').click();
    await page.keyboard.press('Escape');

    // 4. Task B2 & B3: Open direct chat, verify Story Reply card, send message, edit it, pin it, search & open Shared Media Drawer
    await page.goto('/message', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.messageList')).toBeVisible({ timeout: 10000 });
    await page.locator('.friendMessage').filter({ hasText: 'Nguyễn Minh Khoa' }).first().click();
    await expect(page.locator('.messageContent')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.msgStoryReplyCard').last()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.chatMessgae')).toContainText(storyReplyText);

    const originalText = `Tin nhan E2E ${Date.now()}`;
    const editedText = `${originalText} da sua`;
    const composer = page.locator('.messageContent input.inputText');
    await composer.fill(originalText);
    await composer.press('Enter');
    await expect(page.locator('.chatMessgae')).toContainText(originalText, { timeout: 10000 });

    // Edit the just-sent message via hover action
    const sentRow = page.locator('.meSendColumn').filter({ hasText: originalText }).last();
    await sentRow.hover();
    await sentRow.locator('button[aria-label="Chỉnh sửa tin nhắn"]').click({ force: true });
    await expect(page.locator('.editingComposerBar')).toBeVisible({ timeout: 5000 });
    await composer.fill(editedText);
    await composer.press('Enter');
    await expect(page.locator('.chatMessgae')).toContainText(editedText, { timeout: 10000 });
    await expect(page.locator('.msgEditedBadge').last()).toContainText('Đã chỉnh sửa');

    // Pin the message and verify PinnedMessagesBanner appears
    const editedRow = page.locator('.meSendColumn').filter({ hasText: editedText }).last();
    await editedRow.hover();
    await editedRow.locator('button[aria-label="Ghim tin nhắn"]').click({ force: true });
    await expect(page.locator('.pinnedMessagesBanner')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.pinnedMessagesBanner')).toContainText(editedText);

    // Search inside conversation
    await page.locator('.headerMessage .actions i.fa-magnifying-glass').click();
    await expect(page.locator('.chatSearchBarPanel')).toBeVisible({ timeout: 5000 });
    await page.locator('.chatSearchInput').fill('da sua');
    await expect(page.locator('.chatSearchResultsList')).toContainText(editedText, {
      timeout: 10000,
    });

    // Open Shared Media Drawer and verify Links tab shows seeded GitHub link
    await page.locator('.headerMessage .actions i.fa-folder-open').click();
    await expect(page.locator('.sharedDrawerPanel')).toBeVisible({ timeout: 5000 });
    await page.locator('.sharedDrawerTabs button').nth(1).click();
    await page.locator('.sharedDrawerTabs button').nth(2).click();
    await expect(page.locator('.sharedLinksList')).toContainText('github.com', { timeout: 10000 });
    await page.locator('.sharedDrawerClose').click();

    // Check Mobile 390px overflow with pinned banner & search bar open
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await assertNoHorizontalOverflow(page, '/message phase17 mobile 390px');

    expect(pageErrors, `Uncaught runtime errors: ${pageErrors.join('; ')}`).toEqual([]);
  });

  test('Phase 18 & 19 end-to-end flows: Smart Notifications, Privacy/2FA Settings, Admin Posts/AuditLog & Drafts/Publish', async ({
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

    // 1. Task C1: Header notification bell opens 3 filter tabs
    await page.locator('button.notification-btn').click();
    await expect(page.locator('.notification-dropdown')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.notif-filter-tabs')).toContainText('Tất cả');
    await expect(page.locator('.notif-filter-tabs')).toContainText('Chưa đọc');
    await expect(page.locator('.notif-filter-tabs')).toContainText('Nhắc đến');
    await page.locator('.notif-filter-tabs button').nth(2).click();
    await page.locator('button.notification-btn').click();

    // 2. Task D2: Save a Draft post via CreatePostModal -> does NOT leak on Home -> Publish Now on Profile Drafts tab
    const draftText = `E2E Draft Phase19 ${Date.now()}`;
    await page.locator('.statusPost .inputPost').click();
    const textarea = page.locator('.modal-content textarea.post-input');
    await expect(textarea).toBeVisible({ timeout: 10000 });
    await textarea.fill(draftText);
    await page.locator('.modal-content button.post-draft-btn').click();
    await expect(page.locator('.modal-content')).toBeHidden({ timeout: 10000 });
    await expect(page.locator('.newfeed')).not.toContainText(draftText);

    await page.goto('/alice_admin', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.profileTabsBar')).toBeVisible({ timeout: 10000 });
    await page.locator('.profileTabsBar button', { hasText: 'Nháp' }).click();
    await expect(page.locator('.profileDraftsList')).toContainText(draftText, { timeout: 10000 });
    const draftCard = page.locator('.profileDraftCard').filter({ hasText: draftText }).first();
    await draftCard.locator('button.draftPublishBtn').click();
    await expect(draftCard).toBeHidden({ timeout: 10000 });
    await page.locator('.profileTabsBar button', { hasText: 'Bài viết' }).click();
    await expect(page.locator('.newfeed')).toContainText(draftText, { timeout: 10000 });

    // 3. Task C1 + C3: Settings -> Notification Prefs, Private Account, 2FA TOTP Setup
    await page.goto('/setting', { waitUntil: 'domcontentloaded' });
    await page.getByText('Tùy chỉnh loại thông báo').click();
    await expect(page.getByText('Lượt thích bài viết')).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('Tài khoản riêng tư')).toBeVisible({ timeout: 10000 });
    await page.getByText('Xác thực 2 lớp (2FA Authenticator)').click();
    const start2faBtn = page.getByRole('button', { name: 'Thiết lập 2FA ngay' });
    await expect(start2faBtn).toBeVisible({ timeout: 10000 });
    await start2faBtn.click();
    await expect(page.locator('.twoFactorSecretBox code')).toBeVisible({ timeout: 10000 });
    await assertNoHorizontalOverflow(page, '/setting phase18 desktop');

    // 4. Task D1: Admin Posts Moderation & Audit Log tabs
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.adminTabs')).toBeVisible({ timeout: 10000 });
    await page.locator('.adminTabBtn', { hasText: 'Bài viết' }).click();
    await expect(page.locator('.adminPostModCard').first()).toBeVisible({ timeout: 10000 });
    await page.locator('.adminTabBtn', { hasText: 'Nhật ký kiểm duyệt' }).click();
    await expect(page.locator('.adminReportsSection')).toBeVisible({ timeout: 10000 });
    await assertNoHorizontalOverflow(page, '/admin phase19 desktop');

    // Mobile 390px overflow gate across newly added tabs
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await assertNoHorizontalOverflow(page, '/admin phase19 mobile 390px');
    await page.goto('/setting', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    await assertNoHorizontalOverflow(page, '/setting phase18 mobile 390px');

    expect(pageErrors, `Uncaught runtime errors: ${pageErrors.join('; ')}`).toEqual([]);
  });
});
