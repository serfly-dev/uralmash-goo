import SiteHeader from '../components/SiteHeader/SiteHeader';
import SiteFooter from '../components/SiteFooter/SiteFooter';
import CookieSettings from './settings';

export const metadata = { title: 'Настройки cookie | Уралмаш ГОО', robots: { index: false } };

export default function CookieSettingsPage() {
  return <><SiteHeader /><CookieSettings /><SiteFooter /></>;
}
