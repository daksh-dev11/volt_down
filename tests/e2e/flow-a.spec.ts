import { expect, test } from '@playwright/test';

// 1x1 valid PNG (68 bytes)
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('Flow A — Submit, Live Feed & Share Card', () => {
  test('submits report with photo, renders Share Card & X intent, updates feed & map, enforces 30s cooldown', async ({
    page,
    context,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 19.076, longitude: 72.8777 });

    await page.route('https://*.tile.openstreetmap.org/**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG_BUFFER });
    });

    await page.goto('/');

    // Screen 1: tap + Report Dead Charger FAB
    await page.getByRole('button', { name: /Report Dead Charger/i }).click();

    // Screen 2: fill form
    await page.getByLabel(/Station Name/i).fill('Tata Power Phoenix Mall');
    await page.getByRole('button', { name: 'Tata Power EZ Charge', exact: true }).click();
    await page.getByRole('button', { name: "Gun Won't Lock", exact: true }).click();
    await page.getByRole('button', { name: 'Screen Dead', exact: true }).click();

    // Pick EV model
    await page.getByRole('button', { name: /Select EV model|Vehicle Model/i }).click();
    await page.getByRole('option', { name: 'Tata Nexon EV' }).click();

    // Upload test photo
    const fileInput = page.locator('input[type="file"]:not([capture])');
    await fileInput.setInputFiles({
      name: 'charger-test.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUFFER,
    });
    await expect(page.getByAltText(/Attached charger photo preview/i)).toBeVisible();

    // Optional short note
    await page.getByLabel(/Short Note/i).fill('Bay 2 gun stuck and display blank.');

    // Submit optimistically
    await page.getByRole('button', { name: /^Submit Report$/i }).click();

    // Screen 3: instant Share Card rendered
    const canvas = page.locator('canvas[width="1080"][height="1350"]');
    await expect(canvas).toBeVisible();

    const shareImg = page.getByAltText(/CHARGER DOWN.*Tata Power Phoenix Mall/i);
    await expect(shareImg).toBeVisible();
    const imgSrc = await shareImg.getAttribute('src');
    expect(imgSrc).toMatch(/^data:image\/png;base64,/);

    // Check required metadata displayed on Screen 3
    await expect(page.getByText('CHARGER DOWN')).toBeVisible();
    await expect(page.getByText('Tata Power Phoenix Mall')).toBeVisible();
    await expect(page.getByText(/Tata Power EZ Charge/)).toBeVisible();
    await expect(page.getByText('Tata Nexon EV')).toBeVisible();
    await expect(page.getByText(/IST/)).toBeVisible();
    await expect(page.getByText(/Reported via VoltDown/i)).toBeVisible();

    // Post to X href verification
    const postToX = page.getByRole('link', { name: /Post to X/i });
    await expect(postToX).toBeVisible();
    const href = await postToX.getAttribute('href');
    expect(href).toBeTruthy();
    expect(href?.startsWith('https://twitter.com/intent/tweet?text=')).toBe(true);
    const decodedTweet = decodeURIComponent(href!.replace('https://twitter.com/intent/tweet?text=', ''));
    expect(decodedTweet).toContain('@TataPowerEZ');
    expect(decodedTweet).toContain('Tata Power Phoenix Mall');

    // Share / Download Card triggers download fallback cleanly
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Share \/ Download Card/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^voltdown-tata-power-phoenix-mall-.*\.png$/);

    // Back to Map & Feed
    await page.getByRole('button', { name: /Back to Map & Feed/i }).click();

    // Live feed shows new report at top + Leaflet marker present
    await expect(page.getByText('Tata Power Phoenix Mall').first()).toBeVisible();
    await expect(page.getByText(/Last reported \d+ mins? ago/i).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /It's Working Now/i }).first()).toBeVisible();
    await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible();

    // Second submit within 30s must be blocked by cooldown
    await page.getByRole('button', { name: /Report Dead Charger/i }).click();
    await page.getByLabel(/Station Name/i).fill('Statiq Second Station');
    await page.getByRole('button', { name: 'Statiq', exact: true }).click();
    await page.getByRole('button', { name: 'Power Outage', exact: true }).click();
    await page.getByRole('button', { name: /Submit Report/i }).click();

    await expect(page.getByText(/Please wait \d+s before submitting another report/i)).toBeVisible();
    await expect(page.locator('canvas[width="1080"][height="1350"]')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
