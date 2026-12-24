import { expect, test, type Page } from '@playwright/test';

const productSlug = 'drobilka-shchekovaya-shchds-150x250';
const productPath = `/catalog/product/${productSlug}/default`;
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';

test.use({ serviceWorkers: 'block' });

async function openProduct(page: Page, status: number) {
  const base = new URL(baseURL);
  if (!['http:', 'https:'].includes(base.protocol) || !localHosts.has(base.hostname)) {
    throw new Error('PLAYWRIGHT_BASE_URL must point to a local test server.');
  }
  const requests: Record<string, unknown>[] = [];
  await page.context().route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/callback') {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' } });
      if (request.method() !== 'POST') return route.abort();
      requests.push(request.postDataJSON());
      return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status === 201 ? { id: 1, status: 'Новая' } : { error: 'Ошибка тестового сервера' }), headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.hostname === 'mc.yandex.ru' && url.pathname === '/metrika/tag.js') {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* test stub */' });
    }
    if (!localHosts.has(url.hostname) || !['http:', 'https:'].includes(url.protocol) || !['GET', 'HEAD'].includes(request.method())) {
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(new URL(productPath, baseURL).toString());
  await expect(page.getByRole('heading', { name: /ЩДС 150/i, level: 1 })).toBeVisible();
  return requests;
}

async function submitRequest(page: Page) {
  await page.getByRole('button', { name: 'Уточнить наличие' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('input[name="name"]').fill('Тест');
  await dialog.locator('input[name="phone"]').fill('9991234567');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Отправить заявку' }).click();
}

async function goalCalls(page: Page) {
  return page.evaluate(() => {
    const ym = (window as Window & { ym?: { a?: unknown[][] } }).ym;
    return (ym?.a || []).filter((call) => call[0] === 115195230 && call[1] === 'reachGoal' && call[2] === 'request_success');
  });
}

test('successful product request sends one goal after analytics consent', async ({ page }) => {
  const requests = await openProduct(page, 201);
  await page.getByRole('button', { name: 'Согласен', exact: true }).click();
  await expect(page.locator('script[src*="mc.yandex.ru/metrika/tag.js"]')).toHaveCount(1);
  await submitRequest(page);
  await expect(page.getByRole('status')).toContainText('Данные сохранены');
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ intent: 'purchase', productSlug, variantSlug: 'default', sourcePath: productPath, consent: true });
  await expect.poll(() => goalCalls(page)).toHaveLength(1);
});

test('rejecting analytics keeps the script unloaded and successful request has no goal', async ({ page }) => {
  const requests = await openProduct(page, 201);
  await page.getByRole('button', { name: 'Отказаться', exact: true }).click();
  await expect(page.locator('script[src*="mc.yandex.ru/metrika/tag.js"]')).toHaveCount(0);
  await submitRequest(page);
  await expect(page.getByRole('status')).toContainText('Данные сохранены');
  expect(requests).toHaveLength(1);
  expect(await goalCalls(page)).toHaveLength(0);
  await expect(page.locator('script[src*="mc.yandex.ru/metrika/tag.js"]')).toHaveCount(0);
});

test('failed product request does not send an analytics goal', async ({ page }) => {
  const requests = await openProduct(page, 503);
  await page.getByRole('button', { name: 'Согласен', exact: true }).click();
  await expect(page.locator('script[src*="mc.yandex.ru/metrika/tag.js"]')).toHaveCount(1);
  await submitRequest(page);
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Ошибка тестового сервера');
  expect(requests).toHaveLength(1);
  expect(await goalCalls(page)).toHaveLength(0);
});


test('cookie settings page persists analytics choice and can revoke it', async ({ page }) => {
  await page.context().route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'mc.yandex.ru' && url.pathname === '/metrika/tag.js') {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* test stub */' });
    }
    if (localHosts.has(url.hostname)) return route.continue();
    return route.abort();
  });
  await page.goto(new URL('/cookie-settings', baseURL).toString());
  const toggle = page.getByRole('checkbox', { name: 'Разрешить аналитические cookie' });
  const save = page.getByRole('button', { name: 'Сохранить настройки' });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole('complementary', { name: 'Настройки аналитических cookie' })).toHaveCount(0);
  await toggle.check();
  await save.click();
  await expect(page.getByRole('status')).toContainText('Настройки сохранены.');
  await expect(page.locator('script[src*="mc.yandex.ru/metrika/tag.js"]')).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('analytics-consent-v1'))).toBe('accepted');
  await toggle.uncheck();
  await save.click();
  await expect(page.getByRole('status')).toContainText('Настройки сохранены.');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('analytics-consent-v1'))).toBe('rejected');
  await page.reload();
  await expect(toggle).not.toBeChecked();
  await expect(page.locator('script[src*="mc.yandex.ru/metrika/tag.js"]')).toHaveCount(0);
});
