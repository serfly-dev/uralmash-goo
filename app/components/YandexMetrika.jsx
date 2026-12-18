'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

const COUNTER_ID = 115195230;

export default function YandexMetrika() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const previous = useRef(null);
  const active = useRef(false);
  const search = searchParams.toString();
  const [consentVersion, setConsentVersion] = useState(0);

  useEffect(() => {
    const update = () => setConsentVersion((version) => version + 1);
    window.addEventListener('analytics-consent-changed', update);
    return () => window.removeEventListener('analytics-consent-changed', update);
  }, []);

  useEffect(() => {
    if (!pathname) return;
    let consent = false;
    try { consent = localStorage.getItem('analytics-consent-v1') === 'accepted'; } catch {}
    if (!consent) {
      if (active.current) window.ym(COUNTER_ID, 'destruct');
      active.current = false;
      previous.current = null;
      return;
    }
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      if (active.current) window.ym(COUNTER_ID, 'destruct');
      active.current = false;
      previous.current = null;
      return;
    }

    if (!window.ym) {
      const ym = (...args) => { (ym.a = ym.a || []).push(args); };
      ym.l = Date.now();
      window.ym = ym;
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://mc.yandex.ru/metrika/tag.js?id=${COUNTER_ID}`;
      document.head.appendChild(script);
    }
    if (!active.current) {
      window.ym(COUNTER_ID, 'init', { defer: true, clickmap: true, trackLinks: true, accurateTrackBounce: true, webvisor: true });
      active.current = true;
    }
    const params = new URLSearchParams(search);
    const safeParams = new URLSearchParams();
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'yclid']) {
      for (const value of params.getAll(key)) safeParams.append(key, value);
    }
    const url = `${window.location.origin}${pathname}${safeParams.size ? `?${safeParams}` : ''}`;
    if (previous.current !== url) {
      window.ym(COUNTER_ID, 'hit', url);
      previous.current = url;
    }
  }, [pathname, search, consentVersion]);

  return null;
}
