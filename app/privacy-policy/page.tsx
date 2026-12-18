import SiteHeader from '../components/SiteHeader/SiteHeader';
import SiteFooter from '../components/SiteFooter/SiteFooter';
import { getServerPublicData } from '../lib/server-public-data';
import { publicMetadata } from '../lib/seo';
import styles from './privacy-policy.module.css';

export const metadata = publicMetadata('Политика обработки персональных данных | Уралмаш ГОО', 'Политика обработки персональных данных ООО «Уралмаш ГОО».', '/privacy-policy');

export default async function PrivacyPolicyPage() {
  const result = await getServerPublicData<{ text: string }>('/privacy-policy');
  return <>
    <SiteHeader />
    <main className={styles.page}>
      <h1>Политика обработки персональных данных</h1>
      {result.data?.text ? <div className={styles.text}>{result.data.text}</div> : <p>{result.status === 200 ? 'Текст политики пока не опубликован.' : 'Не удалось загрузить текст политики. Попробуйте позже.'}</p>}
      <section className={styles.analytics} aria-labelledby="analytics-heading">
        <h2 id="analytics-heading">Файлы cookie и Яндекс Метрика</h2>
        <p>С вашего согласия сайт использует сервис «Яндекс Метрика» для сбора статистики посещений и улучшения работы сайта. Сервис может обрабатывать файлы cookie, сведения об устройстве и браузере, IP-адрес, адреса посещённых страниц и действия на сайте. Данные обрабатываются с использованием сервиса Яндекса; подробнее — в <a href="https://yandex.ru/legal/confidential/ru/">политике конфиденциальности Яндекса</a>.</p>
        <p>Вы можете согласиться на использование аналитики или отказаться в уведомлении на сайте. Выбор можно изменить позже в настройках cookie. При отказе сервис аналитики не загружается.</p>
      </section>
    </main>
    <SiteFooter />
  </>;
}
