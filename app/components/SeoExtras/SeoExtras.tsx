import { ArticleList, FaqList } from '../Editorial/Editorial';
import { getArticles, getFaqs } from '../../lib/editorial';
import { getServerPublicData } from '../../lib/server-public-data';
import type { ProductRecord } from '../ProductCard/ProductCard';
import styles from './SeoExtras.module.css';

type Related = { slug: string; title: string; payload?: { productSlugs?: string[] } };

async function linkedPages(path: 'services' | 'works', slugs: string[]) {
  const { data } = await getServerPublicData<Related[]>('/' + path);
  return (data || []).filter(item => item.payload?.productSlugs?.some(value => slugs.includes(value)))
    .map(item => ({ title: item.title, href: '/' + path + '/' + encodeURIComponent(item.slug) }));
}

export async function RelatedEquipment({ slugs }: { slugs?: string[] }) {
  if (!slugs?.length) return null;
  const { data } = await getServerPublicData<ProductRecord[]>('/products');
  const products = (data || []).filter(item => slugs.includes(item.slug));
  if (!products.length) return null;
  return <section className={styles.block}>
    <h2>Оборудование по теме</h2>
    <ul className={styles.links}>{products.map(item => <li key={item.slug}>
      <a href={`/catalog/product/${encodeURIComponent(item.slug)}/${encodeURIComponent(item.variants?.[0]?.slug || 'default')}`}>{item.title}</a>
    </li>)}</ul>
  </section>;
}

export default async function SeoExtras({ target, productSlugs = [] }: { target: string; productSlugs?: string[] }) {
  const [type, slug] = target.split(':');
  const home = type === 'home';
  const [questions, articles, services, works] = await Promise.all([
    getFaqs().catch(() => []), getArticles().catch(() => []),
    type === 'product' ? linkedPages('services', [slug]) : [],
    home ? [] : linkedPages('works', type === 'product' ? [slug] : productSlugs),
  ]);
  const faq = questions.filter(item => item.payload?.target === target).map(item => {
    const answer = item.payload?.answer || '';
    if (!answer.includes('/articles/')) return item;
    return { ...item, payload: { ...item.payload, answer: answer.replace(/\[([^\]]+)\]\(\/articles\/([a-z0-9-]+)\)/g, (link, label, slug) => {
      const current = articles.find(article => article.slug === slug || article.payload?.previousSlugs?.includes(slug));
      return current ? '[' + label + '](/articles/' + current.slug + ')' : label;
    }) } };
  });
  const related = home ? articles.slice(0, 3) : articles.filter(item =>
    (type === 'category' ? item.payload?.categorySlugs : item.payload?.productSlugs)?.includes(slug));
  const links = [...services.slice(0, 2), ...works.slice(0, 2)];
  if (!faq.length && !related.length && !links.length) return null;
  return <div className={home ? styles.home : styles.extras}>
    {links.length > 0 && <section className={styles.block}>
      <h2>{services.length ? 'Услуги и проекты по теме' : 'Проекты по теме'}</h2>
      <ul className={styles.links}>{links.map(link => <li key={link.href}><a href={link.href}>{link.title}</a></li>)}</ul>
    </section>}
    {related.length > 0 && <section className={styles.block}>
      <div className={styles.head}><h2>{home ? 'Статьи' : 'Читайте по теме'}</h2><a href="/articles">Все статьи →</a></div>
      <ArticleList items={related} />
    </section>}
    {faq.length > 0 && <section className={styles.block}>
      <h2>Частые вопросы</h2>
      <FaqList items={faq} />
    </section>}
  </div>;
}
