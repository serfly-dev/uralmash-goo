import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { access, copyFile, cp, lstat, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { createBootstrap } from './dev-authorized-bootstrap.mjs';
import { createServer as createTcpServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (!process.stdin.isTTY || process.env.NODE_ENV === 'production' || process.env.SSH_CONNECTION || process.env.SSH_TTY || process.env.CI || process.env.PM2_HOME || process.env.INVOCATION_ID) {
  console.error('Команда доступна только в интерактивном локальном терминале; на сервере и в production она отключена.');
  process.exit(1);
}
if (!['darwin', 'linux'].includes(process.platform)) {
  console.error('Автоматическое открытие доступно на macOS и Linux.');
  process.exit(1);
}
process.umask(0o077);
const sourceDb = join(root, 'data', 'site.sqlite');
const children = new Set();
let workDir;
let bootstrap;
let stopping = false;
let stopPromise;

function stop() {
  if (stopPromise) return stopPromise;
  stopping = true;
  stopPromise = (async () => {
    bootstrap?.close();
    const exits = [...children].map((child) => new Promise((done) => {
      if (child.exitCode !== null || child.signalCode !== null) return done();
      child.once('exit', done);
      child.kill('SIGTERM');
    }));
    await Promise.all(exits);
    if (workDir) await rm(workDir, { recursive: true, force: true });
  })();
  return stopPromise;
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stop().then(() => process.exit(0)); });

function run(args, cwd, env) {
  const child = spawn(process.execPath, args, { cwd, env, stdio: 'inherit' });
  children.add(child);
  child.once('exit', () => children.delete(child));
  return child;
}
async function freePort() {
  const server = createTcpServer();
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  const port = server.address().port;
  await new Promise((ok, fail) => server.close((error) => error ? fail(error) : ok()));
  return port;
}
async function waitReady(url, child) {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error('Процесс завершился до запуска.');
    try { if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).status < 500) return; } catch {}
    await new Promise((ok) => setTimeout(ok, 250));
  }
  throw new Error('Истекло время ожидания запуска.');
}

try {
  await access(sourceDb, constants.R_OK);
  workDir = await mkdtemp(join(tmpdir(), 'uralmash-admin-preview-'));
  await mkdir(join(workDir, 'server'));
  const copyTree = async (name) => cp(join(root, name), join(workDir, name), { recursive: true, filter: async (path) => {
    if ((await lstat(path)).isSymbolicLink()) throw new Error(`Символические ссылки в ${name} не поддерживаются для безопасной копии.`);
    return true;
  } });
  for (const name of ['app', 'public']) await copyTree(name);
  for (const name of ['package.json', 'next.config.mjs', 'tsconfig.json', 'proxy.js']) await copyFile(join(root, name), join(workDir, name));
  await copyFile(join(root, 'server', 'index.mjs'), join(workDir, 'server', 'index.mjs'));
  await symlink(join(root, 'node_modules'), join(workDir, 'node_modules'), 'dir');
  try { await copyFile(join(root, '.env.local'), join(workDir, '.env.local')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  try {
    await copyTree('uploads');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }

  const dbPath = join(workDir, 'site.sqlite');
  const source = new DatabaseSync(sourceDb, { readOnly: true });
  try { source.prepare('VACUUM INTO ?').run(dbPath); } finally { source.close(); }
  const session = randomBytes(32).toString('hex');
  const snapshot = new DatabaseSync(dbPath);
  try {
    if (!snapshot.prepare('SELECT id FROM admin_account WHERE id = 1').get()) throw new Error('В локальной базе не найдена учётная запись администратора.');
    snapshot.prepare('DELETE FROM admin_sessions').run();
    snapshot.prepare('INSERT INTO admin_sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)').run(
      createHash('sha256').update(session).digest('hex'), new Date().toISOString(), new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    );
  } finally { snapshot.close(); }

  const apiPort = await freePort();
  let webPort = await freePort();
  while (webPort === apiPort) webPort = await freePort();
  const webOrigin = `http://127.0.0.1:${webPort}`;
  const apiOrigin = `http://127.0.0.1:${apiPort}`;
  const env = { ...process.env, NODE_ENV: 'development', API_HOST: '127.0.0.1', API_PORT: String(apiPort), API_TRUSTED_PROXIES: '', SQLITE_PATH: dbPath, APP_ORIGIN: webOrigin, API_INTERNAL_URL: apiOrigin, NEXT_PUBLIC_API_URL: apiOrigin, MAIL_NOTIFICATIONS_ENABLED: 'false' };
  const api = run(['--experimental-sqlite', 'server/index.mjs'], workDir, env);
  await waitReady(`${apiOrigin}/api/auth/me`, api);
  let web = run([join(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '-H', '127.0.0.1', '-p', String(webPort)], workDir, env);
  try {
    await waitReady(`${webOrigin}/admin/login`, web);
    await new Promise((ok) => setTimeout(ok, 5000));
    if (web.exitCode !== null || web.signalCode !== null) throw new Error('Процесс завершился после запуска.');
  }
  catch (error) {
    if (web.exitCode === null && web.signalCode === null) throw error;
    console.log('Повторяем запуск интерфейса после предупреждения Next.js…');
    web = run([join(root, 'node_modules/next/dist/bin/next'), 'dev', '--webpack', '-H', '127.0.0.1', '-p', String(webPort)], workDir, env);
    await waitReady(`${webOrigin}/admin/login`, web);
  }
  for (const child of [api, web]) child.once('exit', (code) => {
    if (!stopping) { console.error(`Локальный процесс завершился (${code ?? 'signal'}).`); stop().then(() => process.exit(1)); }
  });

  const ticket = randomBytes(32).toString('hex');
  bootstrap = createBootstrap(session, webOrigin, ticket);
  await new Promise((ok, fail) => bootstrap.once('error', fail).listen(0, '127.0.0.1', ok));
  const bootstrapPort = bootstrap.address().port;
  const oneTimeUrl = `http://127.0.0.1:${bootstrapPort}/${ticket}`;
  const opener = spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [oneTimeUrl], { stdio: 'ignore' });
  const opened = await new Promise((ok, fail) => { opener.once('error', fail); opener.once('exit', (code) => code === 0 ? ok(true) : fail(new Error('Не удалось открыть браузер.'))); });
  if (opened) console.log('Открыта локальная копия админки. Изменения не попадут на сайт. Для остановки нажмите Ctrl+C.');
} catch (error) {
  console.error(`Не удалось запустить локальную копию: ${error.message}`);
  await stop();
  process.exitCode = 1;
}
