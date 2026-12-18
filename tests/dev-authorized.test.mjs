import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createBootstrap } from '../scripts/dev-authorized-bootstrap.mjs';

function get(port, path, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => {
      res.resume();
      res.once('end', () => resolve(res));
    });
    req.once('error', reject);
    req.end();
  });
}

test('temporary login checks its token and host, blocks cross-site requests, and is one-time', async () => {
  const server = createBootstrap('test-session', 'http://127.0.0.1:12345', 'test-ticket');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  try {
    assert.equal((await get(port, '/wrong')).statusCode, 404);
    assert.equal((await get(port, '/test-ticket', { host: 'evil.example' })).statusCode, 404);
    assert.equal((await get(port, '/test-ticket', { 'sec-fetch-site': 'cross-site' })).statusCode, 404);
    assert.equal((await get(port, '/test-ticket', {}, 'POST')).statusCode, 404);
    const response = await get(port, '/test-ticket');
    assert.equal(response.statusCode, 303);
    assert.equal(response.headers.location, 'http://127.0.0.1:12345/admin?section=overview');
    assert.match(response.headers['set-cookie'][0], /^uralgoo_admin=test-session; HttpOnly; SameSite=Strict; Path=\/; Max-Age=7200$/);
    assert.equal(response.headers['referrer-policy'], 'no-referrer');
    let repeated;
    try { repeated = (await get(port, '/test-ticket')).statusCode; } catch { repeated = 'closed'; }
    assert.notEqual(repeated, 303);
  } finally { server.close(); }
});
