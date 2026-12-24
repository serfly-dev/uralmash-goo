import { expect, test } from '@playwright/test';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const baseURL = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';
const apiURL = process.env.PLAYWRIGHT_API_URL;
const sections = [
  ['Заявки', 'Заявки'],
  ['Товары', 'Каталог'],
  ['Категории', 'Категории'],
  ['Характеристики', 'Характеристики'],
  ['Теги', 'Теги'],
  ['Направления', 'Направления'],
  ['Проекты', 'Проекты'],
  ['Статьи', 'Статьи'],
  ['Вопросы и ответы', 'Вопросы и ответы'],
  ['Отзывы', 'Отзывы'],
  ['Контакты', 'Контакты'],
  ['Политика персональных данных', 'Политика персональных данных'],
  ['Техническое обслуживание', 'Техническое обслуживание'],
  ['Смена логина', 'Смена логина'],
  ['Смена пароля', 'Смена пароля'],
] as const;

test.beforeEach(async ({ context }) => {
  const databasePath = process.env.PLAYWRIGHT_DB_PATH;
  if (!databasePath) throw new Error('PLAYWRIGHT_DB_PATH is required for the isolated admin preview.');
  const token = randomBytes(32).toString('hex');
  const db = new DatabaseSync(databasePath);
  const createdAt = new Date();
  db.prepare('INSERT INTO admin_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)').run(
    createHash('sha256').update(token).digest('hex'),
    createdAt.toISOString(),
    new Date(createdAt.getTime() + 2 * 60 * 60 * 1000).toISOString(),
  );
  db.close();
  await context.addCookies([{
    name: 'uralgoo_admin',
    value: token,
    url: new URL('/', baseURL).toString(),
    httpOnly: true,
    sameSite: 'Strict',
  }]);
});

test('all admin sections open and render their current data states', async ({ page }, testInfo) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin?section=overview');
  await expect(page.getByRole('heading', { name: 'Обзор', exact: true })).toBeVisible();
  const overviewRequestState = page.locator('.overview-work-list').filter({ has: page.getByRole('heading', { name: 'Последние заявки', exact: true }) }).locator('.overview-inline-error, .overview-empty, .overview-work-item').first();
  await expect(overviewRequestState).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Черновики товаров' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('overview-1366x768.png') });

  for (const [label, heading] of sections) {
    await page.locator('.admin-sidebar').getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('.page-heading h1')).toHaveText(heading);
    await expect(page.locator('.admin-main')).toBeVisible();
    if (label === 'Товары' || label === 'Заявки' || label === 'Контакты') {
      const name = label === 'Товары' ? 'catalog' : label === 'Заявки' ? 'requests' : 'contacts';
      await page.screenshot({ path: testInfo.outputPath(`${name}-1366x768.png`), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: testInfo.outputPath(`${name}-390x844.png`), fullPage: true });
      await page.setViewportSize({ width: 1366, height: 768 });
    }
    if (label === 'Заявки') {
      const requestState = page.locator('.admin-main').locator('.admin-message[role="alert"], .request-list__item, .empty-state').first();
      await expect(requestState).toBeVisible();
    }
  }
  expect(pageErrors).toEqual([]);
});

test('overview shortcuts open their intended sections', async ({ page }, testInfo) => {
  await page.goto('/admin?section=overview');
  const shortcuts = page.locator('.overview-actions');
  await shortcuts.getByRole('button', { name: /Добавить товар/ }).click();
  await expect(page).toHaveURL(/\/admin\/products\/new/);
  await page.locator('.product-heading__title').getByRole('button', { name: 'Товары' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Каталог');

  await page.goto('/admin?section=overview');
  await shortcuts.getByRole('button', { name: /Изменить контакты/ }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Контакты');

  await page.goto('/admin?section=overview');
  await shortcuts.getByRole('button', { name: /Посмотреть заявки/ }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Заявки');
  await page.goto('/admin?section=overview');
  await page.locator('.overview-work-list__heading').filter({ hasText: 'Последние заявки' }).getByRole('button', { name: 'Все заявки' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Заявки');

  await page.goto('/admin?section=overview');
  await page.locator('.overview-work-list__heading').filter({ hasText: 'Черновики товаров' }).getByRole('button', { name: 'Каталог' }).click();
  await expect(page.locator('.page-heading h1')).toHaveText('Каталог');
});

test('new product is previewed and saved as a hidden draft', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Creation writes run once against the disposable database copy.');

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin?section=products');
  await page.getByRole('button', { name: 'Добавить товар' }).click();
  await expect(page).toHaveURL(/\/admin\/products\/new/);

  const title = page.getByLabel('Название товара *');
  const price = page.getByLabel('Цена, ₽');
  await expect(title).toBeInViewport();
  await expect(price).toBeInViewport();
  await expect(page.locator('.product-gallery__stage')).toBeInViewport();
  const firstFieldTop = await title.evaluate((element) => element.getBoundingClientRect().top);
  const photoBottom = await page.locator('.product-gallery__stage').evaluate((element) => element.getBoundingClientRect().bottom);
  expect(firstFieldTop).toBeLessThan(200);
  expect(photoBottom).toBeLessThanOrEqual(768);
  await expect(page.locator('.product-gallery__stage')).toContainText('Фото ещё не добавлено');
  await page.screenshot({ path: testInfo.outputPath('new-product-1366x768.png') });

  const productTitle = `Playwright product ${Date.now()}`;
  await title.fill(productTitle);
  await expect(page.getByText('По запросу', { exact: true })).toBeVisible();
  await page.getByPlaceholder('Название категории').fill('Дробилки');
  const categoryOption = page.locator('.category-options label').filter({ hasText: 'Дробилки' }).locator('input[type="checkbox"]');
  await categoryOption.check();

  await page.setViewportSize({ width: 390, height: 844 });
  const fieldOrder = await Promise.all([
    title.evaluate((element) => element.getBoundingClientRect().top),
    price.evaluate((element) => element.getBoundingClientRect().top),
    page.locator('.category-selector').evaluate((element) => element.getBoundingClientRect().top),
    page.locator('#product-media').evaluate((element) => element.getBoundingClientRect().top),
    page.locator('#product-description').evaluate((element) => element.getBoundingClientRect().top),
  ]);
  expect(fieldOrder).toEqual([...fieldOrder].sort((a, b) => a - b));
  await page.screenshot({ path: testInfo.outputPath('new-product-390x844.png'), fullPage: true });

  await page.setViewportSize({ width: 390, height: 420 });
  const description = page.locator('#product-description textarea');
  await description.focus();
  await expect(description).toBeFocused();
  await expect(description).toBeInViewport();
  const descriptionRect = await description.evaluate((element) => element.getBoundingClientRect().toJSON());
  const actionsRect = await page.locator('.product-editor .editor-actions').evaluate((element) => element.getBoundingClientRect().toJSON());
  expect(descriptionRect.bottom <= actionsRect.top || descriptionRect.top >= actionsRect.bottom).toBeTruthy();
  await page.setViewportSize({ width: 390, height: 844 });

  await page.locator('.product-preview-disclosure summary').click();
  await expect(page.locator('.product-preview__info strong')).toHaveText(productTitle);
  await expect(page.locator('.product-preview__image')).toContainText('Здесь появится фото товара');

  await page.locator('#product-passport summary').click();
  await page.locator('#product-passport input[type="file"]').setInputFiles({
    name: 'e2e-passport.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n% disposable Playwright fixture\n%%EOF\n'),
  });
  const passportLink = page.locator('#product-passport').getByRole('link', { name: 'Открыть прикреплённый паспорт' });
  await expect(passportLink).toBeVisible();
  const passportResponse = await page.request.get(new URL(await passportLink.getAttribute('href') || '', baseURL).toString());
  expect(passportResponse.status()).toBe(200);
  expect(passportResponse.headers()['content-type']).toContain('application/pdf');

  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(page.locator('.admin-notice')).toContainText('Товар сохранён как черновик');
  await page.getByLabel('Закрыть уведомление').click();
  await expect(page.locator('.admin-notice')).toHaveCount(0);
  const row = page.locator('.catalog-row').filter({ hasText: productTitle }).first();
  await expect(row).toContainText('Черновик · скрыт');
  await row.getByRole('button', { name: 'Изменить' }).click();
  await expect(page.getByLabel('Название товара *')).toHaveValue(productTitle);
  await expect(page.locator('.category-selector').getByLabel('Дробилки')).toBeChecked();
  await page.locator('#product-passport summary').click();
  const savedPassportLink = page.locator('#product-passport').getByRole('link', { name: 'Открыть прикреплённый паспорт' });
  await expect(savedPassportLink).toBeVisible();
  await page.locator('#product-passport').getByRole('button', { name: 'Убрать' }).click();
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(page.locator('.admin-notice')).toContainText('Товар сохранён как черновик');
  await page.locator('.catalog-row').filter({ hasText: productTitle }).getByRole('button', { name: 'Изменить' }).click();
  await page.locator('#product-passport summary').click();
  await expect(page.locator('#product-passport').getByRole('link', { name: 'Открыть прикреплённый паспорт' })).toHaveCount(0);
});

test('draft editing, media, variants, publication, and unsaved changes work in the isolated copy', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Mutating editor flows run once in the disposable Chromium copy.');

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin?section=products');
  await page.getByLabel('Поиск по товарам').fill('Боковая футеровка ДЩ');
  await page.getByLabel('Публикация').selectOption('draft');
  const row = page.locator('.catalog-row').filter({ hasText: 'Боковая футеровка ДЩ' }).first();
  await expect(row).toBeVisible();
  await expect(row).toContainText('Черновик · скрыт');
  await row.getByRole('button', { name: 'Изменить' }).click();
  await expect(page).toHaveURL(/\/admin\/products\/389/);

  const titleField = page.getByLabel('Название товара *');
  const originalTitle = await titleField.inputValue();
  const testTitle = `${originalTitle} E2E`;
  await titleField.fill(testTitle);
  await page.getByPlaceholder('Название категории').fill('Дробилки');
  const categoryOption = page.locator('.category-options label').filter({ hasText: 'Дробилки' }).locator('input[type="checkbox"]');
  await expect(categoryOption).toBeVisible();
  await categoryOption.check();

  const library = page.locator('.product-gallery__library');
  await library.locator('summary').click();
  const libraryChoice = library.locator('.media-option input[type="checkbox"]:not(:checked)').first();
  await expect(libraryChoice).toBeVisible();
  const galleryCount = await page.locator('.product-gallery__item').count();
  await libraryChoice.check();
  await expect(page.locator('.product-gallery__item')).toHaveCount(galleryCount + 1);
  const selectedThumbnail = page.locator('.product-gallery__thumbnail').last();
  await selectedThumbnail.click();
  await expect(selectedThumbnail).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.product-gallery__item').last().getByRole('button', { name: 'Сделать главным' }).click();
  await expect(page.locator('.product-gallery__item').first()).toContainText('Главное фото');

  const uploadInput = page.locator('.media-picker--product input[type="file"]');
  const galleryCountBeforeUpload = await page.locator('.product-gallery__item').count();
  await uploadInput.setInputFiles('public/logo-reference.png');
  await expect(page.locator('.product-gallery__item')).toHaveCount(galleryCountBeforeUpload + 1);

  await page.screenshot({ path: testInfo.outputPath('product-edit-filled-1366x768.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('product-edit-filled-390x844.png'), fullPage: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  const galleryCountBeforeRemoval = await page.locator('.product-gallery__item').count();
  await page.locator('.product-gallery__item').last().getByRole('button', { name: 'Убрать' }).click();
  await expect(page.locator('.product-gallery__item')).toHaveCount(galleryCountBeforeRemoval - 1);
  await page.locator('#product-variants > summary').click();
  await page.locator('#product-variants').getByRole('button', { name: 'Добавить вариант' }).click();
  const variant = page.locator('#product-variants .variant-editor').last();
  const variantCountBeforeExtra = await page.locator('#product-variants .variant-editor').count();
  await page.locator('#product-variants').getByRole('button', { name: 'Добавить вариант' }).click();
  await expect(page.locator('#product-variants .variant-editor')).toHaveCount(variantCountBeforeExtra + 1);
  await page.locator('#product-variants .variant-editor').last().getByRole('button', { name: 'Удалить' }).click();
  await expect(page.locator('#product-variants .variant-editor')).toHaveCount(variantCountBeforeExtra);
  const variantSlug = `playwright-variant-${Date.now()}`;
  await variant.getByLabel('Название варианта').fill('Playwright вариант');
  const variantSlugField = variant.getByLabel('Адрес страницы *');
  await variantSlugField.fill('неверный slug');
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(variantSlugField).toBeFocused();
  await expect(variantSlugField).toHaveJSProperty('validity.valid', false);
  await variantSlugField.fill(variantSlug);
  await variant.getByLabel('Цена, ₽ *').fill('98765');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('product-edit-variant-390x844.png'), fullPage: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(page.locator('.admin-notice')).toContainText('Товар сохранён как черновик');

  const savedRow = page.locator('.catalog-row').filter({ hasText: testTitle }).first();
  await expect(savedRow).toContainText('Черновик · скрыт');
  await expect(savedRow).toContainText('от 98 765 ₽');
  await savedRow.getByRole('button', { name: 'Изменить' }).click();
  await expect(page.getByLabel('Название товара *')).toHaveValue(testTitle);
  await page.getByRole('button', { name: 'Опубликовать' }).click();
  await expect(page.locator('.admin-notice')).toContainText('Товар сохранён и опубликован');

  await page.getByLabel('Публикация').selectOption('published');
  const publishedRow = page.locator('.catalog-row').filter({ hasText: testTitle }).first();
  await expect(publishedRow).toContainText('Опубликовано');
  await publishedRow.getByRole('button', { name: 'Изменить' }).click();
  const publishedDescription = page.getByLabel('Описание товара');
  await publishedDescription.fill('Playwright проверка сохранения опубликованного товара');
  await page.getByRole('button', { name: 'Сохранить изменения' }).click();
  await expect(page.locator('.admin-notice')).toContainText('Товар сохранён и опубликован');
  const republishedRow = page.locator('.catalog-row').filter({ hasText: testTitle }).first();
  await republishedRow.getByRole('button', { name: 'Изменить' }).click();
  await expect(page.getByLabel('Описание товара')).toHaveValue('Playwright проверка сохранения опубликованного товара');
  await page.getByRole('button', { name: 'Снять с публикации' }).click();
  await expect(page.locator('.admin-notice')).toContainText('Товар сохранён как черновик');

  await page.getByLabel('Публикация').selectOption('draft');
  const draftRow = page.locator('.catalog-row').filter({ hasText: testTitle }).first();
  await draftRow.getByRole('button', { name: 'Изменить' }).click();
  const savedTitle = page.getByLabel('Название товара *');
  await savedTitle.fill(`${testTitle} без сохранения`);
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('.admin-sidebar').getByRole('button', { name: 'Товары', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/products\/389/);
  await expect(savedTitle).toHaveValue(`${testTitle} без сохранения`);
  await savedTitle.fill(testTitle);
  await page.getByRole('button', { name: 'Отмена' }).click();

  const returnedRow = page.locator('.catalog-row').filter({ hasText: testTitle }).first();
  await returnedRow.getByRole('button', { name: 'Изменить' }).click();
  await page.getByLabel('Название товара *').press('Enter');
  await expect(page.locator('.admin-notice')).toContainText('Товар сохранён как черновик');
  await expect(page).toHaveURL(/admin\?section=products/);
});

test('maintenance and privacy settings save and restore their initial values', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Settings writes run once against the disposable database copy.');
  await page.goto('/admin?section=overview');

  await page.locator('.admin-sidebar').getByRole('button', { name: 'Техническое обслуживание' }).click();
  const maintenanceStatus = page.locator('.editor-card [role="status"]');
  await expect(maintenanceStatus).toContainText('Режим');
  const wasEnabled = (await maintenanceStatus.innerText()).includes('Режим включён');
  await page.getByRole('button', { name: wasEnabled ? 'Выключить режим' : 'Включить режим' }).click();
  await expect(maintenanceStatus).toContainText(wasEnabled ? 'Режим выключен' : 'Режим включён');
  await page.getByRole('button', { name: wasEnabled ? 'Включить режим' : 'Выключить режим' }).click();
  await expect(maintenanceStatus).toContainText(wasEnabled ? 'Режим включён' : 'Режим выключен');

  await page.locator('.admin-sidebar').getByRole('button', { name: 'Политика персональных данных' }).click();
  const policy = page.getByLabel('Текст политики');
  const policyStatus = page.locator('.editor-card [role="status"]');
  await expect(policy).toBeEnabled();
  const originalPolicy = await policy.inputValue();
  await policy.fill(`${originalPolicy}\nPlaywright smoke check`);
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(policyStatus).toContainText('Политика сохранена и опубликована.');
  await policy.fill(originalPolicy);
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(policyStatus).toContainText('Политика сохранена и опубликована.');
});

test('admin layout fits narrow viewports', async ({ page }, testInfo) => {
  await page.goto('/admin?section=products');
  for (const [width, height] of [[1366, 768], [683, 384], [390, 844], [320, 844]]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByLabel('Поиск по товарам')).toBeVisible();
    const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
    if (width === 1366 || width === 390) {
      await page.screenshot({ path: testInfo.outputPath(`catalog-${width}x${height}.png`), fullPage: true });
    }
  }
});

test('content sections create, edit, publish, and delete records', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Mutating content flows run once in the disposable Chromium copy.');
  const suffix = Date.now();
  await page.goto('/admin?section=overview');
  const cases = [
    { section: 'Категории', slug: `pw-category-${suffix}` },
    { section: 'Характеристики', slug: `pw-spec-${suffix}`, configure: async () => {
      await page.getByLabel('Тип значения').selectOption('number');
      await page.getByLabel('Единица измерения').fill('кВт');
      await page.getByLabel('Способ фильтрации').selectOption('range');
    }, verify: async () => {
      await expect(page.getByLabel('Тип значения')).toHaveValue('number');
      await expect(page.getByLabel('Единица измерения')).toHaveValue('кВт');
      await expect(page.getByLabel('Способ фильтрации')).toHaveValue('range');
    } },
    { section: 'Теги', slug: `pw-tag-${suffix}` },
    { section: 'Направления', slug: `pw-service-${suffix}`, configure: async () => {
      await page.getByLabel('Краткое описание').fill('Краткое описание для проверки');
      await page.getByLabel('Описание направления').fill('Полное описание для проверки');
    }, verify: async () => {
      await expect(page.getByLabel('Краткое описание')).toHaveValue('Краткое описание для проверки');
      await expect(page.getByLabel('Описание направления')).toHaveValue('Полное описание для проверки');
    } },
    { section: 'Проекты', slug: `pw-project-${suffix}`, configure: async () => {
      await page.getByLabel('Краткое описание').fill('Проверочный проект');
      await page.getByRole('button', { name: 'Добавить этап' }).click();
      await page.getByRole('button', { name: 'Добавить этап' }).click();
      await page.getByRole('button', { name: 'Добавить этап' }).click();
      let stages = page.locator('.work-stage-editor');
      await stages.nth(0).locator('textarea').fill('Проектирование');
      await stages.nth(1).locator('textarea').fill('Изготовление');
      await stages.nth(2).locator('textarea').fill('Проверочный лишний этап');
      await stages.nth(1).getByRole('button', { name: 'Выше' }).click();
      stages = page.locator('.work-stage-editor');
      await expect(stages.nth(0).locator('textarea')).toHaveValue('Изготовление');
      await stages.nth(0).getByRole('button', { name: 'Ниже' }).click();
      stages = page.locator('.work-stage-editor');
      await expect(stages.nth(0).locator('textarea')).toHaveValue('Проектирование');
      await stages.nth(2).getByRole('button', { name: 'Удалить этап' }).click();
      await expect(page.locator('.work-stage-editor')).toHaveCount(2);
    }, verify: async () => {
      const stages = page.locator('.work-stage-editor textarea');
      await expect(stages).toHaveCount(2);
      await expect(stages.nth(0)).toHaveValue('Проектирование');
      await expect(stages.nth(1)).toHaveValue('Изготовление');
    } },
    { section: 'Отзывы', slug: `pw-review-${suffix}`, configure: async () => {
      await page.getByLabel('Имя автора').fill('Playwright');
      await page.getByLabel('Текст отзыва').fill('Текст проверочного отзыва');
    }, verify: async () => {
      await expect(page.getByLabel('Имя автора')).toHaveValue('Playwright');
      await expect(page.getByLabel('Текст отзыва')).toHaveValue('Текст проверочного отзыва');
    } },
  ];

  for (const item of cases) {
    await page.locator('.admin-sidebar').getByRole('button', { name: item.section, exact: true }).click();
    await page.getByRole('button', { name: 'Добавить запись' }).click();
    const title = `Playwright ${item.section} ${suffix}`;
    await page.getByLabel('Название *').fill(title);
    await page.getByLabel('Адрес страницы *').fill(item.slug);
    if (item.configure) await item.configure();
    const published = page.getByLabel('Опубликовано');
    if (await published.isChecked()) await published.uncheck();
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click();

    const row = page.locator('.content-row, .table-wrap--content-list tbody tr').filter({ hasText: item.slug });
    await expect(row).toContainText('Черновик');
    await row.getByRole('button', { name: 'Изменить' }).click();
    await expect(page.getByLabel('Название *')).toHaveValue(title);
    if (item.verify) await item.verify();
    await page.getByLabel('Опубликовано').check();
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await expect(page.locator('.content-row, .table-wrap--content-list tbody tr').filter({ hasText: item.slug })).toContainText('Опубликовано');

    const publishedRow = page.locator('.content-row, .table-wrap--content-list tbody tr').filter({ hasText: item.slug });
    page.once('dialog', (dialog) => dialog.dismiss());
    await publishedRow.getByRole('button', { name: 'Удалить' }).click();
    await expect(publishedRow).toBeVisible();
    page.once('dialog', (dialog) => dialog.accept());
    await publishedRow.getByRole('button', { name: 'Удалить' }).click();
    await expect(publishedRow).toHaveCount(0);
  }
});

test('products retain tag, price, order, and numeric characteristic settings', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Product relationship writes run once against the disposable database copy.');
  const suffix = Date.now();
  const tagTitle = `Playwright tag ${suffix}`;
  const tagSlug = `pw-product-tag-${suffix}`;
  const specificationTitle = `Playwright capacity ${suffix}`;
  const specificationSlug = `pw-capacity-${suffix}`;
  const productTitle = `Playwright tagged product ${suffix}`;

  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/admin?section=tags');
  await page.getByRole('button', { name: 'Добавить запись' }).click();
  await page.getByLabel('Название *').fill(tagTitle);
  await page.getByLabel('Адрес страницы *').fill(tagSlug);
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();

  await page.locator('.admin-sidebar').getByRole('button', { name: 'Характеристики', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить запись' }).click();
  await page.getByLabel('Название *').fill(specificationTitle);
  await page.getByLabel('Адрес страницы *').fill(specificationSlug);
  await page.getByLabel('Тип значения').selectOption('number');
  await page.getByLabel('Единица измерения').fill('кг');
  await page.getByLabel('Способ фильтрации').selectOption('range');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();

  await page.locator('.admin-sidebar').getByRole('button', { name: 'Товары', exact: true }).click();
  await page.getByRole('button', { name: 'Добавить товар' }).click();
  await page.getByLabel('Название товара *').fill(productTitle);
  await page.getByLabel('Цена, ₽').fill('245000');
  const characteristics = page.locator('#product-characteristics');
  await characteristics.locator('summary').click();
  await characteristics.getByPlaceholder('Поиск по названию').fill(specificationTitle);
  await characteristics.locator('.characteristic-search__results button').click();
  const item = characteristics.locator('.characteristic-item').filter({ hasText: specificationTitle });
  await item.locator('select').selectOption('range');
  await item.locator('input[type="number"]').nth(0).fill('1');
  await item.locator('input[type="number"]').nth(1).fill('5');

  const additional = page.locator('#product-additional');
  await additional.locator('summary').first().click();
  await additional.locator('.expandable-list__more summary').click();
  const tag = additional.locator('label.check-line').filter({ hasText: tagTitle }).locator('input[type="checkbox"]');
  const featured = additional.locator('label.check-line').filter({ hasText: 'Показывать на главной' }).locator('input[type="checkbox"]');
  const priceFrom = additional.locator('label.check-line').filter({ hasText: 'Показывать цену с «от»' }).locator('input[type="checkbox"]');
  await tag.check();
  await featured.check();
  await priceFrom.uncheck();
  await additional.locator('input[type="number"]').fill('4');
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();

  const productRow = page.locator('.catalog-row').filter({ hasText: productTitle });
  await expect(productRow).toContainText('245 000 ₽');
  await productRow.getByRole('button', { name: 'Изменить' }).click();
  await characteristics.locator('summary').click();
  const savedItem = characteristics.locator('.characteristic-item').filter({ hasText: specificationTitle });
  await expect(savedItem.locator('input[type="number"]').nth(0)).toHaveValue('1');
  await expect(savedItem.locator('input[type="number"]').nth(1)).toHaveValue('5');
  await additional.locator('summary').first().click();
  await expect(tag).toBeChecked();
  await expect(featured).toBeChecked();
  await expect(priceFrom).not.toBeChecked();
  await expect(additional.locator('input[type="number"]')).toHaveValue('4');
  await savedItem.getByRole('button', { name: `Удалить характеристику ${specificationTitle}` }).click();
  await additional.locator('.expandable-list__more summary').click();
  await tag.uncheck();
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();

  await page.goto('/admin?section=tags');
  await expect(page.locator('.page-heading h1')).toHaveText('Теги');
  const tagRow = page.locator('.table-wrap--content-list tbody tr').filter({ hasText: tagSlug });
  page.once('dialog', (dialog) => dialog.accept());
  await tagRow.getByRole('button', { name: 'Удалить' }).click();
  await expect(tagRow).toHaveCount(0);
  await page.goto('/admin?section=specifications');
  await expect(page.locator('.page-heading h1')).toHaveText('Характеристики');
  const specificationRow = page.locator('.table-wrap--content-list tbody tr').filter({ hasText: specificationSlug });
  page.once('dialog', (dialog) => dialog.accept());
  await specificationRow.getByRole('button', { name: 'Удалить' }).click();
  await expect(specificationRow).toHaveCount(0);
});

test('category nesting can be added, opened, moved, and removed', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Category writes run once against the disposable database copy.');
  const suffix = Date.now();
  const rootTitle = `Playwright root ${suffix}`;
  const childTitle = `Playwright child ${suffix}`;
  const rootSlug = `pw-root-${suffix}`;
  const childSlug = `pw-child-${suffix}`;

  await page.goto('/admin?section=categories');
  await page.getByRole('button', { name: 'Добавить запись' }).click();
  await page.getByLabel('Название *').fill(rootTitle);
  await page.getByLabel('Адрес страницы *').fill(rootSlug);
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  let root = page.locator('.table-wrap--content-list tbody tr').filter({ hasText: rootSlug });
  await expect(root).toBeVisible();
  await root.getByRole('button', { name: 'Изменить' }).click();

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Добавить подкатегорию' }).click();
  await page.getByLabel('Название *').fill(childTitle);
  await page.getByLabel('Адрес страницы *').fill(childSlug);
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();

  root = page.locator('.table-wrap--content-list tbody tr').filter({ hasText: rootSlug });
  await root.getByRole('button', { name: 'Изменить' }).click();
  const childAction = page.locator('.inline-row').filter({ hasText: childTitle }).getByRole('button', { name: 'Открыть' });
  await expect(childAction).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await childAction.click();
  await expect(page.getByLabel('Название *')).toHaveValue(childTitle);
  await page.locator('.advanced-json').getByText('Расположение категории').click();
  await page.getByLabel('Родительская категория').selectOption('');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();

  const child = page.locator('.table-wrap--content-list tbody tr').filter({ hasText: childSlug });
  await expect(child).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await child.getByRole('button', { name: 'Удалить' }).click();
  await expect(child).toHaveCount(0);
  root = page.locator('.table-wrap--content-list tbody tr').filter({ hasText: rootSlug });
  page.once('dialog', (dialog) => dialog.accept());
  await root.getByRole('button', { name: 'Удалить' }).click();
  await expect(root).toHaveCount(0);
});

test('contacts validate, persist, and restore their original values', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Settings writes run once against the disposable database copy.');
  await page.goto('/admin?section=contacts');
  const fields = [
    ['Телефон', 'input[placeholder="+7 (___) ___-__-__"]'],
    ['Электронная почта', 'input[placeholder="info@example.ru"]'],
    ['Адрес', 'input[placeholder="Город, улица, дом"]'],
    ['Часы работы', 'input[placeholder="Пн–Пт, 09:00–18:00"]'],
    ['Ссылка на MAX', 'input[placeholder="https://max.ru/..."]'],
    ['Ссылка на WhatsApp', 'input[placeholder="https://wa.me/79221234567"]'],
    ['Ссылка на Telegram', 'input[placeholder="https://t.me/..."]'],
    ['Полное наименование организации', 'input[placeholder^="Общество с ограниченной ответственностью"]'],
    ['ИНН', 'input[placeholder="10 цифр"]'],
    ['ОГРН', 'input[placeholder="13 цифр"]'],
    ['Юридический адрес', 'input[placeholder="Адрес из ЕГРЮЛ"]'],
  ] as const;
  const editor = page.locator('.editor-card');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({ path: testInfo.outputPath('contacts-1366x768.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('contacts-390x844.png'), fullPage: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  const field = (selector: string) => editor.locator(selector);
  const original = Object.fromEntries(await Promise.all(fields.map(async ([label, selector]) => [label, await field(selector).inputValue()])));
  const published = editor.getByLabel('Показывать на сайте');
  const originallyPublished = await published.isChecked();
  const taxId = field('input[placeholder="10 цифр"]');

  await taxId.fill('123');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.locator('.admin-message[role="alert"]')).toContainText('ИНН организации должен содержать 10 цифр.');
  await taxId.fill(original['ИНН']);
  const hours = field('input[placeholder="Пн–Пт, 09:00–18:00"]');
  await hours.fill(`${original['Часы работы']} · E2E`);
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.locator('.admin-notice')).toContainText('Изменения сохранены.');
  await page.reload();
  await expect(hours).toHaveValue(`${original['Часы работы']} · E2E`);

  for (const [label, selector] of fields) await field(selector).fill(original[label]);
  if ((await published.isChecked()) !== originallyPublished) await published.setChecked(originallyPublished);
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.locator('.admin-notice')).toContainText('Изменения сохранены.');
});

test('a fresh request can be opened and moved through each status', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Request status writes run once against the disposable database copy.');
  if (!apiURL) throw new Error('PLAYWRIGHT_API_URL is required for request workflow coverage.');
  const databasePath = process.env.PLAYWRIGHT_DB_PATH;
  if (!databasePath) throw new Error('PLAYWRIGHT_DB_PATH is required for request workflow coverage.');
  const db = new DatabaseSync(databasePath);
  db.exec('BEGIN IMMEDIATE');
  try {
    const hasOutbox = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get('callback_mail_outbox');
    if (hasOutbox) db.prepare('DELETE FROM callback_mail_outbox').run();
    db.prepare('DELETE FROM callback_requests').run();
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    db.close();
  }
  const created = await page.request.post(`${apiURL}/api/callback`, {
    headers: { Origin: baseURL },
    data: { name: 'Playwright request', phone: '+7 (922) 123-45-67', message: 'Проверка статуса заявки', intent: 'general', sourcePath: '/contacts', consent: true },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  await page.goto('/admin?section=overview');
  const overviewRequest = page.locator('.overview-work-item').filter({ hasText: 'Playwright request' });
  await expect(overviewRequest).toBeVisible();
  await overviewRequest.click();
  await expect(page).toHaveURL(new RegExp(`/admin/requests/${id}$`));
  await expect(page.getByText('Playwright request')).toBeVisible();
  await expect(page.getByText('Проверка статуса заявки')).toBeVisible();
  await expect(page.locator('a[href="tel:+79221234567"]')).toBeVisible();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.screenshot({ path: testInfo.outputPath('request-detail-1366x768.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('request-detail-390x844.png'), fullPage: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('link', { name: 'К заявкам' }).click();
  const requestRow = page.locator('.request-list__item').filter({ hasText: 'Playwright request' });
  await expect(requestRow).toBeVisible();
  await requestRow.click();
  await expect(page).toHaveURL(new RegExp(`/admin/requests/${id}$`));
  const status = page.getByLabel('Статус');
  const save = page.getByRole('button', { name: 'Сохранить статус' });
  for (const value of ['В работе', 'Обработана', 'Новая']) {
    await status.selectOption({ label: value });
    await save.click();
    await expect(page.getByRole('status')).toContainText('Статус сохранён.');
    await expect(save).toBeDisabled();
  }
  await page.reload();
  await expect(status).toHaveValue('Новая');
});

test('media can be uploaded, unselected, and deleted from its library', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Media writes run once against the disposable database copy.');
  await page.goto('/admin?section=services');
  await page.getByRole('button', { name: 'Добавить запись' }).click();
  const title = `Playwright media ${Date.now()}`;
  await page.getByLabel('Название *').fill(title);
  await page.getByLabel('Адрес страницы *').fill(`pw-media-${Date.now()}`);
  const input = page.locator('.media-picker input[type="file"]').first();
  const uploadedResponse = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/api/admin/media'));
  await input.setInputFiles({
    name: `playwright-${Date.now()}.png`,
    mimeType: 'image/png',
    buffer: readFileSync(resolve(process.cwd(), 'public/logo-reference.png')),
  });
  const upload = await uploadedResponse;
  expect(upload.status()).toBe(201);
  const media = await upload.json();
  const option = page.locator(`input[id$="-media-option-${media.id}"]`);
  await expect(option).toBeChecked();
  await option.uncheck();
  const deleteButton = page.locator('.media-option').filter({ hasText: media.name }).getByRole('button', { name: 'Удалить файл' });
  page.once('dialog', (dialog) => dialog.accept());
  await deleteButton.click();
  await expect(page.getByText('Файл удалён из медиатеки.')).toBeVisible();
  await expect(option).toHaveCount(0);
  await page.getByRole('button', { name: 'Отмена' }).click();
});

test('login errors and logout return the administrator to the login screen', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Authentication UI actions run once against the isolated preview.');
  if (!apiURL) throw new Error('PLAYWRIGHT_API_URL is required for authentication workflow coverage.');
  await page.goto('/admin/login');
  await page.getByLabel('Логин').fill('incorrect-user');
  await page.getByRole('textbox', { name: 'Пароль', exact: true }).fill('incorrect-password');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.locator('.login-card .form-error[role="alert"]')).toContainText('Неверный логин или пароль.');

  await page.goto('/admin');
  await expect(page.locator('.account')).toBeVisible();
  await page.locator('.account').getByRole('button', { name: 'Выйти' }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  const authStatus = await page.request.get(`${apiURL}/api/auth/me`);
  expect(authStatus.status()).toBe(401);
});

test('credential forms validate values and expose their complete UI flow', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium', 'Credential form transitions run once against the isolated preview.');
  await page.goto('/admin?section=password');
  await page.getByRole('button', { name: 'Отправить код' }).click();
  await expect(page.locator('.editor-card .form-error[role="alert"]')).toHaveText('Почта не настроена. Обратитесь к администратору сервера.');
  await page.route('**/api/auth/password/code', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/api/auth/password/verify', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/api/auth/password/change', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.getByRole('button', { name: 'Отправить код' }).click();
  await page.getByLabel('Код из письма').fill('123456');
  await page.getByRole('button', { name: 'Подтвердить код' }).click();
  await page.getByRole('textbox', { name: 'Текущий пароль', exact: true }).fill('current-password');
  const newPassword = page.getByRole('textbox', { name: 'Новый пароль', exact: true });
  await newPassword.fill('new-password-123');
  await page.getByRole('button', { name: 'Показать: новый пароль' }).click();
  await expect(newPassword).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Скрыть: новый пароль' }).click();
  await expect(newPassword).toHaveAttribute('type', 'password');
  await page.getByRole('textbox', { name: 'Повторите новый пароль', exact: true }).fill('different-password');
  await page.getByRole('button', { name: 'Изменить пароль' }).click();
  await expect(page.locator('.editor-card .form-error[role="alert"]')).toHaveText('Новые пароли не совпадают.');
  await page.getByRole('button', { name: 'Начать заново' }).click();
  await expect(page.getByRole('button', { name: 'Отправить код' })).toBeVisible();
  await page.getByRole('button', { name: 'Отправить код' }).click();
  await page.getByLabel('Код из письма').fill('123456');
  await page.getByRole('button', { name: 'Подтвердить код' }).click();
  await page.getByRole('textbox', { name: 'Текущий пароль', exact: true }).fill('current-password');
  await page.getByRole('textbox', { name: 'Новый пароль', exact: true }).fill('new-password-123');
  await page.getByRole('textbox', { name: 'Повторите новый пароль', exact: true }).fill('new-password-123');
  await page.getByRole('button', { name: 'Изменить пароль' }).click();
  await expect(page.getByRole('heading', { name: 'Пароль изменён' })).toBeVisible();

  await page.locator('.admin-sidebar').getByRole('button', { name: 'Смена логина' }).click();
  await page.route('**/api/auth/username/change', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.getByRole('button', { name: 'Отправить код' }).click();
  await page.getByLabel('Код из письма').fill('123456');
  await page.getByRole('button', { name: 'Подтвердить код' }).click();
  await page.getByRole('textbox', { name: 'Текущий пароль', exact: true }).fill('current-password');
  await page.getByLabel('Новый логин').fill('test-admin');
  await page.getByRole('button', { name: 'Изменить логин' }).click();
  await expect(page.getByRole('heading', { name: 'Логин изменён' })).toBeVisible();
});
