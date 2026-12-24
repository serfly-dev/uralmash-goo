import { notFound } from 'next/navigation';
import { publicMetadata } from '../../lib/seo';
import { assertPublicDataAvailable, getServerPublicData, getSiteUrl } from '../../lib/server-public-data';
import { catalogGroups, groupProducts, withUnit } from '../../lib/catalog-seo';
import type { ProductRecord, CharacteristicValue } from '../../components/ProductCard/ProductCard';
import ProductCard from '../../components/ProductCard/ProductCard';
import { RequestButton } from '../../components/RequestModal/RequestModal';
import SeoExtras from '../../components/SeoExtras/SeoExtras';
import styles from '../../components/CatalogGroup/CatalogGroup.module.css';

export const dynamic = 'force-dynamic';
type Params = { params: Promise<{ slug: string }> };

async function getGroup(slug: string) {
  const group = catalogGroups.find((item) => item.slug === slug);
  if (!group) notFound();
  const result = await getServerPublicData<ProductRecord[]>('/products');
  assertPublicDataAvailable(result, 'catalog group products');
  const products = groupProducts(slug, result.data || []);
  if (!products.length) notFound();
  const custom = result.data?.find(item => item.slug === 'proizvodstvo-konveyernogo-oborudovaniya-205683526');
  return { group, products, custom };
}

export async function generateMetadata({ params }: Params) {
  const { slug } = await params;
  const { group } = await getGroup(slug);
  return publicMetadata(`${group.title} — каталог | Уралмаш ГОО`, group.description, `/catalog/${group.slug}`);
}

function format(value: CharacteristicValue | undefined, unit?: string) {
  if (value === undefined || value === null || value === '') return 'Уточняйте';
  return withUnit(value, unit);
}

function characteristic(product: ProductRecord, pattern: RegExp, specs: Array<{title: string; payload?: {unit?: string}}>) {
  const variant = product.variants?.[0];
  const pairs = Object.entries(variant?.characteristics && Object.keys(variant.characteristics).length ? variant.characteristics : product.characteristics || {});
  const match = pairs.find(([key]) => pattern.test(key));
  if (match) return format(match[1], specs.find((item) => item.title === match[0])?.payload?.unit);
  if (pattern.test('Мощность')) return product.title.match(/\d+(?:[.,]\d+)?\s*кВт/i)?.[0] || '—';
  if (pattern.test('Производительность')) return product.title.match(/(?:до )?\d+(?:[.,]\d+)?(?:[–-]\d+(?:[.,]\d+)?)?\s*(?:т|кг|м³|куб\. м)\/ч/i)?.[0] || '—';
  return '—';
}

type Column = [label: string, match: RegExp];
const feed: Column = ['Размер сырья', /(?:крупность|размер).*(?:исходн|входн|питан)/i];
const columns: Record<string, Column[]> = {
  'shchekovye-drobilki': [
    ['Материал', /^(?:материал|применение|перерабатываемый материал)/i],
    ['Приёмное отверстие', /^при[её]мное отверстие/i], feed,
    ['Выходная фракция', /(?:крупность|размер|фракция).*выход/i],
  ],
  grokhoty: [
    ['Ярусы', /(?:число|количество) ярусов/i],
    ['Сита', /размер.*сит|количество комплектов сит/i], feed,
    ['Фракция', /крупность разделения|размер фракции/i],
  ],
  'kontsentratsionnye-stoly': [
    ['Площадь деки', /площадь дек/i], ['Частота колебаний', /частота (колебаний|хода)/i], feed,
  ],
  'lentochnye-konveyery': [
    ['Ширина ленты', /ширина ленты/i], ['Длина', /^длина/i], ['Назначение', /назначение/i],
  ],
};

export default async function CatalogGroupRoute({ params }: Params) {
  const { slug } = await params;
  const { group, products, custom } = await getGroup(slug);
  const specsResult = await getServerPublicData<Array<{title: string; payload?: {unit?: string}}>>('/specifications');
  const specs = specsResult.data || [];
  const metrics: Column[] = [...columns[slug], ['Производительность', /производительност/i], ['Мощность', /мощност/i]];
  const visible = metrics.filter(([, pattern]) => products.some(item => characteristic(item, pattern, specs) !== '—'));
  const siteUrl = getSiteUrl();
  const breadcrumbs = siteUrl ? { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Главная', item: siteUrl },
    { '@type': 'ListItem', position: 2, name: 'Каталог', item: `${siteUrl}/catalog` },
    { '@type': 'ListItem', position: 3, name: group.title, item: `${siteUrl}/catalog/${slug}` },
  ] } : null;
  return <main className={styles.page}>
    {breadcrumbs && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs).replace(/</g, '\\u003c') }} />}
    <div className={styles.inner}>
      <nav className={styles.breadcrumbs} aria-label="Хлебные крошки"><a href="/">Главная</a><span> / </span><a href="/catalog">Каталог</a><span> / </span><span aria-current="page">{group.title}</span></nav>
      <header className={styles.header}><h1>{group.title}</h1><p>{group.description}</p></header>
      <section aria-labelledby="compare-title" className={styles.section}>
        <h2 id="compare-title">Сравнение моделей</h2>
        {slug === 'lentochnye-konveyery'
          ? <p>Для подбора укажите длину трассы, перепад высот, материал и объём подачи. {custom && <a href={`/catalog/product/${custom.slug}/${custom.variants?.[0]?.slug || 'default'}`}>Изготовление конвейера по техническому заданию</a>}</p>
          : <p>Сравнивайте производительность в одинаковых единицах. Для пересчёта м³/ч в т/ч нужна насыпная плотность сырья.</p>}
        <div className={styles.tableWrap} role="region" tabIndex={0} aria-label="Сравнение моделей, таблица с горизонтальной прокруткой">
          <table><thead><tr><th scope="col">Модель</th>{visible.map(([label]) => <th key={label} scope="col">{label}</th>)}<th scope="col">Цена</th></tr></thead><tbody>
            {products.map((product) => <tr key={product.id}><th scope="row"><a href={`/catalog/product/${encodeURIComponent(product.slug)}/${encodeURIComponent(product.variants?.[0]?.slug || 'default')}`}>{product.title}</a></th>{visible.map(([label, pattern]) => <td key={label}>{characteristic(product, pattern, specs)}</td>)}<td>{product.priceFromRub != null ? `${product.priceIsFrom !== false ? 'от ' : ''}${new Intl.NumberFormat('ru-RU').format(product.priceFromRub)} ₽` : 'По запросу'}</td></tr>)}
          </tbody></table>
        </div>
      </section>
      <section aria-labelledby="products-title" className={styles.section}><h2 id="products-title">Оборудование</h2><div className={styles.grid}>{products.map((product) => <ProductCard key={product.id} product={product} />)}</div></section>
      <SeoExtras target={`category:${slug}`} productSlugs={products.map(item => item.slug)} />
      <section className={styles.contact}><h2>Поможем подобрать оборудование</h2><p>Опишите материал, требуемую производительность и условия работы. Мы уточним параметры и подготовим расчёт.</p><RequestButton intent="general" className={styles.button}>Подобрать оборудование</RequestButton></section>
    </div>
  </main>;
}
