'use client';

import CatalogPageStyles from './CatalogPage.module.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import ProductCard, { type ProductCategory, type ProductRecord } from '../ProductCard/ProductCard';
import { publicApi } from '../../lib/api';

export type FilterSpecification = {
  id: number;
  title: string;
  payload?: { valueType?: 'text' | 'number' | 'range'; unit?: string; filterMode?: 'values' | 'range' };
};
export type CategoryRecord = ProductCategory & { payload?: { parentId?: number | null; filterSpecificationIds?: number[] } };
export type CatalogInitialData = { products: ProductRecord[]; categories: CategoryRecord[]; specifications: FilterSpecification[] };

function categoryTree(categories: CategoryRecord[]) {
  const children = new Map<number | null, CategoryRecord[]>();
  categories.forEach((category) => {
    const parentId = category.payload?.parentId ?? null;
    children.set(parentId, [...(children.get(parentId) || []), category]);
  });
  const rows: Array<{ category: CategoryRecord; level: number }> = [];
  const visit = (parentId: number | null, level: number, visited: Set<number>) => {
    (children.get(parentId) || []).forEach((category) => {
      if (visited.has(category.id)) return;
      rows.push({ category, level });
      const nextVisited = new Set(visited).add(category.id);
      visit(category.id, level + 1, nextVisited);
    });
  };
  visit(null, 0, new Set());
  categories.filter((category) => !rows.some((row) => row.category.id === category.id)).forEach((category) => rows.push({ category, level: 0 }));
  return rows;
}

function descendantsOf(categoryId: number, categories: CategoryRecord[]) {
  const result = new Set([categoryId]);
  let changed = true;
  while (changed) {
    changed = false;
    categories.forEach((category) => {
      if (category.payload?.parentId != null && result.has(category.payload.parentId) && !result.has(category.id)) {
        result.add(category.id);
        changed = true;
      }
    });
  }
  return result;
}

export default function CatalogPage({ initialData, initialError = false }: { initialData?: CatalogInitialData; initialError?: boolean }) {
  const [products, setProducts] = useState<ProductRecord[] | null>(initialData?.products || null);
  const [categories, setCategories] = useState<CategoryRecord[]>(initialData?.categories || []);
  const [hasError, setHasError] = useState(initialError);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('default');
  const [selectedCategories, setSelectedCategories] = useState<number[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [enteringIds, setEnteringIds] = useState<number[]>([]);
  const previousProductIds = useRef<number[]>([]);

  useEffect(() => {
    if (initialData || initialError) return;
    const controller = new AbortController();

    async function loadProducts() {
      try {
        const [productsResponse, categoriesResponse] = await Promise.all([
          fetch(`${publicApi}/products`, { signal: controller.signal }),
          fetch(`${publicApi}/categories`, { signal: controller.signal }).catch(() => null),
        ]);
        if (!productsResponse.ok) throw new Error('Не удалось загрузить товары.');

        const [allProducts, allCategories] = await Promise.all([
          productsResponse.json(),
          categoriesResponse?.ok ? categoriesResponse.json() : Promise.resolve([]),
        ]);

        setProducts(Array.isArray(allProducts)
          ? allProducts
          : []);
        setCategories(Array.isArray(allCategories) ? allCategories : []);
      } catch (error) {
        if (error instanceof Error && error.name !== 'AbortError') {
          setHasError(true);
          setProducts([]);
        }
      }
    }

    loadProducts();
    return () => controller.abort();
  }, [initialData, initialError]);

  const scopedCategoryIds = useMemo(() => {
    if (!selectedCategories.length) return new Set(categories.map((category) => category.id));
    return new Set(selectedCategories.flatMap((id) => [...descendantsOf(id, categories)]));
  }, [categories, selectedCategories]);

  const categoryProducts = useMemo(() => (products || []).filter((product) => !selectedCategories.length ||
    (product.categories || []).some((id) => scopedCategoryIds.has(id))), [products, scopedCategoryIds, selectedCategories]);

  const filteredProducts = useMemo(() => categoryProducts.filter((product) => {
    const categoryTitles = categories.filter((item) => (product.categories || []).includes(item.id)).map((item) => item.title);
    const searchable = [product.title, product.description, ...categoryTitles, ...Object.values(product.characteristics || {})]
      .filter((value) => value !== null && value !== undefined)
      .join(' ')
      .toLocaleLowerCase('ru');
    return searchable.includes(search.trim().toLocaleLowerCase('ru'));
  }).sort((a, b) => {
    if (sort === 'title') return a.title.localeCompare(b.title, 'ru');
    if (sort === 'price-asc' || sort === 'price-desc') {
      const price = (product: ProductRecord) => product.priceFromRub ?? product.variants?.reduce<number | null>((lowest, variant) =>
        typeof variant.priceRub === 'number' ? (lowest === null ? variant.priceRub : Math.min(lowest, variant.priceRub)) : lowest, null) ?? null;
      const aPrice = price(a);
      const bPrice = price(b);
      if (aPrice === null) return bPrice === null ? 0 : 1;
      if (bPrice === null) return -1;
      return sort === 'price-asc' ? aPrice - bPrice : bPrice - aPrice;
    }
    return 0;
  }), [categoryProducts, categories, search, sort]);

  useEffect(() => {
    const nextIds = filteredProducts.map((product) => product.id);
    const previousIds = previousProductIds.current;
    const changed = nextIds.length !== previousIds.length || nextIds.some((id, index) => id !== previousIds[index]);
    previousProductIds.current = nextIds;
    if (!changed || !nextIds.length) {
      setEnteringIds([]);
      return;
    }
    setEnteringIds(nextIds);
    const timer = window.setTimeout(() => setEnteringIds([]), 650);
    return () => window.clearTimeout(timer);
  }, [filteredProducts]);

  const categoryRows = useMemo(() => categoryTree(categories), [categories]);
  const toggleCategory = (categoryId: number) => setSelectedCategories((current) => current.includes(categoryId)
    ? current.filter((id) => id !== categoryId)
    : [...current, categoryId]);
  const clearFilters = () => setSelectedCategories([]);
  const hasActiveFilters = selectedCategories.length > 0;
  const activeFilterCount = selectedCategories.length;

  return (
    <main className={CatalogPageStyles["catalog-page"]}>
      <header className={CatalogPageStyles["catalog-page__header"]}>
        <div className={CatalogPageStyles["catalog-page__heading"]}>
          <a className={CatalogPageStyles["catalog-page__home"]} href="/">На главную</a>
          <h1>Каталог оборудования</h1>
          <p>Каталог оборудования для дробления, сортировки и обогащения. Используйте поиск и категории, чтобы найти подходящую позицию; характеристики, комплектацию и стоимость можно уточнить по запросу.</p>
        </div>
      </header>


      {products === null ? (
        <p className={CatalogPageStyles["catalog-page__message"]}>Загружаем каталог…</p>
      ) : hasError ? (
        <p className={CatalogPageStyles["catalog-page__message"]}>Не удалось загрузить каталог.</p>
      ) : products.length ? (
        <>
          <div className={CatalogPageStyles["catalog-page__controls"]}>
            <label className={CatalogPageStyles["catalog-page__search"]}>
              <span>Поиск по товарам</span>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Название, описание или категория" />
            </label>
            <label className={CatalogPageStyles["catalog-page__sort"]}>
              <span>Сортировка</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="default">По умолчанию</option>
                <option value="title">По названию</option>
                <option value="price-asc">Сначала дешевле</option>
                <option value="price-desc">Сначала дороже</option>
              </select>
            </label>
          </div>
          <button className={CatalogPageStyles["catalog-page__mobile-filter-toggle"]} type="button" aria-expanded={filtersOpen} aria-controls="catalog-filters" onClick={() => setFiltersOpen((open) => !open)}>
            Категории <span>{activeFilterCount}</span>
          </button>
          <div className={CatalogPageStyles["catalog-page__body"]}>
            <aside id="catalog-filters" className={[CatalogPageStyles["catalog-page__filters"], filtersOpen ? CatalogPageStyles["catalog-page__filters--open"] : ''].filter(Boolean).join(' ')} aria-label="Категории каталога">
              <div className={CatalogPageStyles["catalog-page__filters-head"]}>
                <div><h2>Категории</h2><span>{activeFilterCount ? `Выбрано: ${activeFilterCount}` : 'Выберите категорию'}</span></div>
                {hasActiveFilters && <button className={CatalogPageStyles["catalog-page__clear"]} type="button" onClick={clearFilters}>Сбросить</button>}
              </div>
              {categoryRows.length > 0 && <details className={CatalogPageStyles["catalog-page__filter-group"]} open>
                <summary>Категории <span>{selectedCategories.length || 'Все'}</span></summary>
                <div className={CatalogPageStyles["catalog-page__filter-options"]} role="group" aria-label="Категории">
                  {categoryRows.map(({ category, level }) => <label className={CatalogPageStyles["catalog-page__option"]} key={category.id} style={{ paddingLeft: `${level * 16}px` }}>
                    <input type="checkbox" checked={selectedCategories.includes(category.id)} onChange={() => toggleCategory(category.id)} />
                    <span>{category.title}</span>
                  </label>)}
                </div>
              </details>}
            </aside>
            <section className={CatalogPageStyles["catalog-page__results"]} aria-label="Товары каталога">
              <div className={CatalogPageStyles["catalog-page__results-head"]}><p aria-live="polite" aria-atomic="true">Найдено: {filteredProducts.length}</p></div>
              {filteredProducts.length ? (
                <div className={"catalog-page__grid" + " " + CatalogPageStyles["catalog-page__grid"]}>
                  {filteredProducts.map((product, index) => {
                    const category = categories.find((item) => (product.categories || []).includes(item.id));
                    const enters = enteringIds.includes(product.id);
                    return <div className={[CatalogPageStyles["catalog-page__item"], enters ? CatalogPageStyles["catalog-page__item--entering"] : ''].filter(Boolean).join(' ')} style={enters ? { animationDelay: `${Math.min(index, 7) * 42}ms` } : undefined} key={product.id}>
                      <ProductCard product={product} category={category} />
                    </div>;
                  })}
                </div>
              ) : (
                <p className={CatalogPageStyles["catalog-page__message"]}>По выбранным условиям ничего не найдено.</p>
              )}
            </section>
          </div>
        </>
      ) : (
        <p className={CatalogPageStyles["catalog-page__message"]}>В каталоге пока нет опубликованных товаров.</p>
      )}
    </main>
  );
}
