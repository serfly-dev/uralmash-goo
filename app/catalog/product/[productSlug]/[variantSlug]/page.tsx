import { publicMetadata } from '../../../../lib/seo';
import { notFound } from 'next/navigation';
import ProductPageContent, { type ProductPageInitialData } from '../../../../components/ProductPageContent/ProductPageContent';
import type { FilterSpecification } from '../../../../components/CatalogPage/CatalogPage';
import { getProductImage, type ProductRecord, type ProductCategory } from '../../../../components/ProductCard/ProductCard';
import { catalogGroups, groupProducts, productDisplayName } from '../../../../lib/catalog-seo';
import { assertPublicDataAvailable, getServerPublicData, getSiteUrl } from '../../../../lib/server-public-data';
import SeoExtras from '../../../../components/SeoExtras/SeoExtras';

export const dynamic = 'force-dynamic';

type ProductResponse = { product: ProductPageInitialData['product']; variant: ProductPageInitialData['variant'] };

async function loadProduct(productSlug: string, variantSlug: string): Promise<ProductPageInitialData | null> {
  const productPath = `/products/${encodeURIComponent(productSlug)}/variants/${encodeURIComponent(variantSlug)}`;
  const [productResult, categoriesResult, productsResult, specificationsResult] = await Promise.all([
    getServerPublicData<ProductResponse>(productPath),
    getServerPublicData<ProductCategory[]>('/categories'),
    getServerPublicData<ProductRecord[]>('/products'),
    getServerPublicData<FilterSpecification[]>('/specifications'),
  ]);
  if (productResult.status === 404) return null;
  assertPublicDataAvailable(productResult, 'product variant');
  const { product, variant } = productResult.data!;
  const candidates = (productsResult.data || []).filter((item) => item.id !== product.id && item.slug !== product.slug);
  const matchedGroups = catalogGroups.filter((group) => groupProducts(group.slug, [product]).length);
  const sameGroup = new Set(matchedGroups.flatMap((group) => groupProducts(group.slug, candidates).map((item) => item.id)));
  const related = candidates.filter((item) => sameGroup.has(item.id) || item.categories?.some((id) => product.categories?.includes(id)))
    .sort((a, b) => Number(sameGroup.has(b.id)) - Number(sameGroup.has(a.id))).slice(0, 3);
  return { product, variant, categories: categoriesResult.data || [], products: related, specifications: specificationsResult.data || [] };
}

export async function generateMetadata({ params }: { params: Promise<{ productSlug: string; variantSlug: string }> }) {
  const { productSlug, variantSlug } = await params;
  const data = await loadProduct(productSlug, variantSlug);
  if (!data) notFound();
  const { product, variant } = data;
  const name = productDisplayName(product, variant);
  const title = variant.seoTitle?.trim() || (variant.name ? name : product.seoTitle?.trim()) || name;
  const copy = product.description?.trim().replace(/^Производитель\s*\n/i, '') || '';
  const fallback = copy || 'Характеристики, комплектация и стоимость оборудования по запросу.';
  const description = variant.seoDescription?.trim() || (variant.name
    ? name + '. ' + (product.seoDescription?.trim() || fallback)
    : product.seoDescription?.trim() || (copy.startsWith(name) ? copy : name + '. ' + fallback));
  return publicMetadata(title, description, `/catalog/product/${encodeURIComponent(productSlug)}/${encodeURIComponent(variantSlug)}`);
}

export default async function ProductRoute({ params }: { params: Promise<{ productSlug: string; variantSlug: string }> }) {
  const { productSlug, variantSlug } = await params;
  const data = await loadProduct(productSlug, variantSlug);
  if (!data) notFound();
  const siteUrl = getSiteUrl();
  const name = productDisplayName(data.product, data.variant);
  const image = getProductImage(data.product, data.variant);
  const imagePath = /\.(mp4|webm|mov)(?:[?#]|$)/i.test(image) ? `${image}/poster` : image;
  const imageUrl = siteUrl && imagePath.startsWith('/media/') ? `${siteUrl}${imagePath}` : imagePath.startsWith('https://') ? imagePath : undefined;
  const productSchema = {
    '@context': 'https://schema.org', '@type': 'Product', name,
    ...(data.product.description?.trim() ? { description: data.product.description.trim() } : {}),
    ...(imageUrl ? { image: imageUrl } : {}),
    ...(siteUrl && data.product.priceIsFrom === false && data.variant.priceRub > 0 ? {
      offers: { '@type': 'Offer', priceCurrency: 'RUB', price: data.variant.priceRub,
        url: siteUrl + '/catalog/product/' + encodeURIComponent(productSlug) + '/' + encodeURIComponent(variantSlug) },
    } : {}),
  };
  const group = catalogGroups.find((item) => groupProducts(item.slug, [data.product]).length);
  const crumbItems = [
    { name: 'Главная', path: '' }, { name: 'Каталог', path: '/catalog' },
    ...(group ? [{ name: group.title, path: `/catalog/${group.slug}` }] : []),
    { name, path: `/catalog/product/${encodeURIComponent(productSlug)}/${encodeURIComponent(variantSlug)}` },
  ];
  const breadcrumbs = siteUrl ? { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbItems.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, item: `${siteUrl}${item.path}` })) } : null;
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema).replace(/</g, '\\u003c') }} />
    {breadcrumbs && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs).replace(/</g, '\\u003c') }} />}
    <ProductPageContent productSlug={productSlug} variantSlug={variantSlug} initialData={data} extras={<SeoExtras target={`product:${productSlug}`} />} />
  </>;
}
