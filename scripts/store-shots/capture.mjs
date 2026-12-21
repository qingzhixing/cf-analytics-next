// 商店素材截图（零 npm 依赖，Chrome headless + CDP）。
//
// 用法：
//   node scripts/store-shots/chrome-store.mjs --keep        # 终端 1：打印 port
//   PORT=1234 node scripts/store-shots/capture.mjs          # 终端 2：出中文版素材
//   PORT=1234 SHOT_LANG=en node scripts/store-shots/capture.mjs   # 出英文版素材
//
// 舞台页是 dev/store-demo.html，用 file:// 直接打开（不需要装扩展）：
// 页面自己伪造 codeforces 个人页并注入合成数据，走 content.js 真实的 init() 渲染。
//
// 输出（SHOT_LANG=zh 默认，写 store/assets；SHOT_LANG=en 写 store/en）：
//   screenshot-1-dashboard-1280x800.png
//   screenshot-2-library-1280x800.png
//   screenshot-3-data-export-1280x800.png
//   screenshot-4-dark-1280x800.png

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'));
const WIDTH = 1280;
const HEIGHT = 800;
const PORT = process.env.PORT;
const LANG = process.env.SHOT_LANG === 'en' ? 'en' : 'zh';
const OUT_DIR = process.env.SHOT_LANG === 'en' ? join(ROOT, 'store', 'en') : join(ROOT, 'store', 'assets');
const STAGE = pathToFileURL(join(ROOT, 'dev', 'store-demo.html')).href;

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

class Session {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.errors = [];
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (typeof message.id === 'number') {
        const entry = this.pending.get(message.id);
        if (!entry) return;
        this.pending.delete(message.id);
        if (message.error) entry.reject(new Error(message.error.message));
        else entry.resolve(message.result);
        return;
      }
      if (message.method === 'Runtime.exceptionThrown') {
        const details = message.params.exceptionDetails || {};
        this.errors.push((details.exception && details.exception.description) || details.text || 'page error');
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        this.errors.push(message.params.args.map((arg) => arg.value || arg.description || '').join(' '));
      }
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((done, fail) => {
      socket.addEventListener('open', done, { once: true });
      socket.addEventListener('error', () => fail(new Error('failed to open DevTools websocket')), { once: true });
    });
    return new Session(socket);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((done, fail) => {
      this.pending.set(id, { resolve: done, reject: fail });
      this.socket.send(payload);
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error((details.exception && (details.exception.description || details.exception.value)) || details.text);
    }
    return result.result.value;
  }

  async waitFor(expression, label, timeoutMs = 60000) {
    const deadline = Date.now() + timeoutMs;
    let last = null;
    while (Date.now() < deadline) {
      try {
        if (await this.evaluate(expression)) return true;
      } catch (err) {
        last = err;
      }
      await delay(150);
    }
    throw new Error('timed out waiting for ' + label + (last ? ': ' + last.message : ''));
  }

  close() { try { this.socket.close(); } catch (err) { /* ignore */ } }
}

async function capture(session, name) {
  console.log('capture ' + name);
  const result = await session.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = join(OUT_DIR, name);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(result.data, 'base64'));
  console.log('wrote ' + file);
  return file;
}

async function openStage(port, url) {
  const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
  const session = await Session.connect(target.webSocketDebuggerUrl);
  await session.send('Runtime.enable');
  await session.send('Page.enable');
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false
  });
  await session.send('Page.navigate', { url });
  await session.waitFor('!!window.CFStoreDemo', 'store demo driver');
  return session;
}

function stageUrl(options) {
  const query = '?lang=' + encodeURIComponent(options.lang) + '&theme=' + encodeURIComponent(options.theme);
  return STAGE + query;
}

async function render(port, options) {
  console.log('render ' + JSON.stringify(options));
  const target = await openStage(port, stageUrl(options));
  await target.waitFor('window.CFStoreDemo.ready()', 'dashboard rendered', 90000);
  return target;
}

async function main() {
  if (!PORT) throw new Error('PORT is required (see chrome-store.mjs output)');
  let session = await render(Number(PORT), { lang: LANG, theme: 'light' });
  try {
    // 1. 浅色全景：页头按钮 + KPI 顶栏 + 默认布局的前两张控件
    await session.evaluate('window.scrollTo(0, 0)');
    await delay(600);
    await capture(session, 'screenshot-1-dashboard-1280x800.png');

    // 2. 控件库：全部 33 个控件的实时例图网格
    const opened = await session.evaluate('window.CFStoreDemo.openLibrary()');
    if (!opened) throw new Error('library button not found');
    await session.waitFor('!!document.querySelector("[data-cf-library-card]")', 'library dialog');
    console.log('library cards: ' + await session.evaluate('window.CFStoreDemo.libraryCount()'));
    await delay(1200);
    await capture(session, 'screenshot-2-library-1280x800.png');

    // 3. 学习数据导出：Markdown 报告弹窗（周期、粒度、语言与预览）
    await session.evaluate('window.CFStoreDemo.closeLibrary()');
    const exportOpened = await session.evaluate('window.CFStoreDemo.openExport()');
    if (!exportOpened) throw new Error('export button not found');
    await session.waitFor('!!document.querySelector("#cf-data-export-modal")', 'data export dialog', 60000);
    await delay(1500);
    await capture(session, 'screenshot-3-data-export-1280x800.png');

    if (session.errors.length) console.log('page errors: ' + session.errors.slice(0, 5).join(' | '));
  } finally {
    session.close();
  }

  // 3. 深色主题：换一个页面实例，避免弹窗残留
  session = await render(Number(PORT), { lang: LANG, theme: 'dark' });
  try {
    await session.evaluate('window.scrollTo(0, 0)');
    await delay(600);
    await capture(session, 'screenshot-4-dark-1280x800.png');
    if (session.errors.length) console.log('page errors: ' + session.errors.slice(0, 5).join(' | '));
  } finally {
    session.close();
  }
}

main().catch((err) => {
  console.error('FAIL capture: ' + err.message);
  process.exitCode = 1;
});
