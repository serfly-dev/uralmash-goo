import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { mailPreload, mailEnv, login } from './helpers/auth.mjs';

test('product passport upload, publication and semantic PDF link', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'passport-'));
  await mkdir(join(dir, 'server'));
  await copyFile(resolve('server/index.mjs'), join(dir, 'server/index.mjs'));
  await symlink(resolve('node_modules'), join(dir, 'node_modules'));
  const listener = net.createServer();
  await new Promise(r => listener.listen(0, '127.0.0.1', r));
  const port = listener.address().port;
  await new Promise(r => listener.close(r));
  const origin = 'https://example.test', base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['--import', mailPreload, 'server/index.mjs'], { cwd:dir, stdio:'ignore', env:{...process.env, NODE_ENV:'development', API_HOST:'127.0.0.1', API_PORT:String(port), SQLITE_PATH:join(dir,'test.sqlite'), REQUEST_ENCRYPTION_KEY:'a'.repeat(64), ADMIN_USERNAME:'tester', ADMIN_PASSWORD:'old-password-123', APP_ORIGIN:origin, ...mailEnv(dir)} });
  try {
    for (let i=0; i<100; i++) { try { await fetch(`${base}/api/health`); break; } catch { await new Promise(r => setTimeout(r, 50)); } }
    const cookie = await login(base, origin, dir);
    const pdf = Buffer.from('%PDF-1.4\nexample\n%%EOF');
    const headers = { origin, cookie, 'content-type':'application/pdf' };
    assert.equal((await fetch(`${base}/api/admin/media`, {method:'POST',headers,body:'invalid'})).status, 415);
    const response = await fetch(`${base}/api/admin/media`, {method:'POST',headers,body:pdf});
    assert.equal(response.status, 201);
    const uploaded = await response.json();
    const create = await fetch(`${base}/api/admin/content/products`, {method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({title:'Дробилка ЩДС',slug:'crusher',payload:{passport:uploaded.url,variants:[]},published:true})});
    assert.equal(create.status, 201);
    const data = await (await fetch(`${base}/api/public/products/crusher/variants/default`)).json();
    assert.equal(data.product.passport, uploaded.url);
    const file = await fetch(`${base}${uploaded.url}/${encodeURIComponent('Паспорт Дробилка ЩДС.pdf')}`);
    assert.equal(file.status, 200);
    assert.match(file.headers.get('content-disposition'), /%D0%9F%D0%B0%D1%81%D0%BF%D0%BE%D1%80%D1%82/);
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), pdf);
    assert.equal((await fetch(`${base}/api/admin/media/${uploaded.id}`, {method:'DELETE',headers:{origin,cookie}})).status, 409);
  } finally {
    child.kill(); await new Promise(r => child.once('exit', r));
    await rm(dir, {recursive:true,force:true});
  }
});
