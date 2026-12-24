import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, symlink, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import sharp from 'sharp';
import { mailPreload, mailEnv, login } from './helpers/auth.mjs';

test('SEO CMS keeps drafts private, preserves old article addresses and handles missing media', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'seo-cms-'));
  await mkdir(join(dir, 'server'));
  await copyFile(resolve('server/index.mjs'), join(dir, 'server/index.mjs'));
  await writeFile(join(dir, 'server/seo-content.mjs'), `export const initialSeoContent = [{type:'faqs',slug:'starter',title:'Вопрос',payload:{target:'home',answer:'Ответ'},published:true}];`);
  await symlink(resolve('node_modules'), join(dir, 'node_modules'));
  const listener = net.createServer();
  await new Promise(r => listener.listen(0, '127.0.0.1', r));
  const port = listener.address().port;
  await new Promise(r => listener.close(r));
  const origin = 'https://example.test', base = `http://127.0.0.1:${port}`;
  const env = {...process.env,NODE_ENV:'development',API_HOST:'127.0.0.1',API_PORT:String(port),SQLITE_PATH:join(dir,'test.sqlite'),REQUEST_ENCRYPTION_KEY:'a'.repeat(64),ADMIN_USERNAME:'tester',ADMIN_PASSWORD:'old-password-123',APP_ORIGIN:origin,...mailEnv(dir)};
  let child;
  async function start() {
    child = spawn(process.execPath,['--import',mailPreload,'server/index.mjs'],{cwd:dir,stdio:'ignore',env});
    for (let i=0;i<100;i++) {try {await fetch(`${base}/api/health`); return;} catch {await new Promise(r => setTimeout(r,50));}}
    throw new Error('API did not start');
  }
  async function stop() {child.kill(); await new Promise(r => child.once('exit',r));}
  try {
    await start();
    const cookie = await login(base,origin,dir);
    const headers = {origin,cookie,'content-type':'application/json'};
    const get = async type => (await (await fetch(`${base}/api/public/${type}`)).json());
    const create = (type,body) => fetch(`${base}/api/admin/content/${type}`,{method:'POST',headers,body:JSON.stringify(body)});
    assert.deepEqual((await get('faqs')).map(row=>row.slug),['starter']);
    const starter=(await (await fetch(`${base}/api/admin/content/faqs`,{headers})).json())[0];
    assert.equal((await fetch(`${base}/api/admin/content/faqs/${starter.id}`,{method:'DELETE',headers})).status,204);
    const faq = {slug:'test-faq',title:'Как выбрать?',payload:{target:'category:shchekovye-drobilki',answer:'Укажите материал.'},published:false};
    const faqResult=await create('faqs',faq); assert.equal(faqResult.status,201);
    assert.equal((await get('faqs')).length,0);
    const bad=await create('faqs',{...faq,slug:'invalid',payload:{target:'other',answer:'Ответ'}}); assert.equal(bad.status,400);
    const article={slug:'first',title:'Статья',payload:{excerpt:'Анонс',body:'Текст',productSlugs:['crusher'],seoTitle:'Поиск'},published:false};
    assert.equal((await create('articles',{...article,published:true,payload:{excerpt:'Анонс',body:'  '}})).status,400);
    assert.equal((await create('articles',{...article,published:true,payload:{excerpt:'Анонс',body:'Текст',publishedAt:'invalid'}})).status,400);
    const made=await create('articles',article); assert.equal(made.status,201);const {id}=await made.json();
    assert.equal((await get('articles')).length,0);
    const edit = (value) => fetch(`${base}/api/admin/content/articles/${id}`,{method:'PUT',headers,body:JSON.stringify(value)});
    assert.equal((await edit({...article,slug:'second',published:true})).status,204);
    const published=(await get('articles'))[0];assert.equal(published.slug,'second');assert.deepEqual(published.payload.previousSlugs,['first']);
    assert.ok(Number.isFinite(Date.parse(published.payload.publishedAt)));
    assert.equal((await create('articles',{...article,slug:'first'})).status,409);
    assert.equal((await edit({...article,slug:'third',published:true})).status,204);
    assert.deepEqual((await get('articles'))[0].payload.previousSlugs,['first','second']);
    const image=await sharp({create:{width:800,height:500,channels:3,background:'#999'}}).png().toBuffer();
    const uploadedResponse=await fetch(`${base}/api/admin/media`,{method:'POST',headers:{origin,cookie,'content-type':'image/png'},body:image});assert.equal(uploadedResponse.status,201);const uploaded=await uploadedResponse.json();
    const thumb=await fetch(`${base}${uploaded.url}/thumb`);assert.equal(thumb.status,200);assert.equal(thumb.headers.get('content-type'),'image/webp');const meta=await sharp(Buffer.from(await thumb.arrayBuffer())).metadata();assert.equal(meta.width,480);
    assert.equal((await edit({...article,slug:'third',payload:{...article.payload,body:`![Фото](${uploaded.url})`},published:false})).status,204);
    assert.equal((await fetch(`${base}/api/admin/media/${uploaded.id}`,{method:'DELETE',headers})).status,409);
    assert.equal((await edit({...article,slug:'third',published:true})).status,204);
    const product={slug:'crusher',title:'Дробилка',payload:{media:[uploaded.url],seoTitle:'SEO',seoDescription:'Описание',variants:[{slug:'model',priceRub:100,seoTitle:'Вариант',seoDescription:'Текст'}]},published:true};
    assert.equal((await create('products',product)).status,201);
    let productData=await (await fetch(`${base}/api/public/products/crusher/variants/model`)).json();assert.equal(productData.product.seoTitle,'SEO');assert.equal(productData.variant.seoTitle,'Вариант');assert.deepEqual(productData.product.media,[uploaded.url]);
    const modelSlug = 'otsadochnaya-mashina-mod-02-322572266';
    const groupSlug = 'otsadochnaya-mashina-mod-dlya-zolota-318307794';
    const facts = { 'Рабочая площадь решётов': 'до 0,2 м²', 'Количество камер': '2 шт' };
    const source = { slug: modelSlug, title: 'Отсадочная машина МОД-02', published: true,
      payload: { priceRub: 200000, media: [uploaded.url], characteristics: facts } };
    const created = await create('products', source);
    assert.equal(created.status, 201);
    const sourceId = (await created.json()).id;
    const variant = { slug: 'mod-02', name: 'МОД-02', priceRub: 200000, characteristics: facts,
      media: ['/media/' + '0'.repeat(40) + '.webp'] };
    assert.equal((await create('products', { slug: groupSlug, title: 'Отсадочная машина МОД',
      published: true, payload: { variants: [variant] } })).status, 201);
    const getGallery = async () => (await (await fetch(base + '/api/public/products/' + groupSlug + '/variants/mod-02')).json()).variant.media;
    assert.deepEqual(await getGallery(), [uploaded.url]);
    const updateSource = async data => {
      const result = await fetch(base + '/api/admin/content/products/' + sourceId,
        { method: 'PUT', headers, body: JSON.stringify(data) });
      assert.equal(result.status, 204);
      assert.deepEqual(await getGallery(), []);
    };
    await updateSource({ ...source, payload: { ...source.payload, priceRub: 190000 } });
    await updateSource({ ...source, payload: { ...source.payload, characteristics: { ...facts, 'Количество камер': '3 шт' } } });
    await updateSource({ ...source, published: false });
    await rm(join(dir,'uploads',uploaded.url.split('/').pop()));
    productData=await (await fetch(`${base}/api/public/products/crusher/variants/model`)).json();assert.deepEqual(productData.product.media,[]);assert.deepEqual(productData.variant.media,[]);assert.equal((await fetch(`${base}${uploaded.url}/thumb`)).status,404);
    await stop();await start();
    assert.equal((await get('faqs')).length,0);
  } finally { if(child && child.exitCode===null) await stop();await rm(dir,{recursive:true,force:true}); }
});

test('initial editorial content is seeded once with drafts private', async () => {
  const dir=await mkdtemp(join(tmpdir(),'seo-seed-'));
  await mkdir(join(dir,'server'));
  for(const name of ['index.mjs','seo-content.mjs','catalog-copy.mjs']) await copyFile(resolve('server',name),join(dir,'server',name));
  await symlink(resolve('node_modules'),join(dir,'node_modules'));
  const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
  const base=`http://127.0.0.1:${port}`;
  const child=spawn(process.execPath,['--import',mailPreload,'server/index.mjs'],{cwd:dir,stdio:'ignore',env:{...process.env,NODE_ENV:'development',API_HOST:'127.0.0.1',API_PORT:String(port),SQLITE_PATH:join(dir,'test.sqlite'),REQUEST_ENCRYPTION_KEY:'a'.repeat(64),ADMIN_USERNAME:'tester',ADMIN_PASSWORD:'old-password-123',APP_ORIGIN:'https://example.test',...mailEnv(dir)}});
  try {
    for(let i=0;i<100;i++){try{await fetch(`${base}/api/health`);break;}catch{await new Promise(r=>setTimeout(r,50));}}
    const articles=await (await fetch(`${base}/api/public/articles`)).json();
    const faqs=await (await fetch(`${base}/api/public/faqs`)).json();
    assert.equal(articles.length,2);
    assert.ok(articles.some(article=>article.slug==='vybor-shchekovoy-drobilki'));
    assert.ok(!articles.some(article=>article.slug==='tonny-i-kubometry'));
    assert.ok(faqs.some(faq=>faq.payload.target==='home'));
    assert.ok(faqs.some(faq=>faq.payload.target==='category:shchekovye-drobilki'));
  } finally {child.kill();await new Promise(r=>child.once('exit',r));await rm(dir,{recursive:true,force:true});}
});
