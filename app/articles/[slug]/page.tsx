import { notFound, permanentRedirect } from 'next/navigation';
import SiteHeader from '../../components/SiteHeader/SiteHeader';
import SiteFooter from '../../components/SiteFooter/SiteFooter';
import { RequestButton } from '../../components/RequestModal/RequestModal';
import { ArticleBody, articleImageUrl } from '../../components/Editorial/Editorial';
import styles from '../../components/Editorial/Editorial.module.css';
import { getArticles, type Article } from '../../lib/editorial';
import { publicMetadata } from '../../lib/seo';
import { getServerPublicData, getSiteUrl } from '../../lib/server-public-data';
import { catalogGroups, groupProducts } from '../../lib/catalog-seo';
import type { ProductRecord } from '../../components/ProductCard/ProductCard';

type Work = { slug: string; title: string };
type Props = { params: Promise<{ slug: string }> };
export const dynamic = 'force-dynamic';

async function findArticle(slug: string): Promise<Article> {
  const articles = await getArticles();
  const current = articles.find((item) => item.slug === slug);
  if (current) return current;
  const moved = articles.find((item) => item.payload?.previousSlugs?.includes(slug));
  if (moved) permanentRedirect(`/articles/${encodeURIComponent(moved.slug)}`);
  notFound();
}

export async function generateMetadata({ params }: Props) {
  const article = await findArticle((await params).slug);
  const metadata = publicMetadata(article.payload?.seoTitle?.trim() || `${article.title} | Уралмаш ГОО`, article.payload?.seoDescription?.trim() || article.payload?.excerpt?.trim() || article.title, `/articles/${encodeURIComponent(article.slug)}`);
  const image = articleImageUrl(article.payload?.cover);
  const siteUrl = getSiteUrl();
  const images = image && siteUrl ? [{ url: new URL(article.payload!.cover!, siteUrl).href, alt: article.payload?.coverAlt || article.title }] : metadata.openGraph.images;
  return { ...metadata, openGraph: { ...metadata.openGraph, type: 'article' as const, images }, twitter: { ...metadata.twitter, images: images.map(item => item.url) } };
}

function date(value?: string) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return null;
  return { iso: parsed.toISOString(), label: new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow' }).format(parsed) };
}

export default async function ArticlePage({ params }: Props) {
  const article = await findArticle((await params).slug);
  const content = article.payload || {};
  const [productsResult, worksResult] = await Promise.all([
    getServerPublicData<ProductRecord[]>('/products'),
    getServerPublicData<Work[]>('/works'),
  ]);
  const products = (productsResult.data || []).filter((item) => content.productSlugs?.includes(item.slug));
  const works = (worksResult.data || []).filter((item) => content.workSlugs?.includes(item.slug));
  const groups = catalogGroups.filter((item) => content.categorySlugs?.includes(item.slug) && groupProducts(item.slug, productsResult.data || []).length);
  const published = date(content.publishedAt);
  const updated = date(article.updated_at);
  const siteUrl = getSiteUrl();
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    ...(content.excerpt ? { description: content.excerpt } : {}),
    ...(published ? { datePublished: published.iso } : {}),
    ...(updated ? { dateModified: updated.iso } : {}),
    ...(content.author ? { author: { '@type': 'Organization', name: content.author } } : {}),
    ...(siteUrl && articleImageUrl(content.cover) ? { image: `${siteUrl}${content.cover}` } : {}),
  };
  return <><SiteHeader /><main className={styles.page}><div className={styles.inner}>
    <nav className={styles.breadcrumbs} aria-label="Хлебные крошки"><a href="/">Главная</a><span aria-hidden="true">/</span><a href="/articles">Статьи</a><span aria-hidden="true">/</span><span aria-current="page">{article.title}</span></nav>
    <article className={styles.article}>
      <h1 className={styles.heading}>{article.title}</h1>
      {content.excerpt && <p className={styles.intro}>{content.excerpt}</p>}
      {(published || updated || content.author || content.reviewer) && <div className={styles.meta}>
        {published && <span>Опубликовано <time dateTime={published.iso}>{published.label}</time></span>}
        {updated && updated.label !== published?.label && <span>Обновлено <time dateTime={updated.iso}>{updated.label}</time></span>}
        {content.author && <span>Автор: {content.author}</span>}{content.reviewer && <span>Проверил: {content.reviewer}</span>}
      </div>}
      {articleImageUrl(content.cover) && <img className={styles.cover} src={articleImageUrl(content.cover)} alt={content.coverAlt || article.title} />}
      <ArticleBody body={content.body || ''} />
      {(products.length > 0 || works.length > 0 || groups.length > 0) && <section className={styles.related} aria-labelledby="related-heading"><h2 id="related-heading">По теме</h2><ul>
        {groups.map((item) => <li key={`c-${item.slug}`}><a href={`/catalog/${encodeURIComponent(item.slug)}`}>{item.title}</a></li>)}
        {products.map((item) => <li key={`p-${item.slug}`}><a href={`/catalog/product/${encodeURIComponent(item.slug)}/${encodeURIComponent(item.variants?.[0]?.slug || 'default')}`}>{item.title}</a></li>)}
        {works.map((item) => <li key={`w-${item.slug}`}><a href={`/works/${encodeURIComponent(item.slug)}`}>{item.title}</a></li>)}
      </ul></section>}
      <section className={styles.cta}><h2>Поможем подобрать оборудование</h2><p>Расскажите о материале и задаче. Уточним параметры для расчёта.</p><RequestButton>Обсудить задачу</RequestButton></section>
    </article>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }} />
  </div></main><SiteFooter /></>;
}
