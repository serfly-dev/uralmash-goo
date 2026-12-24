import { publicMetadata } from './lib/seo';
import SeoExtras from './components/SeoExtras/SeoExtras';
import HomePageContent from './components/HomePageContent/HomePageContent';
import { getServerPublicData } from './lib/server-public-data';

export const metadata = publicMetadata('Горно-обогатительное оборудование | Уралмаш ГОО', 'Проектирование, изготовление и продажа оборудования и линий для горно-обогатительной отрасли.', '');

export default async function Home() {
  const [products, categories, reviews, works, contacts] = await Promise.all([
    getServerPublicData('/products'),
    getServerPublicData('/categories'),
    getServerPublicData('/reviews'),
    getServerPublicData('/works'),
    getServerPublicData('/contacts'),
  ]);
  return <HomePageContent
    featuredProducts={(products.data || []).filter(item => item.featuredOnHome)}
    extras={<SeoExtras target="home" />}
    categories={categories.data || []}
    reviews={reviews.data || []}
    works={works.data || []}
    contacts={contacts.data || []}
  />;
}
