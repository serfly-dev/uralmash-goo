'use client';

import { useEffect, useState } from 'react';
import styles from './settings.module.css';

export default function CookieSettings() {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState('');
  useEffect(() => {
    try { setEnabled(localStorage.getItem('analytics-consent-v1') === 'accepted'); } catch { setStatus('Не удалось прочитать настройки браузера.'); }
  }, []);
  function save() {
    try {
      localStorage.setItem('analytics-consent-v1', enabled ? 'accepted' : 'rejected');
      window.dispatchEvent(new Event('analytics-consent-changed'));
      setStatus('Настройки сохранены.');
    } catch { setStatus('Не удалось сохранить настройки. Проверьте настройки хранения данных в браузере.'); }
  }
  return <main className={styles.page}>
    <a href="/">На главную</a>
    <h1>Настройки cookie</h1>
    <p>Выберите, можно ли использовать Яндекс Метрику для анализа посещаемости сайта. Изменить выбор можно в любой момент.</p>
    <section className={styles.card}>
      <h2>Аналитические cookie</h2>
      <p>Помогают понять, как посетители пользуются сайтом. Без согласия аналитика не включается.</p>
      <label><input type="checkbox" checked={enabled} onChange={(event) => { setEnabled(event.target.checked); setStatus(''); }} /> Разрешить аналитические cookie</label>
    </section>
    <button type="button" onClick={save}>Сохранить настройки</button>
    <p role="status">{status}</p>
    <p>Подробнее — в <a href="/privacy-policy">политике обработки персональных данных</a>.</p>
  </main>;
}
