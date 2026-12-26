// 商店宣传图截图（零 npm 依赖，Chrome headless + CDP）。
//
// 用法：
//   node scripts/store-shots/chrome-store.mjs --keep      # 终端 1：打印 port
//   PORT=1234 node scripts/store-shots/promo.mjs          # 终端 2：出图
//
// 先截 store/promo.html 里的三个版式，仪表盘底图用 store/assets/screenshot-1-dashboard-1280x800.png。
// 输出：store/assets/promo-large-1400x560.png、store/assets/promo-small-440x280.png、
//       store/assets/logo-edge-300x300.png

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'));
const PORT = Number(process.env.PORT);
const OUT_DIR = join(ROOT, 'store', 'assets');
const DASHBOARD = join(OUT_DIR, 'screenshot-1-dashboard-1280x800.png');
const VERSION = process.env.PROMO_VERSION || 'v1.4.0';

const TILES = [
  { id: 'tile-large', name: 'promo-large-1400x560.png', width: 1400, height: 560 },
  { id: 'tile-small', name: 'promo-small-440x280.png', width: 440, height: 280 },
  { id: 'tile-edge', name: 'logo-edge-300x300.png', width: 300, height: 300 },
];

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

async function connect(port) {
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true });
    socket.addEventListener('error', () => fail(new Error('failed to open DevTools websocket')), { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (typeof message.id !== 'number') return;
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    if (message.error) entry.reject(new Error(message.error.message));
    else entry.resolve(message.result);
  });
  const send = (method, params = {}) => {
    const id = nextId++;
    return new Promise((done, fail) => {
      pending.set(id, { resolve: done, reject: fail });
      socket.send(JSON.stringify({ id, method, params }));
    });
  };
  return { send, socket };
}

async function main() {
  if (!PORT) throw new Error('PORT is required (see chrome-store.mjs output)');
  const dashboard = await readFile(DASHBOARD).catch(() => {
    throw new Error('missing ' + DASHBOARD + ' — run capture.mjs first');
  });
  const session = await connect(PORT);
  await session.send('Page.enable');
  await session.send('Runtime.enable');
  await session.send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1240, deviceScaleFactor: 1, mobile: false });
  const url = pathToFileURL(join(ROOT, 'store', 'promo.html')).href + '?version=' + encodeURIComponent(VERSION);
  await session.send('Page.navigate', { url });
  await delay(2500);
  const dataUrl = 'data:image/png;base64,' + dashboard.toString('base64');
  const injected = await session.send('Runtime.evaluate', {
    expression: 'window.CFPromo.setScreenshot(' + JSON.stringify(dataUrl) + '); true',
    returnByValue: true
  });
  if (injected.exceptionDetails) throw new Error('failed to inject screenshot');
  await delay(1200);
  await mkdir(OUT_DIR, { recursive: true });
  for (const tile of TILES) {
    const box = await session.send('Runtime.evaluate', {
      expression: 'JSON.stringify((function (el) { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })(document.getElementById(' + JSON.stringify(tile.id) + ')))',
      returnByValue: true
    });
    const rect = JSON.parse(box.result.value);
    if (Math.round(rect.width) !== tile.width || Math.round(rect.height) !== tile.height) {
      throw new Error(tile.id + ' has size ' + rect.width + 'x' + rect.height + ', expected ' + tile.width + 'x' + tile.height);
    }
    const shot = await session.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, scale: 1 },
      captureBeyondViewport: true
    });
    const file = join(OUT_DIR, tile.name);
    await writeFile(file, Buffer.from(shot.data, 'base64'));
    console.log('wrote ' + file);
  }
  session.socket.close();
}

main().catch((err) => {
  console.error('FAIL promo: ' + err.message);
  process.exitCode = 1;
});
