import SiteHeader from '../components/SiteHeader/SiteHeader';
import SiteFooter from '../components/SiteFooter/SiteFooter';
import { ArticleList } from '../components/Editorial/Editorial';
import styles from '../components/Editorial/Editorial.module.css';
import { getArticles } from '../lib/editorial';
import { publicMetadata } from '../lib/seo';

export const dynamic = 'force-dynamic';
const metadata = publicMetadata('Статьи об оборудовании | Уралмаш ГОО', 'Материалы о подборе и применении горно-обогатительного оборудования.', '/articles');

export async function generateMetadata() {
  return (await getArticles()).length ? metadata : { ...metadata, robots: { index: false } };
}

export default async function ArticlesPage() {
  const articles = await getArticles();
  return <><SiteHeader /><main className={styles.page}><div className={styles.inner}>
    <nav className={styles.breadcrumbs} aria-label="Хлебные крошки"><a href="/">Главная</a><span aria-hidden="true">/</span><span aria-current="page">Статьи</span></nav>
    <h1 className={styles.heading}>Статьи</h1>
    <p className={styles.intro}>Материалы о выборе оборудования, подготовке сырья и решении производственных задач.</p>
    {articles.length ? <ArticleList items={articles} heading="h2" /> : <p>Пока здесь нет опубликованных статей.</p>}
  </div></main><SiteFooter /></>;
}
