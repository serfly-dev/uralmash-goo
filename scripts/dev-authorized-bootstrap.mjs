import { createServer } from 'node:http';

export function createBootstrap(session, webOrigin, ticket) {
  let used = false;
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.method !== 'GET' || req.headers.host !== `127.0.0.1:${server.address()?.port}` || used || req.headers['sec-fetch-site'] === 'cross-site' || req.url !== `/${ticket}`) {
      res.writeHead(404).end();
      return;
    }
    used = true;
    res.writeHead(303, { 'Set-Cookie': `uralgoo_admin=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=7200`, Location: `${webOrigin}/admin?section=overview` }).end();
    server.close();
  });
  const expiry = setTimeout(() => server.close(), 120_000);
  expiry.unref();
  server.once('close', () => clearTimeout(expiry));
  return server;
}
