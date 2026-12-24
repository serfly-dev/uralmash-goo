import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { applyCatalogCorrections } from '../server/catalog-copy.mjs';

const slugs = {
  small: 'drobilka-shchekovaya-shchds-150x250',
  large: 'drobilka-shchekovaya-250kh400-do-21-t-ch-313587108',
  mod: 'otsadochnaya-mashina-mod-dlya-zolota-318307794',
};

function database(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE admin_content (
    id INTEGER PRIMARY KEY, type TEXT NOT NULL, slug TEXT NOT NULL, title TEXT NOT NULL,
    payload_json TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE(type, slug)
  )`);
  return db;
}

function insert(db, id, slug, payload, title = 'Название') {
  db.prepare("INSERT INTO admin_content (id,type,slug,title,payload_json,created_at,updated_at) VALUES (?,'products',?,?,?,?,?)")
    .run(id, slug, title, JSON.stringify(payload), 'created', 'original');
}

function row(db, id) {
  return db.prepare('SELECT * FROM admin_content WHERE id = ?').get(id);
}

function payload(db, id) {
  return JSON.parse(row(db, id).payload_json);
}

test('backs up the exact original once and is idempotent', t => {
  const db = database(t);
  insert(db, 1, slugs.small, { description: 'Авторское описание', characteristics: { 'Крупность исходного материала, не более': '140x240', 'Производительность': 3 } }, 'Конвеер');
  const original = row(db, 1);
  applyCatalogCorrections(db, 'first');
  const changed = row(db, 1);
  const backup = db.prepare('SELECT * FROM seo_catalog_originals WHERE id = 1').get();
  assert.deepEqual({ ...backup }, { id: 1, title: original.title, payload_json: original.payload_json, updated_at: original.updated_at });
  assert.equal(changed.title, 'Конвейер');
  assert.equal(changed.updated_at, 'first');
  applyCatalogCorrections(db, 'second');
  assert.deepEqual(row(db, 1), changed);
  assert.deepEqual(db.prepare('SELECT * FROM seo_catalog_originals WHERE id = 1').get(), backup);
});

test('150×250 normalizes the size and separates mass flow from volume flow', t => {
  const db = database(t);
  insert(db, 1, slugs.small, { description: 'Описание', characteristics: { 'Крупность исходного материала, не более': '140x240', 'Производительность': 3, 'Вес': 500 }, seoTitle: 'Заголовок редактора' });
  applyCatalogCorrections(db, 'now');
  const result = payload(db, 1);
  assert.deepEqual(result.characteristics, { 'Крупность исходного материала, не более': '140 × 240 мм', 'Производительность по паспорту': '1–3 т/ч', 'Вес': 500 });
  assert.equal(result.description, 'Описание');
  assert.equal(result.seoTitle, 'Заголовок редактора');
  assert.ok(result.seoDescription);
});

test('250×400 removes conflicting feed sizes while retaining unrelated facts', t => {
  const db = database(t);
  insert(db, 1, slugs.large, { description: "Эксплуатация: новое оборудование.\nРазмер входного материала: до 220 мм.\nРазмер фракции на входе: ≤210 мм.\nРазмер выходного материала: 25–60 мм. Работаем официально. Заключаем договор. Оплата любым удобным способом.", characteristics: { 'Размер входного материала': 'до 220 мм', 'Размер фракции на входе': '≤210 мм', 'Размер выходного материала': '25–60 мм.' } });
  applyCatalogCorrections(db, 'now');
  const result = payload(db, 1);
  assert.deepEqual(result.characteristics, { 'Размер выходного материала': '25–60 мм.' });
  assert.match(result.description, /250×400 мм/);
  assert.doesNotMatch(result.description, /до 220 мм|≤210 мм/);
});

test('МОД removes matching inherited facts from product and variants only', t => {
  const db = database(t);
  const wrong = { 'Приёмное отверстие': 'ширина — 110 мм, длина — 160 мм', 'Крупность исходного питания': 'не более 5 мм', 'Частота хода конусов': '320 об/мин.' };
  insert(db, 1, slugs.mod, { description: "Приёмное отверстие: ширина — 110 мм, длина — 160 мм;\nКрупность исходного питания: не более 5 мм;\nЧастота хода конусов: 320 об/мин. Работаем официально, заключаем договор, в котором прописываем все условия: оплата, сроки поставки, отгрузки.", characteristics: { ...wrong }, variants: [{ slug: 'base', characteristics: { ...wrong, 'Вес': '250 кг' } }, { slug: 'mod-02', characteristics: { 'Крупность исходного питания': 'до 8 мм' } }] });
  applyCatalogCorrections(db, 'now');
  const result = payload(db, 1);
  assert.deepEqual(result.characteristics, {});
  assert.deepEqual(result.variants[0].characteristics, { 'Вес': '250 кг' });
  assert.deepEqual(result.variants[1].characteristics, { 'Крупность исходного питания': 'до 8 мм' });
  assert.match(result.description, /Выберите исполнение отсадочной машины МОД/);
});

test('leaves editorial text on other products and edited target records intact', t => {
  const db = database(t);
  const other = { description: 'Размер входного материала: до 220 мм. Размер фракции на входе: ≤210 мм.', characteristics: { 'Размер входного материала': 'до 220 мм', 'Размер фракции на входе': '≤210 мм' } };
  const edited = { description: 'Авторский текст после редактирования', characteristics: { 'Размер входного материала': 'до 200 мм', 'Размер фракции на входе': '≤210 мм' } };
  insert(db, 1, 'other-product', other);
  insert(db, 2, slugs.large, edited);
  const originals = [row(db, 1), row(db, 2)];
  applyCatalogCorrections(db, 'now');
  assert.deepEqual([row(db, 1), row(db, 2)], originals);
  assert.equal(db.prepare('SELECT count(*) AS count FROM seo_catalog_originals').get().count, 0);
});

test('preserves an editor note even when both obsolete values occur in the text', t => {
  const db = database(t);
  const description = 'Инженер уточнил входные размеры. До испытаний не указывать ни до 220 мм, ни ≤210 мм.';
  insert(db, 1, slugs.large, { description, characteristics: { 'Размер входного материала': 'до 220 мм', 'Размер фракции на входе': '≤210 мм' } });
  applyCatalogCorrections(db, 'now');
  assert.equal(payload(db, 1).description, description);
  assert.deepEqual(payload(db, 1).characteristics, {});
});
