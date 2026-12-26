// 真实 Codeforces 个人主页 smoke 测试（无头 Chrome/Edge + CDP，零 npm 依赖）。
//
// 与离线控件页 e2e 互补：这里加载未打包扩展，在 https://codeforces.com/profile/<handle>
// 源上运行内容脚本，拉取真实 Codeforces API 并验证渲染，以及扩展自身没有运行时/控制台错误。
// 默认用 dev/profile-fixture.html 作为页面壳（无头浏览器过不了真实站点的 Cloudflare），
// 设置 PROFILE_SMOKE_LIVE=1 才直接请求真实 profile 页。
//
// 注意：品牌版 Google Chrome 137+ 会忽略 --load-extension，必须用 Edge、Chromium 或
// Chrome for Testing（可用 CHROME_PATH 指定）；Windows 默认优先选已安装的 Edge。
//
// 用法：
//   node scripts/e2e-profile.mjs
//   node scripts/e2e-profile.mjs --json
//   CHROME_PATH=/path/to/chrome node scripts/e2e-profile.mjs
//   PROFILE_HANDLE=tourist PROFILE_SMOKE_SCREENSHOT=artifacts/profile-smoke.png node scripts/e2e-profile.mjs
//
// 找不到浏览器时以退出码 2 跳过（与 e2e-gallery 一致）。页面壳注入失败或真实 API 出错
// 会让 smoke 失败，并输出诊断快照，避免把未真正注入的页面误判为通过。

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = resolve(decodeURIComponent(new URL('..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'));
const PROFILE_HANDLE = process.env.PROFILE_HANDLE || 'tourist';
const PROFILE_URL = process.env.PROFILE_URL || 'https://codeforces.com/profile/' + encodeURIComponent(PROFILE_HANDLE);
const BOOT_TIMEOUT_MS = Number(process.env.PROFILE_SMOKE_TIMEOUT_MS || 120000);
const NAV_TIMEOUT_MS = 180000;
const SCREENSHOT_PATH = process.env.PROFILE_SMOKE_SCREENSHOT || '';
// 默认用仓库内的 profile 页壳 + 真实 Codeforces API：真实站点前有 Cloudflare，
// 无头浏览器无法通过人机验证。设置 PROFILE_SMOKE_LIVE=1 时改为直接打开真实页面。
const LIVE_PROFILE = process.env.PROFILE_SMOKE_LIVE === '1';
const PROFILE_FIXTURE = join(ROOT, 'dev', 'profile-fixture.html');
const VIEWPORT_WIDTH = 1400;
const VIEWPORT_HEIGHT = 1000;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  // Windows 上优先 Edge：品牌版 Chrome 137+ 忽略 --load-extension，内容脚本不会注入。
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
].filter(Boolean);

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function delay(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

function withTimeout(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((_, fail) => {
    timer = setTimeout(() => fail(new Error(label + ' timed out after ' + ms + 'ms')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function isExtensionUrl(url) {
  return typeof url === 'string' && url.startsWith('chrome-extension://');
}

function diagnosticUrls(details, stackTrace) {
  const urls = [];
  if (details && isExtensionUrl(details.url)) urls.push(details.url);
  const frames = (stackTrace && stackTrace.callFrames) || [];
  for (const frame of frames) if (isExtensionUrl(frame.url)) urls.push(frame.url);
  return urls;
}

class CdpSession {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    this.extensionErrors = [];
    this.allErrors = [];
    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch (err) {
        return;
      }
      if (typeof message.id === 'number') {
        const entry = this.pending.get(message.id);
        if (!entry) return;
        this.pending.delete(message.id);
        if (message.error) entry.reject(new Error(message.error.message));
        else entry.resolve(message.result);
        return;
      }
      for (const listener of this.listeners) listener(message);
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((done, fail) => {
      socket.addEventListener('open', done, { once: true });
      socket.addEventListener('error', () => fail(new Error('failed to open DevTools websocket')), { once: true });
    });
    const session = new CdpSession(socket);
    session.enableDiagnostics();
    return session;
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((done, fail) => {
      this.pending.set(id, { resolve: done, reject: fail });
      this.socket.send(payload);
    });
  }

  on(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  enableDiagnostics() {
    this.on((message) => {
      if (message.method === 'Runtime.exceptionThrown') {
        const details = message.params.exceptionDetails || {};
        const stack = details.stackTrace;
        const urls = diagnosticUrls(details, stack);
        const text = (details.exception && (details.exception.description || details.exception.value)) || details.text;
        this.allErrors.push('exception: ' + String(text || 'unknown') + ' @ ' + (urls[0] || details.url || 'unknown'));
        if (!urls.length) return;
        this.extensionErrors.push('exception: ' + String(text || 'unknown') + ' @ ' + urls[0]);
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        const urls = diagnosticUrls(null, message.params.stackTrace);
        const consoleText = message.params.args.map((arg) => arg.value || arg.description || '').join(' ');
        this.allErrors.push('console: ' + consoleText + ' @ ' + (urls[0] || 'unknown'));
        if (!urls.length) return;
        this.extensionErrors.push('console: ' + consoleText + ' @ ' + urls[0]);
      }
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
        const entry = message.params.entry;
        this.allErrors.push('log: ' + entry.text + ' @ ' + (entry.url || 'unknown'));
        if (!isExtensionUrl(entry.url)) return;
        this.extensionErrors.push('log: ' + entry.text + ' @ ' + entry.url);
      }
    });
  }

  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      const details = result.exceptionDetails;
      throw new Error((details.exception && (details.exception.description || details.exception.value)) || details.text);
    }
    return result.result.value;
  }

  waitForEvent(method) {
    return new Promise((done) => {
      const off = this.on((message) => {
        if (message.method !== method) return;
        off();
        done(message.params);
      });
    });
  }

  close() {
    try {
      this.socket.close();
    } catch (err) {
      /* ignore */
    }
  }
}

async function waitForDevtoolsPort(profileDir, child) {
  const portFile = join(profileDir, 'DevToolsActivePort');
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('browser exited before DevTools became available');
    if (existsSync(portFile)) {
      const text = await readFile(portFile, 'utf8').catch(() => '');
      const port = Number(text.split('\n')[0]);
      if (port > 0) return port;
    }
    await delay(100);
  }
  throw new Error('timed out waiting for DevToolsActivePort');
}

async function createPageTarget(port) {
  const response = await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' });
  if (!response.ok) throw new Error('failed to create page target: ' + response.status);
  return response.json();
}

const SNAPSHOT_EXPRESSION = `(() => {
  const wrap = document.getElementById('cf-analytics-wrapper');
  const progress = document.getElementById('cf-progress-row');
  const notices = document.getElementById('cf-dashboard-notices');
  const cards = wrap ? Array.from(wrap.querySelectorAll('[data-cf-widget-id]')) : [];
  const kpis = wrap ? Array.from(wrap.querySelectorAll('.cf-kpi-card')) : [];
  const canvases = wrap ? Array.from(wrap.querySelectorAll('canvas')).filter((canvas) => canvas.width > 0 && canvas.height > 0) : [];
  return {
    title: document.title,
    url: location.href,
    wrapper: !!wrap,
    challenge: !!document.querySelector('#challenge-running, #cf-challenge-running, #turnstile-wrapper, form#challenge-form'),
    progressVisible: !!progress && getComputedStyle(progress).display !== 'none',
    widgetIds: cards.map((card) => card.getAttribute('data-cf-widget-id')),
    kpiCount: kpis.length,
    kpiText: kpis.map((kpi) => kpi.textContent.trim().slice(0, 80)),
    canvasCount: canvases.length,
    statusErrors: wrap ? Array.from(wrap.querySelectorAll('[data-state="error"]')).map((node) => node.textContent.trim().slice(0, 200)) : [],
    notices: notices ? notices.textContent.trim().slice(0, 300) : '',
  };
})()`;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function run() {
  const chrome = findChrome();
  const jsonOutput = process.argv.includes('--json');
  if (!chrome) {
    console.log('SKIP e2e-profile: no Chrome/Edge binary found (set CHROME_PATH to enable)');
    return 2;
  }
  const profileDir = await mkdtemp(join(tmpdir(), 'cf-profile-smoke-'));
  const extraArgs = (process.env.E2E_CHROME_ARGS || '').split(/\s+/).filter(Boolean);
  const headless = !process.env.PROFILE_SMOKE_HEADED;
  const child = spawn(chrome, [
    '--remote-debugging-port=0',
    ...(headless ? ['--headless=new'] : []),
    '--hide-scrollbars',
    '--window-size=' + VIEWPORT_WIDTH + ',' + VIEWPORT_HEIGHT,
    ...extraArgs,
    '--user-data-dir=' + profileDir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--disable-blink-features=AutomationControlled',
    // 无头 Chrome 加载 --load-extension 需要关闭沙箱；与商店截图脚本一致。
    '--no-sandbox',
    '--keep-alive-for-test',
    '--load-extension=' + ROOT,
    '--disable-extensions-except=' + ROOT,
    'about:blank',
  ], { stdio: 'ignore' });

  let session = null;
  let exitCode = 0;
  let snapshot = null;
  const results = [];
  try {
    const port = await waitForDevtoolsPort(profileDir, child);
    const target = await createPageTarget(port);
    session = await CdpSession.connect(target.webSocketDebuggerUrl);
    await session.send('Page.enable');
    await session.send('Runtime.enable');
    await session.send('Log.enable');
    // Codeforces 前面有 Cloudflare 人机验证；不要用 HeadlessChrome 的默认 UA。
    await session.send('Network.setUserAgentOverride', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      acceptLanguage: 'en-US,en;q=0.9',
      platform: 'Win32',
    });
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: VIEWPORT_WIDTH,
      height: VIEWPORT_HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });
    if (!LIVE_PROFILE) {
      const fixture = await readFile(PROFILE_FIXTURE, 'utf8');
      await session.send('Fetch.enable', {
        patterns: [{ urlPattern: 'https://codeforces.com/profile/*', resourceType: 'Document', requestStage: 'Request' }],
      });
      session.on((message) => {
        if (message.method !== 'Fetch.requestPaused') return;
        session.send('Fetch.fulfillRequest', {
          requestId: message.params.requestId,
          responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
          body: Buffer.from(fixture, 'utf8').toString('base64'),
        }).catch((err) => {
          session.extensionErrors.push('fixture fulfill failed: ' + err.message);
        });
      });
    }
    const loaded = session.waitForEvent('Page.loadEventFired');
    await session.send('Page.navigate', { url: PROFILE_URL });
    await withTimeout(loaded, NAV_TIMEOUT_MS, 'profile page load');

    const deadline = Date.now() + BOOT_TIMEOUT_MS;
    while (Date.now() < deadline) {
      snapshot = await session.evaluate(SNAPSHOT_EXPRESSION);
      if (snapshot.wrapper && !snapshot.progressVisible && snapshot.kpiCount >= 8 && snapshot.widgetIds.length >= 1 && snapshot.canvasCount >= 1) break;
      await delay(250);
    }
    if (!snapshot) snapshot = await session.evaluate(SNAPSHOT_EXPRESSION);

    if (SCREENSHOT_PATH) {
      await session.evaluate("(() => { const wrap = document.getElementById('cf-analytics-wrapper'); if (wrap) wrap.scrollIntoView({ block: 'start' }); return true; })()");
      await delay(300);
      const shot = await session.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const absolute = resolve(SCREENSHOT_PATH);
      await mkdir(dirname(absolute), { recursive: true });
      await writeFile(absolute, Buffer.from(shot.data, 'base64'));
    }

    const checks = [
      ['profile page has an extension dashboard', () => assert(snapshot.wrapper, 'dashboard wrapper missing (challenge=' + snapshot.challenge + ', title=' + snapshot.title + ', notices=' + snapshot.notices + '); if this is branded Google Chrome 137+, it ignores --load-extension — use Edge/Chromium/Chrome for Testing via CHROME_PATH')],
      ['dashboard shows the default nine widgets', () => assert(snapshot.widgetIds.length >= 9, 'expected at least 9 widgets, got ' + snapshot.widgetIds.length + ': ' + snapshot.widgetIds.join(', '))],
      ['dashboard shows eight KPI cards with real values', () => {
        assert(snapshot.kpiCount === 8, 'expected 8 KPI cards, got ' + snapshot.kpiCount);
        const rendered = snapshot.kpiText.filter((text) => /\d/.test(text)).length;
        assert(rendered >= 4, 'expected numeric KPI values, got: ' + snapshot.kpiText.join(' | '));
      }],
      ['charts rendered real canvas output', () => assert(snapshot.canvasCount >= 4, 'expected at least 4 rendered canvases, got ' + snapshot.canvasCount)],
      ['widgets reported no error state', () => assert(snapshot.statusErrors.length === 0, 'error states: ' + snapshot.statusErrors.join(' | '))],
      ['extension logged no runtime or console errors', () => assert(session.extensionErrors.length === 0, session.extensionErrors.join(' | '))],
    ];
    for (const [name, fn] of checks) {
      try {
        fn();
        results.push({ name, ok: true });
        if (!jsonOutput) console.log('PASS ' + name);
      } catch (err) {
        exitCode = 1;
        results.push({ name, ok: false, error: err.message });
        if (!jsonOutput) console.log('FAIL ' + name + '\n     ' + err.message);
      }
    }
  } catch (err) {
    exitCode = 1;
    results.push({ name: 'profile smoke boot', ok: false, error: err.message });
    console.error('FAIL profile smoke boot: ' + err.message);
  } finally {
    if (session) session.close();
    if (child.exitCode === null) child.kill();
    await delay(300);
    await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }

  if (jsonOutput) {
    console.log(JSON.stringify({
      chrome,
      profileUrl: PROFILE_URL,
      profileSource: LIVE_PROFILE ? 'live' : 'fixture+live-api',
      snapshot,
      extensionErrors: session ? session.extensionErrors : [],
      allErrors: session ? session.allErrors : [],
      results,
    }, null, 2));
  } else if (snapshot) {
    console.log('');
    console.log('profile: ' + snapshot.url + ' (' + snapshot.title + ')');
    console.log('widgets: ' + snapshot.widgetIds.length + ' · KPIs: ' + snapshot.kpiCount + ' · canvases: ' + snapshot.canvasCount);
  }
  return exitCode;
}

run().then((code) => {
  process.exitCode = code;
}).catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exitCode = 1;
});
