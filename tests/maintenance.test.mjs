import { mailPreload, mailEnv, login } from './helpers/auth.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';

test('maintenance is disabled by default and changes require an authenticated same-origin request', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'maintenance-'));
  await mkdir(join(dir, 'server'));
  await copyFile(resolve('server/index.mjs'), join(dir, 'server/index.mjs'));
  await symlink(resolve('node_modules'), join(dir, 'node_modules'));
  const listener = net.createServer();
  await new Promise((r) => listener.listen(0, '127.0.0.1', r));
  const port = listener.address().port;
  await new Promise((r) => listener.close(r));
  const origin = 'https://example.test', base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['--import', mailPreload, 'server/index.mjs'], { cwd: dir, stdio: 'ignore', env: { ...process.env, NODE_ENV: 'development', API_HOST: '127.0.0.1', API_PORT: String(port), SQLITE_PATH: join(dir, 'test.sqlite'), REQUEST_ENCRYPTION_KEY: 'a'.repeat(64), ADMIN_USERNAME: 'tester', ADMIN_PASSWORD: 'old-password-123', APP_ORIGIN: origin, ...mailEnv(dir) } });
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(`${base}/api/auth/me`); break; } catch { if (i === 99) throw new Error('server did not start'); await new Promise((r) => setTimeout(r, 50)); } }
    const url = `${base}/api/admin/maintenance`, publicUrl = `${base}/api/public/maintenance`;
    assert.deepEqual(await (await fetch(publicUrl)).json(), { enabled: false });
    const headers = { origin, 'content-type': 'application/json' };
    assert.equal((await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ enabled: true }) })).status, 401);
    headers.cookie = await login(base, origin, dir);
    assert.equal((await fetch(url, { method: 'PUT', headers: { ...headers, origin: 'https://evil.test' }, body: JSON.stringify({ enabled: true }) })).status, 403);
    assert.equal((await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ enabled: 'true' }) })).status, 400);
    for (const enabled of [true, false]) {
      assert.equal((await fetch(url, { method: 'PUT', headers, body: JSON.stringify({ enabled }) })).status, 200);
      assert.deepEqual(await (await fetch(publicUrl)).json(), { enabled });
      assert.deepEqual(await (await fetch(url, { headers })).json(), { enabled });
    }
  } finally {
    if (child.exitCode === null) { child.kill(); await new Promise((r) => child.once('exit', r)); }
    await rm(dir, { recursive: true, force: true });
  }
});
