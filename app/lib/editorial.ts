import { assertPublicDataAvailable, getServerPublicData } from './server-public-data';

export type Article = {
  id?: number;
  slug: string;
  title: string;
  sort_order?: number;
  updated_at?: string;
  payload?: {
    excerpt?: string;
    body?: string;
    cover?: string;
    coverAlt?: string;
    author?: string;
    reviewer?: string;
    publishedAt?: string;
    seoTitle?: string;
    seoDescription?: string;
    productSlugs?: string[];
    workSlugs?: string[];
    categorySlugs?: string[];
    previousSlugs?: string[];
  };
};

export type Faq = {
  id?: number;
  slug: string;
  title: string;
  sort_order?: number;
  updated_at?: string;
  payload?: { answer?: string; target?: string };
};

export async function getArticles(): Promise<Article[]> {
  const result = await getServerPublicData<Article[]>('/articles');
  assertPublicDataAvailable(result, 'articles');
  return result.data!;
}

export async function getFaqs(): Promise<Faq[]> {
  const result = await getServerPublicData<Faq[]>('/faqs');
  assertPublicDataAvailable(result, 'FAQs');
  return result.data!;
}
