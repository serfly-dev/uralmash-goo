import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, symlink, rm, readFile, unlink, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import net from 'node:net';
import { mailPreload, mailEnv, login } from './helpers/auth.mjs';

test('video previews, silent delivery and safe media cleanup', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'media-test-'));
  await mkdir(join(dir, 'server'));
  await copyFile(resolve('server/index.mjs'), join(dir, 'server/index.mjs'));
  await symlink(resolve('node_modules'), join(dir, 'node_modules'));
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=c=red:s=64x64:d=1','-f','lavfi','-i','sine=frequency=1000:duration=1','-c:v','libx264','-c:a','aac','-shortest',join(dir,'sample.mp4')]);
  const listener = net.createServer();
  await new Promise(r => listener.listen(0, '127.0.0.1', r));
  const port = listener.address().port;
  await new Promise(r => listener.close(r));
  const origin = 'https://example.test', base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, ['--import', mailPreload, 'server/index.mjs'], {cwd:dir,stdio:'ignore',env:{...process.env,NODE_ENV:'development',API_HOST:'127.0.0.1',API_PORT:String(port),SQLITE_PATH:join(dir,'test.sqlite'),REQUEST_ENCRYPTION_KEY:'a'.repeat(64),ADMIN_USERNAME:'tester',ADMIN_PASSWORD:'old-password-123',APP_ORIGIN:origin,...mailEnv(dir)}});
  try {
    for (let i=0;i<100;i++) { try { await fetch(`${base}/api/health`); break; } catch { await new Promise(r=>setTimeout(r,50)); } }
    assert.equal((await fetch(`${base}/api/admin/media-storage`)).status,401);
    assert.equal((await fetch(`${base}/api/admin/media-cleanup`, {method:'POST',headers:{origin}})).status,401);
    const cookie = await login(base, origin, dir);
    assert.equal((await fetch(`${base}/api/admin/media-cleanup`, {method:'POST',headers:{origin:'https://attacker.test',cookie}})).status,403);
    assert.equal((await fetch(`${base}/api/admin/media/1`, {method:'DELETE',headers:{origin:'https://attacker.test',cookie}})).status,403);
    const headers = {origin,cookie,'content-type':'video/mp4'};
    const upload = async () => { const r = await fetch(`${base}/api/admin/media`,{method:'POST',headers,body:await readFile(join(dir,'sample.mp4'))}); assert.equal(r.status,201); return r.json(); };
    const fakeVideo = Buffer.from('0000ftypinvalid-data');
    const invalidUpload = await fetch(`${base}/api/admin/media`,{method:'POST',headers,body:fakeVideo});
    assert.equal(invalidUpload.status,201);
    const invalid = await invalidUpload.json();
    for (let i=0;i<2;i++) {
      const failed = await fetch(`${base}${invalid.url}/poster`);
      assert.equal(failed.status,503);
      assert.equal(failed.headers.get('cache-control'),'no-store');
    }
    assert.equal((await fetch(`${base}/api/admin/media/${invalid.id}`,{method:'DELETE',headers:{origin,cookie}})).status,204);
    const used = await upload(), unused = await upload(), missing = await upload(), deleted = await upload();
    const pathFor = (file, suffix = '') => join(dir, 'uploads', file.url.split('/').pop() + suffix);
    const create = await fetch(`${base}/api/admin/content/products`, {method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({title:'Товар',slug:'product',payload:{media:[used.url],variants:[]},published:false})});
    assert.equal(create.status,201);
    assert.equal((await fetch(`${base}${used.url}/poster`)).status,200);
    const video = await fetch(`${base}${used.url}`);
    assert.equal(video.status,200);
    const result = join(dir,'result.mp4');
    const { writeFile } = await import('node:fs/promises');
    await writeFile(result,Buffer.from(await video.arrayBuffer()));
    const streams = JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type','-of','json',result]));
    assert.deepEqual(streams.streams.map(s=>s.codec_type),['video']);
    assert.equal((await fetch(`${base}${deleted.url}/poster`)).status,200);
    assert.equal((await fetch(`${base}${deleted.url}`)).status,200);
    for (const suffix of ['', '.poster.jpg', '.silent.mp4']) await access(pathFor(deleted, suffix));
    assert.equal((await fetch(`${base}/api/admin/media/${deleted.id}`,{method:'DELETE',headers:{origin,cookie}})).status,204);
    for (const suffix of ['', '.poster.jpg', '.silent.mp4']) await assert.rejects(access(pathFor(deleted, suffix)), {code:'ENOENT'});
    assert.equal((await fetch(`${base}/api/admin/media/${used.id}`,{method:'DELETE',headers:{origin,cookie}})).status,409);
    await unlink(join(dir,'uploads',missing.url.split('/').pop()));
    assert.equal((await fetch(`${base}/api/admin/media/${missing.id}`,{method:'DELETE',headers:{origin,cookie}})).status,204);
    const storage = await (await fetch(`${base}/api/admin/media-storage`,{headers:{cookie}})).json();
    assert.ok(storage.bytes > used.size);
    const cleanup = await fetch(`${base}/api/admin/media-cleanup`,{method:'POST',headers:{origin,cookie}});
    assert.equal(cleanup.status,200);
    assert.equal((await cleanup.json()).removed,1);
    assert.equal((await fetch(`${base}${used.url}`)).status,200);
    assert.equal((await fetch(`${base}${unused.url}`)).status,404);
    await assert.rejects(access(pathFor(unused)), {code:'ENOENT'});
    await access(pathFor(used));
  } finally { child.kill(); await new Promise(r=>child.once('exit',r)); await rm(dir,{recursive:true,force:true}); }
});
