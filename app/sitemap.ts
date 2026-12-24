import { catalogGroups, groupProducts } from './lib/catalog-seo';
import type { ProductRecord } from './components/ProductCard/ProductCard';
import { getArticles } from './lib/editorial';
import type { MetadataRoute } from 'next';
import { assertPublicDataAvailable, getServerPublicData, getSiteUrl } from './lib/server-public-data';

export const dynamic = 'force-dynamic';

type Product = ProductRecord & { updatedAt?: string };
type PublishedContent = { slug: string; updated_at?: string };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  if (!siteUrl) throw new Error('A public HTTPS site origin is required to generate the sitemap.');
  const [products, services, works, articles] = await Promise.all([
    getServerPublicData<Product[]>('/products'),
    getServerPublicData<PublishedContent[]>('/services'),
    getServerPublicData<PublishedContent[]>('/works'),
    getArticles(),
  ]);
  assertPublicDataAvailable(products, 'sitemap products');
  assertPublicDataAvailable(services, 'sitemap services');
  assertPublicDataAvailable(works, 'sitemap works');
  const fixedRoutes = ['', '/about', '/catalog', '/services', '/works', '/contacts', '/privacy-policy'];
  if (articles.length) fixedRoutes.push('/articles');
  for (const group of catalogGroups) {
    if (groupProducts(group.slug, products.data!).length) fixedRoutes.push('/catalog/' + group.slug);
  }
  return [
    ...articles.map(article => ({
      url: siteUrl + '/articles/' + encodeURIComponent(article.slug),
      ...(article.updated_at ? { lastModified: article.updated_at } : {}),
    })),
    ...fixedRoutes.map((path) => ({ url: `${siteUrl}${path}`, changeFrequency: 'monthly' as const })),
    ...products.data!.flatMap((product) => (product.variants?.length ? product.variants : [{ slug: 'default' }]).map((variant) => ({
      url: `${siteUrl}/catalog/product/${encodeURIComponent(product.slug)}/${encodeURIComponent(variant.slug)}`,
      ...(product.updatedAt ? { lastModified: product.updatedAt } : {}),
      changeFrequency: 'monthly' as const,
    }))),
    ...services.data!.map((service) => ({
      url: `${siteUrl}/services/${encodeURIComponent(service.slug)}`,
      ...(service.updated_at ? { lastModified: service.updated_at } : {}),
      changeFrequency: 'monthly' as const,
    })),
    ...works.data!.map((work) => ({
      url: `${siteUrl}/works/${encodeURIComponent(work.slug)}`,
      ...(work.updated_at ? { lastModified: work.updated_at } : {}),
      changeFrequency: 'monthly' as const,
    })),
  ];
}
