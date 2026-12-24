import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogGroups, groupProducts, productDisplayName, withUnit } from '../app/lib/catalog-seo.ts';

const products = [
  { id: 1, slug: 'jaw', title: 'Дробилка щековая ЩДС 150×250' },
  { id: 2, slug: 'lab', title: 'Дробилка щековая лабораторная ДЩ 60×100' },
  { id: 3, slug: 'plates', title: 'Плита дробящая для щековых дробилок' },
  { id: 4, slug: 'screens', title: 'Грохот ГИЛ-22' },
  { id: 5, slug: 'tables', title: 'Стол концентрационный СКО-1' },
  { id: 6, slug: 'belt', title: 'Конвеер ленточный электрический' },
  { id: 7, slug: 'repair', title: 'Ремонт щековой дробилки' },
];

test('категории собирают оборудование и исключают услуги, запчасти и лабораторные дробилки', () => {
  assert.deepEqual(groupProducts('shchekovye-drobilki', products).map((p) => p.id), [1]);
  assert.deepEqual(catalogGroups.slice(1).map((g) => groupProducts(g.slug, products).map((p) => p.id)), [[4], [5], [6]]);
  assert.deepEqual(groupProducts('unknown', products), []);
});

test('название исполнения сохраняет название товара', () => {
  const product = { title: 'Концентратор Пугачёва' };
  assert.equal(productDisplayName(product, { name: '3,7 кВт' }), 'Концентратор Пугачёва — 3,7 кВт');
  assert.equal(productDisplayName(product, { name: 'Концентратор Пугачёва с ШУ' }), 'Концентратор Пугачёва с ШУ');
  assert.equal(productDisplayName(product, {}), product.title);
  assert.equal(productDisplayName({ title: 'Стол СКО-1' }, { name: 'СКО-1 — стандарт' }), 'Стол СКО-1 — стандарт');
  assert.equal(productDisplayName({ title: 'Стол СКО-1 2,5 м' }, { name: 'Стол СКО-1 2 м' }), 'Стол СКО-1 2 м');
});

test('единицы добавляются числам и не повторяются в готовом значении', () => {
  assert.equal(withUnit(3, 'м³/ч'), '3 м³/ч');
  assert.equal(withUnit('5,5', 'кВт'), '5,5 кВт');
  assert.equal(withUnit('5,5 кВт', 'кВт'), '5,5 кВт');
  assert.equal(withUnit('1–3 т/ч', 'м³/ч'), '1–3 т/ч');
  assert.equal(withUnit({ min: 1, max: 3 }, 'т/ч'), '1–3 т/ч');
});

test('не ставит в сравнение неподтверждённое исполнение и сортировочный барабан', () => {
  const items = [
    { slug: 'drobilka-shchekovaya-200-na-300-244561230', title: 'Дробилка щековая ЩДС 230х320 мм' },
    { slug: 'screen', title: 'Конвейер для разделения сыпучих материалов по фракциям' },
  ];
  assert.deepEqual(groupProducts('shchekovye-drobilki', items), []);
  assert.deepEqual(groupProducts('lentochnye-konveyery', items), []);
});
