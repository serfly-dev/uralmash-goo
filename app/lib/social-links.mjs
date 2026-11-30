export function safeSocialUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

export function safeWhatsAppUrl(value) {
  const href = safeSocialUrl(value);
  if (!href) return null;
  const url = new URL(href);
  return url.hostname === 'wa.me' && !url.username && !url.password && !url.port && /^\/\d+$/.test(url.pathname) ? href : null;
}
