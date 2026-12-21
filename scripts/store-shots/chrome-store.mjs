// 商店截图用的浏览器启动器（零 npm 依赖，Chrome/Edge + CDP）。
//
// 用 --load-extension 加载扩展后，扩展 id 由 Chrome 按路径确定（同路径稳定），
// 通过 /json/list 里 service worker 的 URL 取出扩展 id，即可拼出
// chrome-extension://<id>/dev/store-demo.html 打开商店截图舞台。
//
// 用法：
//   node scripts/store-shots/chrome-store.mjs [--keep]
//   CHROME_PATH=/path/to/chrome node scripts/store-shots/chrome-store.mjs
// 打印一行 JSON：{"chrome": "...", "extensionId": "...", "stageUrl": "..."}，进程随后保持运行直到 Ctrl+C。

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'));
const STAGE_PAGE = 'dev/store-demo.html';
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) if (existsSync(candidate)) return candidate;
  return null;
}

const delay = (ms) => new Promise((done) => setTimeout(done, ms));

async function waitForPort(profileDir, child) {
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

async function findExtensionId(port) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    for (const target of targets) {
      const match = /^chrome-extension:\/\/([a-p]{32})\//.exec(target.url || '');
      if (match) return match[1];
    }
    await delay(200);
  }
  throw new Error('extension id not found; check --load-extension and that the build has no errors');
}

async function main() {
  const chrome = findChrome();
  if (!chrome) {
    console.error('SKIP chrome-store: no Chrome/Edge binary found (set CHROME_PATH)');
    process.exitCode = 2;
    return;
  }
  const profileDir = await mkdtemp(join(tmpdir(), 'cf-store-'));
  const headless = process.env.HEADED ? false : true;
  const extraArgs = (process.env.E2E_CHROME_ARGS || '').split(/\s+/).filter(Boolean);
  const headlessFlags = headless
    ? [process.env.HEADLESS_OLD ? '--headless' : '--headless=new', '--hide-scrollbars', '--force-device-scale-factor=1', '--font-render-hinting=none']
    : [];
  const child = spawn(chrome, [
    '--remote-debugging-port=0',
    ...headlessFlags,
    ...extraArgs,
    '--user-data-dir=' + profileDir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    // 无头模式没有常驻后台页时，扩展会被当成“调试中”而跳过加载；该参数强制保持扩展存活。
    '--keep-alive-for-test',
    '--disable-dev-shm-usage',
    // 无头 Chrome 只有加了这个才不会拒绝加载 --load-extension（否则 chrome-extension:// 页面报 ERR_BLOCKED_BY_CLIENT）。
    '--no-sandbox',
    '--load-extension=' + ROOT,
    '--disable-extensions-except=' + ROOT,
    'about:blank',
  ], { stdio: 'ignore' });

  const shutdown = async (code) => {
    if (child.exitCode === null) child.kill();
    await delay(300);
    process.exit(code);
  };

  try {
    const port = await waitForPort(profileDir, child);
    const extensionId = await findExtensionId(port);
    const stageUrl = 'chrome-extension://' + extensionId + '/' + STAGE_PAGE + '?handle=tourist';
    console.log(JSON.stringify({ chrome, extensionId, stageUrl, profileDir, port }));
    if (process.argv.includes('--keep')) return; // 调试模式：进程常驻，profile 不删
    process.on('SIGINT', () => shutdown(0));
    // 默认也保持运行，截图脚本自己管理生命周期；这里只等待退出信号。
    await new Promise((done) => child.on('exit', done));
  } catch (err) {
    console.error('FAIL chrome-store: ' + err.message);
    await shutdown(1);
  }
}

main();
