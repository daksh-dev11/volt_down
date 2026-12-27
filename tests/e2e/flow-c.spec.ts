import { expect, test } from '@playwright/test';

const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('Flow C — PWA Manifest, Icons, Service Worker & Offline Queue', () => {
  test('serves valid manifest & icons, registers active SW, and submits offline report', async ({
    page,
    context,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 12.9716, longitude: 77.5946 });
    await page.route('https://*.tile.openstreetmap.org/**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'image/png', body: TINY_PNG_BUFFER });
    });

    await page.goto('/');

    // Wait for Workbox SW registration and control
    const swActive = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return false;
      const reg = await navigator.serviceWorker.ready;
      return Boolean(reg.active);
    });
    expect(swActive).toBe(true);

    // Reload once so SW controls the page
    await page.reload();
    const isControlled = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    expect(isControlled).toBe(true);

    // Validate Web App Manifest
    const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
    expect(manifestHref).toBeTruthy();
    const manifestResp = await page.request.get(manifestHref!);
    expect(manifestResp.status()).toBe(200);
    const manifest = (await manifestResp.json()) as {
      name?: string;
      short_name?: string;
      start_url?: string;
      display?: string;
      theme_color?: string;
      background_color?: string;
      icons?: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
    };

    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBeTruthy();
    expect(manifest.background_color).toBeTruthy();

    const icons = manifest.icons ?? [];
    expect(icons.some((i) => i.sizes === '192x192' && i.type === 'image/png')).toBe(true);
    expect(icons.some((i) => i.sizes === '512x512' && i.type === 'image/png')).toBe(true);
    expect(icons.some((i) => i.sizes === '512x512' && (i.purpose ?? '').includes('maskable'))).toBe(
      true,
    );

    for (const icon of icons) {
      const iconUrl = new URL(icon.src, 'http://127.0.0.1:4173/').toString();
      const resp = await page.request.get(iconUrl);
      expect(resp.status(), `Icon ${icon.src} failed to load`).toBe(200);
      expect(resp.headers()['content-type']).toContain('image/png');
    }

    // Go offline and verify app shell + queued offline submission
    await context.setOffline(true);
    await page.reload();

    await page.getByRole('button', { name: /Report Dead Charger/i }).click();
    await page.getByLabel(/Station Name/i).fill('MG Road Metro Charger');
    await page.getByRole('button', { name: 'Ather Grid', exact: true }).click();
    await page.getByRole('button', { name: 'App / Payment Failed', exact: true }).click();
    await page.getByRole('button', { name: /Select EV model|Vehicle Model/i }).click();
    await page.getByRole('option', { name: 'BYD Atto 3' }).click();
    await page.getByRole('button', { name: /Submit Report/i }).click();

    await expect(page.getByText('Saved offline — will sync automatically')).toBeVisible();
    await expect(page.locator('canvas[width="1080"][height="1350"]')).toBeVisible();

    await context.setOffline(false);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
