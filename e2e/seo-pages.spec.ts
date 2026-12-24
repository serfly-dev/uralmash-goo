import { expect, test } from '@playwright/test';

const origin = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';
const groups = ['shchekovye-drobilki', 'grokhoty', 'kontsentratsionnye-stoly', 'lentochnye-konveyery'];
const article = '/articles/vybor-shchekovoy-drobilki';

test.beforeEach(async ({ context }) => {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname)) throw new Error('Use an isolated local catalog.');
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ? route.continue() : route.abort();
  });
});

test('public navigation and FAQ are available without client JavaScript', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 375, height: 812 } });
  try {
    await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    await page.goto(origin + '/catalog');
    await expect(page.locator('.catalog-page__groups')).toHaveCount(0);
    await expect(page.locator('#catalog-filters input[type="checkbox"]').first()).toHaveCount(1);
    for (const path of ['/', '/articles', article, ...groups.map(slug => '/catalog/' + slug)]) {
      const response = await page.goto(origin + path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('h1')).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      if (path.startsWith('/catalog/')) {
        await expect(page.locator('table tbody tr').first()).toBeVisible();
        const item = page.locator('main details').first();
        await item.locator('summary').press('Enter');
        await expect(item.locator('p').first()).toBeVisible();
      }
    }
  } finally { await page.close(); }
});

test('sitemap, article data and draft visibility agree on the seeded catalog', async ({ page, request }) => {
  const sitemap = await (await request.get(origin + '/sitemap.xml')).text();
  for (const path of [article, ...groups.map(slug => '/catalog/' + slug)]) {
    expect(sitemap.split(path + '</loc>')).toHaveLength(2);
  }
  expect(sitemap).not.toContain('tonny-i-kubometry');
  const draft = await request.get(origin + '/articles/tonny-i-kubometry', { headers: { 'User-Agent': 'Googlebot' } });
  expect(draft.status()).toBe(404);
  await page.goto(origin + article);
  const items = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(items.map(text => JSON.parse(text)['@type'])).toContain('Article');
  await expect(page.locator('main a[href^="/catalog/product/"]').first()).toBeVisible();
});
