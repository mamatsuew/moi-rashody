// node --test audit/tools/pwa-test.js. Chrome запускается с временным профилем.
// Обновления подменяются в памяти, сервер слушает только случайный порт loopback.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright-core');

const root = join(__dirname, '../..');
const read = file => readFileSync(join(root, file));
const html = read('index.html').toString();
const worker = read('sw.js').toString();
const sha = body => createHash('sha256').update(body).digest('hex');
const cache = worker.match(/const CACHE = '(moi-rashody-v\d+)'/)[1];
const scope = '/moi-rashody/';
const manifest = JSON.parse(read('manifest.webmanifest'));
const assets = new Set([
  ...Array.from(html.matchAll(/<link [^>]*href="([^"]+)"/g), m => m[1]),
  ...Array.from(html.matchAll(/url\((fonts\/[^)]+)\)/g), m => m[1]),
  ...manifest.icons.map(icon => icon.src)
]);
const types = { png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };

test('PWA — установка, офлайн, смена версии и восстановление', { timeout: 60000 }, async t => {
  assert.equal(manifest.id, scope);
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.ok(worker.includes(`const HTML_SHA256 = '${sha(html)}';`), 'Обнови хеш index.html в sw.js');
  const files = new Map([...assets].map(file => [file, read(file)]));
  let script = worker, body = html, fault = '';
  const server = createServer((req, res) => {
    // Обрываем и запросы самого worker. Эмуляция offline для вкладки их может не затронуть.
    if (fault === 'offline') return req.socket.destroy();
    if (fault === '503') return res.writeHead(503).end('Недоступно');
    const url = new URL(req.url, 'http://127.0.0.1');
    if (!url.pathname.startsWith(scope)) return res.writeHead(404).end();
    const file = url.pathname.slice(scope.length);
    const send = (type, data) => res.writeHead(200, {
      'Content-Type': type, 'Cache-Control': 'no-store'
    }).end(data);
    if (!file || file === 'index.html') return send('text/html; charset=utf-8', body);
    if (file === 'sw.js') return send('text/javascript', script);
    if (!files.has(file)) return res.writeHead(404).end();
    return send(types[file.split('.').pop()], files.get(file));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}${scope}`;
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 440, height: 956 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem('expenses-v1')) localStorage.setItem('expenses-v1',
      JSON.stringify({ items: [], debts: [], settings: { budget: 30000, limitSet: true } }));
  });
  const checkCache = async name => {
    const paths = await page.evaluate(async n => (await (await caches.open(n)).keys()).map(r => r.url), name);
    assert.deepEqual(paths.sort(), ['index.html', ...assets].map(path => base + path).sort());
  };
  await page.goto(base);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await checkCache(cache);
  await page.evaluate(async () => { await caches.open('neighbor-app'); });

  fault = 'offline';
  const offline = await page.goto(base + 'index.html?from=icon');
  assert.ok(offline.fromServiceWorker());
  await page.evaluate(async paths => {
    for (const path of paths) {
      const response = await fetch(path);
      if (!response.ok || !(await response.blob()).size) throw Error(path);
    }
    await document.fonts.ready;
    if ([...document.fonts].some(f => f.status === 'error')) throw Error('Ошибка шрифта');
    await store.add({ type: 'out', date: iso(new Date()), amount: 12.34, cat: 'taxi', acc: 'pocket', created: Date.now() });
  }, [...assets]);
  const checkData = async () => assert.deepEqual(await page.evaluate(() => state.items.map(i => i.amount)), [12.34]);
  await page.goto(base);
  await checkData();
  t.diagnostic(`Офлайн доступны HTML и ${assets.size} ресурсов, запись пережила перезапуск`);

  fault = '';
  const next = cache + '1';
  const updated = html.replace('<head>', '<head><meta name="test-release" content="2">');
  script = worker.replace(cache, next).replace(sha(html), sha(updated));
  body = '<html>Технические работы</html>';
  // HTTP 200, но HTML не соответствует новому worker. Старая установка должна пережить отказ.
  const failed = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const result = new Promise(resolve => reg.addEventListener('updatefound', () => {
      const candidate = reg.installing;
      candidate.addEventListener('statechange', () => {
        if (['redundant', 'activated'].includes(candidate.state)) resolve(candidate.state);
      });
    }, { once: true }));
    await reg.update();
    return result;
  });
  assert.equal(failed, 'redundant');
  await checkCache(cache);
  assert.equal(await page.evaluate(async () => (await fetch('./')).text()), html);
  t.diagnostic('Несовместимый HTML отклонён, предыдущая версия доступна');

  body = updated;
  await page.fill('#amount', '345');
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await page.waitForSelector('#sysUpd');
  assert.equal(await page.inputValue('#amount'), '345');
  assert.equal(await page.locator('meta[name=test-release]').count(), 0);
  await page.click('#sysUpd');
  await page.waitForSelector('meta[name=test-release]', { state: 'attached' });
  await checkData();
  await checkCache(next);
  assert.deepEqual((await page.evaluate(() => caches.keys())).sort(), [next, 'neighbor-app'].sort());
  t.diagnostic('Ввод сохранён до нажатия «Обновить», соседний кэш не затронут');

  await page.evaluate(n => caches.delete(n), next);
  for (fault of ['offline', '503', '']) {
    await page.goto(base);
    assert.equal(await page.locator('meta[name=test-release]').count(), 1);
    await checkData();
  }
  await page.waitForFunction(async ([name, count]) => (await (await caches.open(name)).keys()).length === count, [next, assets.size + 1]);
  await checkCache(next);
  t.diagnostic('После очистки Cache Storage резерв доступен без сети и при 503, онлайн кэш восстановлен');

  // В новом профиле на шаге выбора категорий полей уже нет, но мастер помнит введённый лимит.
  const first = await browser.newPage();
  first.setDefaultTimeout(10000);
  first.on('pageerror', e => errors.push(e.message));
  await first.goto(base);
  await first.waitForFunction(() => !!navigator.serviceWorker.controller);
  await first.reload();
  const step = first.locator('#fr .submit');
  await step.click();
  await step.click();
  await first.fill('#frLim', '12345');
  await step.click();
  await first.click('#fr [data-c=grocery]');
  body = updated.replace('content="2"', 'content="3"');
  script = worker.replace(cache, cache + '2').replace(sha(html), sha(body));
  const update = p => p.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await update(first);
  await first.waitForSelector('#sysUpd', { state: 'attached' });
  assert.equal(await first.locator('#fr [data-c=grocery]').getAttribute('aria-pressed'), 'true');
  await first.click('#fr .fr-back');
  assert.equal(await first.inputValue('#frLim'), '12345');
  await update(page);
  await page.waitForSelector('meta[name=test-release][content="3"]', { state: 'attached' });
  await checkData();
  t.diagnostic('Мастер первого запуска сохранил выбор и лимит, свободная вкладка обновилась автоматически');

  // На сервере уже лежит новый HTML, при этом обе локальные копии оболочки потеряны.
  await page.evaluate(async name => {
    await caches.delete(name);
    await new Promise((ok, no) => {
      const request = indexedDB.deleteDatabase('moi-rashody-page');
      request.onsuccess = ok;
      request.onerror = no;
    });
  }, cache + '2');
  body = body.replace('content="3"', 'content="4"');
  await page.goto(base);
  assert.equal(await page.locator('meta[name=test-release]').getAttribute('content'), '4');
  assert.equal(await page.evaluate(async () => !!await caches.match('./index.html')), false);
  await checkData();
  assert.deepEqual(errors, []);
  t.diagnostic('При потере обеих копий оболочки новая страница открылась из сети без записи под старой версией');
});
