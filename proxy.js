import { NextResponse } from 'next/server';

const maintenancePage = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Техническое обслуживание — Уралмаш ГОО</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f5f7;color:#1d2639;font-family:'IBM Plex Sans',Arial,sans-serif}.wrap{max-width:1280px;min-height:100svh;margin:auto;padding:32px;display:flex;flex-direction:column}header{display:flex;align-items:center;gap:18px;color:#293580;font-weight:700;font-size:18px}header img{width:48px;height:48px;object-fit:contain}header:after{content:'';height:1px;background:#cfd4df;flex:1;margin-left:20px}main{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:56px 0}.label{margin:0 0 24px;color:#293580;font-size:13px;font-weight:700;letter-spacing:.11em;text-transform:uppercase}h1{max-width:1050px;margin:0;font:700 clamp(46px,7vw,94px)/1.06 Manrope,Arial,sans-serif;letter-spacing:-.04em}.description{max-width:610px;margin:26px 0 0;color:#515e72;font-size:clamp(18px,2vw,22px);line-height:1.55}.illustration{width:min(680px,90%);height:clamp(120px,20vw,230px);object-fit:cover;object-position:center 70%;margin-top:24px}footer{border-top:1px solid #cfd4df;padding:20px 0;color:#515e72;font-size:13px}@media(max-width:600px){.wrap{padding:24px 20px}main{padding:64px 0}.label{margin-bottom:20px}header{font-size:16px}header img{width:40px;height:40px}.illustration{width:100%;margin-top:20px}}
</style></head><body><div class="wrap"><header><img src="/logo-reference.png" alt=""><span>Уралмаш ГОО</span></header><main><p class="label">Технические работы</p><h1>Сайт временно недоступен</h1><p class="description">Мы проводим техническое обслуживание. Пожалуйста, зайдите немного позже.</p><img class="illustration" src="/maintenance-illustration.png" alt="Контурное изображение дробильно-сортировочного оборудования"></main><footer>Уралмаш ГОО</footer></div></body></html>`;

export async function proxy(request) {
  const path = request.nextUrl.pathname;
  if (path === '/admin' || path.startsWith('/admin/')) return NextResponse.next();
  try {
    const origin = (process.env.API_INTERNAL_URL || `http://localhost:${process.env.API_PORT || 4000}`).replace(/\/+$/, '');
    const response = await fetch(`${origin}/api/public/maintenance`, { signal: AbortSignal.timeout(2000), cache: 'no-store' });
    if (response.ok && (await response.json()).enabled === true) {
      return new NextResponse(maintenancePage, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Retry-After': '3600' } });
    }
  } catch {
    // Keep the site available if the settings service is temporarily unreachable.
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!api/|_next/|media/|.*\\..*).*)'] };
