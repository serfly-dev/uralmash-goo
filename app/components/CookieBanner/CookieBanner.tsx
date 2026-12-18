'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import styles from './CookieBanner.module.css';

const CONSENT_KEY = 'analytics-consent-v1';

export default function CookieBanner() {
  const pathname = usePathname();
  const [choice, setChoice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    try { setChoice(localStorage.getItem(CONSENT_KEY)); } catch {}
    setReady(true);
    function sync(event: StorageEvent) {
      if (event.key === CONSENT_KEY || event.key === null) window.location.reload();
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  if (!ready || pathname === '/admin' || pathname.startsWith('/admin/')) return null;

  function choose(value: 'accepted' | 'rejected') {
    try {
      localStorage.setItem(CONSENT_KEY, value);
      window.location.reload();
    } catch { setError(true); }
  }

  if ((choice === 'accepted' || choice === 'rejected') && !editing) {
    return <button type="button" className={styles.settings} onClick={() => setEditing(true)}>Настройки cookie</button>;
  }

  return <aside className={styles.banner} aria-label="Настройки аналитических cookie">
    <p>Мы используем Яндекс Метрику и файлы cookie для анализа посещаемости сайта. Вы можете согласиться или отказаться. Подробнее — в <a href="/privacy-policy">политике обработки персональных данных</a>.</p>
    <div className={styles.actions}>
      <button type="button" onClick={() => choose('accepted')}>Согласен</button>
      <button type="button" onClick={() => choose('rejected')}>Отказаться</button>
    </div>
    {error && <p role="alert">Не удалось сохранить выбор в браузере. Проверьте настройки хранения данных и попробуйте снова.</p>}
  </aside>;
}
