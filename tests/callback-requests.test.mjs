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
    const timestamp = new Date().toISOString();
    const insertContent = db.prepare('INSERT INTO admin_content(type, slug, title, payload_json, published, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 0, ?, ?)');
    insertContent.run('products', 'pump', 'Насос', JSON.stringify({variants:[{slug:'model-a', name:'Модель А'}]}), timestamp, timestamp);
    insertContent.run('products', 'plain', 'Двигатель', JSON.stringify({variants:[]}), timestamp, timestamp);
    insertContent.run('services', 'repair', 'Ремонт редуктора', '{}', timestamp, timestamp);
    db.prepare('UPDATE admin_content SET published=0 WHERE slug=?').run('repair');
    insertContent.run('services', 'published-repair', 'Ремонт редуктора', '{}', timestamp, timestamp);
    insertContent.run('products', 'hidden', 'Скрытый товар', JSON.stringify({variants:[]}), timestamp, timestamp);
    db.prepare('UPDATE admin_content SET published=0 WHERE slug=?').run('hidden');
    insertContent.run('products', 'fallback', 'Редуктор', JSON.stringify({variants:[{slug:'without-name'}]}), timestamp, timestamp);
    const scenarios = [
      [{intent:'general', sourcePath:'/contacts'}, 'Общая заявка — заявка со страницы контактов'],
      [{intent:'project', sourcePath:'/'}, 'Обсуждение проекта — заявка с главной страницы'],
      [{intent:'project', sourcePath:'/services'}, 'Обсуждение проекта — заявка со страницы услуг'],
      [{intent:'general', sourcePath:'/other?x=1'}, 'Общая заявка — заявка со страницы /other'],
      [{intent:'repair', serviceSlug:'published-repair', sourcePath:'/services'}, 'Заявка на ремонт: Ремонт редуктора — заявка со страницы услуг'],
      [{intent:'purchase', productSlug:'pump', variantSlug:'model-a'}, 'Интересует покупка: Насос — Модель А'],
      [{intent:'purchase', productSlug:'plain', variantSlug:'default'}, 'Интересует покупка: Двигатель'],
      [{intent:'purchase', productSlug:'fallback', variantSlug:'without-name'}, 'Интересует покупка: Редуктор — without-name'],
      [{intent:'project', serviceSlug:'published-repair', sourcePath:'/services'}, 'Обсуждение проекта: Ремонт редуктора — заявка со страницы услуг'],
      [{intent:'repair', sourcePath:'/catalog/product/pump/model-a'}, 'Заявка на ремонт — заявка со страницы товара или каталога'],
      [{intent:'purchase', sourcePath:'/catalog'}, 'Интересует покупка оборудования — заявка из каталога'],
      [{intent:'general', sourcePath:'/about'}, 'Общая заявка — заявка со страницы о компании'],
      [{intent:'general', sourcePath:'/works'}, 'Общая заявка — заявка со страницы выполненных работ'],
      [{intent:'general', sourcePath:'//external.example'}, 'Общая заявка — заявка с сайта'],
      [{}, 'Общая заявка — заявка с сайта'],
    ];
    for (const [context, expected] of scenarios) {
      db.exec('DELETE FROM callback_rate_events');
      const response = await fetch(`${base}/api/callback`, {method:'POST', headers, body:JSON.stringify({name:'Иван', phone:'+79991234567', consent:true, ...context})});
      assert.equal(response.status, 201);
      const result = await response.json();
      const saved = await fetch(`${base}/api/admin/requests/${result.id}`, {headers:{cookie}});
      const actual = (await saved.json()).subject_title;
      assert.equal(actual, expected);
      console.log(`Тема: ${actual}`);
    }
    db.exec('DELETE FROM callback_rate_events');
    const invalidCases = [
      {intent:'purchase', productSlug:'pump', variantSlug:'missing'},
      {intent:'purchase', productSlug:'missing', variantSlug:'default'},
      {intent:'purchase', productSlug:'hidden', variantSlug:'default'},
      {intent:'purchase', productSlug:'pump'},
      {intent:'purchase', productSlug:'BAD', variantSlug:'default'},
      {intent:'project', serviceSlug:'repair'},
      {intent:'project', serviceSlug:'missing'},
      {intent:'repair', serviceSlug:''},
      {intent:'general', serviceSlug:'published-repair'},
      {intent:'project', productSlug:'pump', variantSlug:'model-a'},
      {intent:'unknown'},
    ];
    for (const context of invalidCases) {
      db.exec('DELETE FROM callback_rate_events');
      const response = await fetch(`${base}/api/callback`, {method:'POST', headers, body:JSON.stringify({name:'Иван', phone:'+79991234567', consent:true, ...context})});
      assert.equal(response.status, 400, JSON.stringify(context));
      console.log(`Отклонено: ${JSON.stringify(context)} — ${response.status}`);
    }
    db.close();
  } finally {
    if (child.exitCode === null) { child.kill(); await new Promise(r => child.once('exit', r)); }
    await rm(dir, { recursive:true, force:true });
  }
});
