import { expect, test, type Page } from '@playwright/test';

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `Horizontal overflow detected at ${label}`).toBeLessThanOrEqual(innerWidth);
}

async function assertMinTapHeight(page: Page, selectorOrRole: ReturnType<Page['locator']>, label: string) {
  const count = await selectorOrRole.count();
  expect(count, `Expected at least 1 control for ${label}`).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const box = await selectorOrRole.nth(i).boundingBox();
    expect(box, `Missing bounding box for ${label}[${i}]`).not.toBeNull();
    expect(box!.height, `${label}[${i}] height ${box!.height}px < 48px`).toBeGreaterThanOrEqual(48);
  }
}

test.describe('Flow B — Mobile Viewport & Layout Integrity (390×844)', () => {
  test('zero horizontal overflow and >= 48px tap targets across all 3 screens', async ({
    page,
    context,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 28.6139, longitude: 77.209 });
    await page.route('https://*.tile.openstreetmap.org/**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG_BUFFER });
    });

    await page.goto('/');

    // Screen 1
    await assertNoHorizontalOverflow(page, 'Screen 1 (default)');
    await assertMinTapHeight(page, page.getByRole('button', { name: /Report Dead Charger/i }), 'FAB');

    // Open Screen 2
    await page.getByRole('button', { name: /Report Dead Charger/i }).click();
    await assertNoHorizontalOverflow(page, 'Screen 2 (default)');
    await assertMinTapHeight(page, page.getByRole('button', { name: 'Tata Power EZ Charge' }), 'CPO chip');
    await assertMinTapHeight(page, page.getByRole('button', { name: "Gun Won't Lock" }), 'Reason chip');
    await assertMinTapHeight(page, page.getByRole('button', { name: /Take Photo/i }), 'Take Photo');
    await assertMinTapHeight(page, page.getByRole('button', { name: /^Upload$/i }), 'Upload');
    await assertMinTapHeight(page, page.getByRole('button', { name: /Submit Report/i }), 'Submit Report');

    // Open vehicle picker
    await page.getByRole('button', { name: /Select EV model|Vehicle Model/i }).click();
    await assertNoHorizontalOverflow(page, 'Screen 2 (vehicle picker open)');
    await page.getByRole('option', { name: 'Hyundai Ioniq 5' }).click();

    // Fill & attach photo
    await page.getByLabel(/Station Name/i).fill('Connaught Place EV Station');
    await page.getByRole('button', { name: 'ChargeZone', exact: true }).click();
    await page.getByRole('button', { name: 'Closed', exact: true }).click();
    await page.locator('input[type="file"]:not([capture])').setInputFiles({
      name: 'cp-ev.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByAltText(/Attached charger photo preview/i)).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Screen 2 (photo preview attached)');

    // Submit -> Screen 3
    await page.getByRole('button', { name: /Submit Report/i }).click();
    await expect(page.locator('canvas[width="1080"][height="1350"]')).toBeVisible();
    await assertNoHorizontalOverflow(page, 'Screen 3 (Share Card rendered)');
    await assertMinTapHeight(page, page.getByRole('link', { name: /Post to X/i }), 'Post to X');
    await assertMinTapHeight(page, page.getByRole('button', { name: /Share \/ Download Card/i }), 'Share / Download Card');
    await assertMinTapHeight(page, page.getByRole('button', { name: /Back to Map & Feed/i }), 'Back to Map & Feed');

    // Back to Screen 1 with feed card present
    await page.getByRole('button', { name: /Back to Map & Feed/i }).click();
    await assertNoHorizontalOverflow(page, 'Screen 1 (feed populated)');
    await assertMinTapHeight(page, page.getByRole('button', { name: /It's Working Now/i }).first(), "It's Working Now");

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
