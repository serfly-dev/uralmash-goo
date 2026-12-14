import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import net from 'node:net';

test('callback limits and unreadable records do not hide readable requests', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'callback-'));
  await mkdir(join(dir, 'server'));
  await copyFile(resolve('server/index.mjs'), join(dir, 'server/index.mjs'));
  await symlink(resolve('node_modules'), join(dir, 'node_modules'));
  const listener = net.createServer();
  await new Promise(r => listener.listen(0, '127.0.0.1', r));
  const port = listener.address().port;
  await new Promise(r => listener.close(r));
  const origin = 'https://example.test', base = `http://127.0.0.1:${port}`, path = join(dir, 'test.sqlite');
  const child = spawn(process.execPath, ['server/index.mjs'], { cwd: dir, env: { ...process.env, NODE_ENV:'development', API_HOST:'127.0.0.1', API_PORT:String(port), SQLITE_PATH:path, REQUEST_ENCRYPTION_KEY:'a'.repeat(64), ADMIN_USERNAME:'tester', ADMIN_PASSWORD:'old-password-123', APP_ORIGIN:origin, MAIL_NOTIFICATIONS_ENABLED:'false' }, stdio:'ignore' });
  try {
    let ready = false;
    for (let i=0; i<100; i++) { try { await fetch(`${base}/api/auth/me`); ready = true; break; } catch { await new Promise(r => setTimeout(r, 50)); } }
    assert.ok(ready, 'server started');
    const db = new DatabaseSync(path);
    const token = 'test-session';
    db.prepare('INSERT INTO admin_sessions VALUES (?, ?, ?)').run(createHash('sha256').update(token).digest('hex'), new Date().toISOString(), new Date(Date.now()+3600000).toISOString());
    const headers = { origin, 'content-type':'application/json' };
    const send = async (name, message) => {
      db.exec('DELETE FROM callback_rate_events');
      return fetch(`${base}/api/callback`, { method:'POST', headers, body:JSON.stringify({name, message, phone:'+79991234567', consent:true}) });
    };
    const created = await send('И'.repeat(50), 'А'.repeat(100));
    assert.equal(created.status, 201);
    const { id } = await created.json();
    assert.equal((await send('И'.repeat(51), '')).status, 400);
    assert.equal((await send('Иван', 'А'.repeat(101))).status, 400);
    const now = new Date().toISOString();
    db.prepare("INSERT INTO callback_requests (name, phone, encrypted_payload, created_at, updated_at) VALUES ('', '', 'invalid', ?, ?)").run(now, now);
    const cookie = `uralgoo_admin=${token}`;
    const listResponse = await fetch(`${base}/api/admin/requests`, { headers:{cookie} });
    assert.equal(listResponse.status, 200);
    const list = await listResponse.json();
    assert.equal(list.length, 2);
    assert.equal(list[0].unavailable, true);
    assert.equal(list[1].name, 'И'.repeat(50));
    const detail = await fetch(`${base}/api/admin/requests/${id}`, { headers:{cookie} });
    assert.equal((await detail.json()).message, 'А'.repeat(100));
    const invalid = await fetch(`${base}/api/admin/requests/${list[0].id}`, { headers:{cookie} });
    assert.match((await invalid.json()).error, /расшифровать/);
    db.close();
  } finally {
    if (child.exitCode === null) { child.kill(); await new Promise(r => child.once('exit', r)); }
    await rm(dir, { recursive:true, force:true });
  }
});
