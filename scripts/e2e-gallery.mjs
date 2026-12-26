// 离线控件测试页的浏览器回归（Chrome headless + CDP，零 npm 依赖）。
//
// 目的：Node 单元测试只能看到源码文本，浏览器里才会暴露
// 'closeSettingsModal is not defined' / 'formatAxisSeconds is not defined'
// 这类抽取期错误，所以这里直接打开 dev/widget-gallery.html 跑真实 DOM。
//
// 用法：
//   node scripts/e2e-gallery.mjs
//   node scripts/e2e-gallery.mjs --json
//   CHROME_PATH=/path/to/chrome node scripts/e2e-gallery.mjs
//   E2E_CHROME_ARGS=--no-sandbox node scripts/e2e-gallery.mjs   # CI 容器
//
// 找不到 Chrome 时以退出码 2 结束并打印 skip 原因，便于在无浏览器的 CI 里跳过。

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const chartCatalog = require('../src/chart-catalog.js');
const WIDGET_COUNT = chartCatalog.length;

const ROOT = resolve(decodeURIComponent(new URL('..', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'));
const GALLERY_URL = pathToFileURL(join(ROOT, 'dev', 'widget-gallery.html')).href;
const VIEWPORT_WIDTH = 1400;
const VIEWPORT_HEIGHT = 1000;
const BOOT_TIMEOUT_MS = 30000;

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
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function delay(ms) {
  return new Promise((done) => setTimeout(done, ms));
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

class CdpSession {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    this.consoleErrors = [];
    this.pageErrors = [];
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
        const text = (details.exception && (details.exception.description || details.exception.value)) || details.text;
        this.pageErrors.push(String(text || 'unknown page error'));
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        this.consoleErrors.push(message.params.args.map((arg) => arg.value || arg.description || '').join(' '));
      }
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
        this.consoleErrors.push(message.params.entry.text);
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

async function createPageTarget(port) {
  const response = await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' });
  if (!response.ok) throw new Error('failed to create page target: ' + response.status);
  const target = await response.json();
  return target.id;
}

async function withTimeout(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((_, fail) => {
    timer = setTimeout(() => fail(new Error(label + ' timed out after ' + ms + 'ms')), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function waitForExpression(session, expression, label, timeoutMs = BOOT_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      if (await session.evaluate(expression)) return;
    } catch (err) {
      lastError = err;
    }
    await delay(100);
  }
  throw new Error('timed out waiting for ' + label + (lastError ? ': ' + lastError.message : ''));
}

const GROWTH_SERIES_CHART = 'document.querySelector(\'[data-cf-widget-id=growthRatingChart]\')';
const SERIES_CHIPS = GROWTH_SERIES_CHART + '.querySelectorAll(\'.cf-chip-btn[aria-pressed]\')';

function sel(selector) {
  return 'document.querySelector(' + JSON.stringify(selector) + ')';
}

// 真实扩展里走 chrome.storage.local；离线测试页没有扩展上下文，
// settings.js 会退回到 localStorage，这里两种都读，保证同一个断言两处都成立。
async function readSettings(session) {
  return session.evaluate([
    '(() => {',
    '  const key = "cf_analytics_settings";',
    '  const storage = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;',
    '  if (storage) {',
    '    return new Promise((done) => storage.get(key, (result) => done(result && result[key] ? result[key] : null)));',
    '  }',
    '  const raw = window.localStorage.getItem(key);',
    '  return raw ? JSON.parse(raw) : null;',
    '})()',
  ].join('\n'));
}

// 模拟数据都在最近 90 天内，默认周期（last90）可能为空，这里切到 all 再断言。
async function selectAllPeriod(session) {
  await session.evaluate([
    '(() => {',
    '  const select = document.getElementById("cf-data-export-period");',
    '  select.value = "all";',
    '  select.dispatchEvent(new Event("change", { bubbles: true }));',
    '})()',
  ].join('\n'));
  await delay(150);
}

// 主题表里存的是 css 颜色字符串，浏览器读回来是 rgb()，这里统一换算成比较用的形式。
const THEME_BACKGROUND_HELPER = [
  '(() => {',
  '  window.backgroundOf = function (tokens) {',
  '    const probe = document.createElement("div");',
  '    probe.style.background = tokens.background;',
  '    document.body.appendChild(probe);',
  '    const color = getComputedStyle(probe).backgroundColor;',
  '    probe.remove();',
  '    return color;',
  '  };',
  '  return typeof window.backgroundOf;',
  '})()',
].join('\n');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const GRID_NODES_EXPRESSION = [
  '(() => {',
  '  const nodes = {};',
  '  document.querySelectorAll("#cf-analytics-dashboard .grid-stack-item").forEach((item) => {',
  '    const node = item.gridstackNode;',
  '    if (node && node.id) nodes[String(node.id)] = { x: node.x, y: node.y, w: node.w, h: node.h };',
  '  });',
  '  return nodes;',
  '})()',
].join('\n');

function assertNodesUnchanged(before, after, allowedIds, label) {
  const allowed = new Set(allowedIds);
  const changed = [];
  Object.keys(before).forEach((id) => {
    if (allowed.has(id)) return;
    const a = before[id];
    const b = after[id];
    if (!b || a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h) {
      changed.push(id + ' ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b));
    }
  });
  assert(changed.length === 0, label + ': ' + changed.slice(0, 4).join('; '));
}

async function waitForGridNodes(session, predicate, label, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      last = await session.evaluate(GRID_NODES_EXPRESSION);
      if (last && predicate(last)) return last;
    } catch (err) {
      lastError = err;
    }
    await delay(100);
  }
  throw new Error('timed out waiting for ' + label + (lastError ? ': ' + lastError.message : '') + (last ? '; last nodes ' + JSON.stringify(last) : ''));
}

const WEAKNESS_SNAPSHOT_EXPRESSION = [
  '(() => {',
  '  const card = document.querySelector("[data-cf-widget-id=weaknessChartBar]");',
  '  const item = card && card.closest(".grid-stack-item");',
  '  const node = item && item.gridstackNode;',
  '  const chart = card && card.querySelector(".cf-card-chart");',
  '  const instance = chart && echarts.getInstanceByDom(chart);',
  '  const raw = localStorage.getItem("cf_analytics_settings");',
  '  const settings = raw ? JSON.parse(raw) : null;',
  '  const entry = settings && settings.widgetLayout ? settings.widgetLayout.find((candidate) => candidate.id === "weaknessChartBar") : null;',
  '  return {',
  '    node: node ? { x: node.x, y: node.y, w: node.w, h: node.h } : null,',
  '    gridLeft: instance && instance.getOption().grid && instance.getOption().grid[0] ? instance.getOption().grid[0].left : null,',
  '    chartWidth: chart ? chart.clientWidth : 0,',
  '    entry: entry ? { x: entry.x, y: entry.y, w: entry.w, h: entry.h, width: entry.width } : null',
  '  };',
  '})()',
].join('\n');

function handleCenterExpression(id, direction) {
  return [
    '(() => {',
    '  const card = document.querySelector(' + JSON.stringify('[data-cf-widget-id=' + id + ']') + ');',
    '  const item = card && card.closest(".grid-stack-item");',
    '  const handle = item && item.querySelector(":scope > .ui-resizable-' + direction + '");',
    '  if (!handle) return null;',
    '  const rect = handle.getBoundingClientRect();',
    '  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };',
    '})()',
  ].join('\n');
}

async function waitForWeaknessState(session, predicate, label, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      last = await session.evaluate(WEAKNESS_SNAPSHOT_EXPRESSION);
      if (last && predicate(last)) return last;
    } catch (err) {
      lastError = err;
    }
    await delay(100);
  }
  throw new Error('timed out waiting for ' + label + (lastError ? ': ' + lastError.message : '') + (last ? '; last state ' + JSON.stringify(last) : ''));
}

async function mouseDrag(session, from, to, steps = 12, onStep) {
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y, button: 'none' });
  await session.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
  for (let step = 1; step <= steps; step += 1) {
    await session.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: from.x + ((to.x - from.x) * step) / steps,
      y: from.y + ((to.y - from.y) * step) / steps,
      button: 'left',
      buttons: 1,
    });
    await delay(15);
    if (onStep) await onStep(step);
  }
  await session.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
}

const checks = [];

checks.push({ name: 'gallery boots and renders every widget', fn: async (session) => {
  await waitForExpression(session, 'document.body.hasAttribute("data-gallery-ready")', 'gallery ready');
  const rendered = await session.evaluate('document.querySelectorAll("[data-cf-widget-id]").length');
  assert(rendered === WIDGET_COUNT, 'rendered ' + rendered + ' widgets, expected ' + WIDGET_COUNT);
  const status = await session.evaluate('document.getElementById("gallery-status").getAttribute("data-state")');
  assert(status === 'ready', 'gallery status is ' + status);
}});

checks.push({ name: 'every chart widget has a canvas', fn: async (session) => {
  const canvases = await session.evaluate('document.querySelectorAll("[data-cf-widget-id] canvas").length');
  const widgets = await session.evaluate('document.querySelectorAll("[data-cf-widget-id]").length');
  assert(canvases >= Math.floor(widgets * 0.9), 'only ' + canvases + ' canvases for ' + widgets + ' widgets');
}});

checks.push({ name: 'settings modal opens, is flat, and closes via cancel', fn: async (session) => {
  await session.evaluate(sel('#cf-settings-btn') + '.click()');
  await waitForExpression(session, '!!' + sel('#cf-settings-modal'), 'settings modal');
  const shape = await session.evaluate([
    '(() => {',
    '  const dialog = document.querySelector("#cf-settings-modal [role=dialog]");',
    '  const style = getComputedStyle(dialog);',
    '  return {',
    '    radius: style.borderTopLeftRadius,',
    '    shadow: style.boxShadow,',
    '    borderTop: style.borderTopWidth,',
    '    langOptions: document.querySelectorAll("#cf-language-select option").length,',
    '    themeOptions: document.querySelectorAll("#cf-theme-select option").length',
    '  };',
    '})()',
  ].join('\n'));
  assert(shape.radius === '0px', 'settings modal radius is ' + shape.radius);
  assert(shape.shadow === 'none', 'settings modal has a shadow: ' + shape.shadow);
  assert(shape.borderTop === '3px', 'settings modal top border is ' + shape.borderTop);
  assert(shape.langOptions === 2, 'language options: ' + shape.langOptions);
  assert(shape.themeOptions === 3, 'theme options: ' + shape.themeOptions);
  await session.evaluate(sel('#cf-settings-cancel') + '.click()');
  await waitForExpression(session, '!' + sel('#cf-settings-modal'), 'settings modal closed');
}});

checks.push({ name: 'settings modal saves theme and language through the settings API', fn: async (session) => {
  await session.evaluate(THEME_BACKGROUND_HELPER);
  await session.evaluate(sel('#cf-settings-btn') + '.click()');
  await waitForExpression(session, '!!' + sel('#cf-settings-modal'), 'settings modal');
  await session.evaluate([
    '(() => {',
    '  document.getElementById("cf-theme-select").value = "dark";',
    '  document.getElementById("cf-language-select").value = "zh";',
    '  document.getElementById("cf-settings-save").click();',
    '})()',
  ].join('\n'));
  await waitForExpression(session, '!' + sel('#cf-settings-modal'), 'settings modal closed after save');
  const saved = await readSettings(session);
  assert(saved, 'settings were not persisted');
  assert(saved.theme === 'dark', 'saved theme is ' + saved.theme);
  assert(saved.language === 'zh', 'saved language is ' + saved.language);
  assert(Array.isArray(saved.widgetLayout) && saved.widgetLayout.length > 0, 'widgetLayout was dropped');
  // 面板主题没有 data-* 标记，只能比对容器背景色与主题表里 dark 的背景是否一致。
  const expectedBackground = await session.evaluate('backgroundOf(CFTheme.get("dark", false))');
  await waitForExpression(
    session,
    'getComputedStyle(' + sel('#cf-analytics-wrapper') + ').backgroundColor === ' + JSON.stringify(expectedBackground),
    'dashboard repaints with the dark theme',
    8000,
  );
  await session.evaluate(sel('#cf-settings-btn') + '.click()');
  await waitForExpression(session, '!!' + sel('#cf-settings-modal'), 'settings modal');
  await session.evaluate([
    '(() => {',
    '  document.getElementById("cf-theme-select").value = "light";',
    '  document.getElementById("cf-language-select").value = "en";',
    '  document.getElementById("cf-settings-save").click();',
    '})()',
  ].join('\n'));
  await waitForExpression(session, '!' + sel('#cf-settings-modal'), 'settings modal closed after reset');
}});

checks.push({ name: 'layout editing uses GridStack, snaps edges, and stages hide, reset, and cancel until confirmed', fn: async (session) => {
  const orderExpression = 'Array.from(document.querySelectorAll("[data-cf-widget-id]")).map((node) => node.getAttribute("data-cf-widget-id"))';
  assert(await session.evaluate('document.querySelector("#cf-analytics-dashboard").classList.contains("grid-stack-static")'), 'dashboard is not static before editing');
  const layoutBefore = await readSettings(session);
  const baselineLayoutJson = JSON.stringify(layoutBefore.widgetLayout);
  const baselineOrder = layoutBefore.widgetLayout.map((entry) => entry.id);
  assert(baselineOrder.length === WIDGET_COUNT, 'baseline layout has ' + baselineOrder.length + ' widgets');
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === ' + WIDGET_COUNT, 'edit bar on every widget');
  const barShape = await session.evaluate([
    '(() => {',
    '  const bars = Array.from(document.querySelectorAll(".cf-card-edit-bar"));',
    '  const first = bars[0];',
    '  const buttons = Array.from(first.querySelectorAll(".cf-chip-btn"));',
    '  const handle = first.querySelector(".cf-drag-handle");',
    '  const directions = ["n", "e", "s", "w", "ne", "nw", "se", "sw"];',
    '  const items = Array.from(document.querySelectorAll("#cf-analytics-dashboard .grid-stack-item"));',
    '  const visible = (node) => { const rect = node.getBoundingClientRect(); const style = getComputedStyle(node); return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden"; };',
    '  const itemsWithAllHandles = items.filter((item) => directions.every((direction) => { const node = item.querySelector(":scope > .ui-resizable-" + direction); return !!node && visible(node); })).length;',
    '  const handles = Array.from(document.querySelectorAll("#cf-analytics-dashboard .grid-stack-item > .ui-resizable-handle"));',
    '  return {',
    '    widget: first.getAttribute("data-cf-edit-widget"),',
    '    hasHandle: !!handle,',
    '    draggable: !!(handle && handle.draggable),',
    '    labels: buttons.map((node) => node.textContent.trim()),',
    '    hideTitle: buttons[0] ? buttons[0].title : "",',
    '    hideAriaLabel: buttons[0] ? buttons[0].getAttribute("aria-label") : "",',
    '    hideClass: buttons[0] ? buttons[0].className : "",',
    '    barBorder: getComputedStyle(first).borderTopWidth,',
    '    barPadding: getComputedStyle(first).paddingTop,',
    '    barBackground: getComputedStyle(first).backgroundColor,',
    '    barJustify: getComputedStyle(first).justifyContent,',
    '    presetNodes: document.querySelectorAll(".cf-card-edit-bar .cf-controls-group, .cf-card-edit-bar .cf-height-group, .cf-card-edit-bar .cf-height-chip").length,',
    '    barText: first.textContent.trim(),',
    '    itemCount: items.length,',
    '    itemsWithAllHandles: itemsWithAllHandles,',
    '    visibleHandles: handles.filter(visible).length,',
    '    static: document.querySelector("#cf-analytics-dashboard").classList.contains("grid-stack-static")',
    '  };',
    '})()',
  ].join('\n'));
  assert(barShape.widget, 'edit bar has no data-cf-edit-widget');
  assert(barShape.hasHandle, 'edit bar has no drag handle');
  assert(!barShape.draggable, 'drag handle still uses HTML5 drag and drop');
  assert(barShape.labels.length === 1 && barShape.labels[0] === '×', 'edit bar should offer only one × hide button, got ' + barShape.labels.join(' '));
  assert(barShape.hideTitle === 'Hide' && barShape.hideAriaLabel === 'Hide', 'hide button must keep the Hide accessible label, got ' + barShape.hideTitle + ' / ' + barShape.hideAriaLabel);
  assert(barShape.hideClass.split(' ').includes('cf-card-hide-btn'), 'hide button is missing cf-card-hide-btn: ' + barShape.hideClass);
  assert(barShape.barBorder === '0px' && barShape.barPadding === '0px' && barShape.barBackground === 'rgba(0, 0, 0, 0)', 'edit bar still has an outer frame: border=' + barShape.barBorder + ' padding=' + barShape.barPadding + ' background=' + barShape.barBackground);
  assert(barShape.barJustify === 'space-between', 'edit bar should separate the drag handle and top-right hide button, got ' + barShape.barJustify);
  assert(barShape.presetNodes === 0, 'size preset controls still exist: ' + barShape.presetNodes);
  assert(!/320px|480px|640px|1\/3|1\/2|2\/3|100%/.test(barShape.barText), 'size presets are still labeled: ' + barShape.barText);
  assert(barShape.itemCount === WIDGET_COUNT, 'grid has ' + barShape.itemCount + ' items');
  assert(barShape.itemsWithAllHandles === WIDGET_COUNT, 'eight visible resize handles missing on some items: ' + barShape.itemsWithAllHandles + '/' + barShape.itemCount);
  assert(barShape.visibleHandles === WIDGET_COUNT * 8, 'visible resize handles: ' + barShape.visibleHandles);
  assert(!barShape.static, 'dashboard is still static while editing');

  const order = await session.evaluate(orderExpression);
  assert(order.length === WIDGET_COUNT, 'layout has ' + order.length + ' widgets');

  const scrollWeakness = 'document.querySelector("[data-cf-widget-id=weaknessChartBar]").scrollIntoView({ block: "center" })';
  await session.evaluate(scrollWeakness);
  await delay(250);
  const initial = await waitForWeaknessState(session, (state) => !!state.node && Number.isFinite(state.gridLeft), 'weakness chart ready');
  assert(initial.chartWidth > 0, 'weakness chart has no width');
  const dragHandle = async (direction, dx, dy, align = 'center') => {
    await session.evaluate('document.querySelector("[data-cf-widget-id=weaknessChartBar]").scrollIntoView({ block: "' + align + '" })');
    await delay(150);
    const center = await session.evaluate(handleCenterExpression('weaknessChartBar', direction));
    assert(center, 'missing ' + direction + ' resize handle');
    await mouseDrag(session, center, { x: center.x + dx, y: center.y + dy });
  };

  await dragHandle('w', 220, 0);
  const narrowed = await waitForWeaknessState(session, (state) => !!state.node && state.node.w === 2 && state.node.h === initial.node.h && state.gridLeft < initial.gridLeft, 'west edge snaps to a third and shrinks the label column');
  assert(narrowed.chartWidth < initial.chartWidth, 'chart did not become narrower after west resize');
  assert(narrowed.gridLeft < initial.gridLeft, 'label column did not shrink with chart width');
  assert(narrowed.node.w === 2, 'west edge did not snap to 2 columns: ' + narrowed.node.w);

  await dragHandle('n', 0, 80);
  const shorter = await waitForWeaknessState(session, (state) => !!state.node && state.node.h === 21 && state.node.w === narrowed.node.w, 'north edge snaps to 21 rows');
  assert(shorter.node.h === 21, 'north edge did not snap to 21 rows: ' + shorter.node.h);

  await dragHandle('e', 660, 0);
  const widened = await waitForWeaknessState(session, (state) => !!state.node && state.node.w === 4 && state.node.h === shorter.node.h, 'east edge snaps five raw columns to four');
  assert(widened.chartWidth > shorter.chartWidth, 'chart did not widen after east resize');
  assert(widened.node.w === 4, 'east edge did not snap five raw columns to four: ' + widened.node.w);

  await dragHandle('s', 0, 260, 'start');
  const taller = await waitForWeaknessState(session, (state) => !!state.node && state.node.h === 33 && state.node.w === widened.node.w, 'south edge snaps to 33 rows');
  assert(taller.node.h === 33, 'south edge did not snap to 33 rows: ' + taller.node.h);

  await dragHandle('n', 0, 80);
  const settled = await waitForWeaknessState(session, (state) => !!state.node && state.node.h === 29 && state.node.w === taller.node.w, 'north edge snaps 33 rows minus four to 29');
  assert(settled.node.h === 29, 'north edge did not snap 33 rows minus four to 29: ' + settled.node.h);
  const editedSaved = await readSettings(session);
  assert(JSON.stringify(editedSaved.widgetLayout) === baselineLayoutJson, 'layout edits leaked to settings before Done');

  const hiddenId = await session.evaluate('document.querySelector(".cf-card-edit-bar").getAttribute("data-cf-edit-widget")');
  await session.evaluate('document.querySelector(".cf-card-edit-bar > .cf-chip-btn").click()');
  await waitForExpression(session, 'document.querySelectorAll("[data-cf-widget-id]").length === ' + (WIDGET_COUNT - 1), 'widget hidden');
  const hiddenPending = await readSettings(session);
  assert(JSON.stringify(hiddenPending.widgetLayout) === baselineLayoutJson, 'hide leaked to settings before Done');
  assert(hiddenPending.widgetLayout.some((entry) => entry.id === hiddenId), 'hidden widget vanished from saved layout before Done');

  await session.evaluate(sel('#cf-layout-cancel') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 0', 'edit bars removed after cancel');
  await waitForExpression(session, 'document.querySelector("#cf-analytics-dashboard").classList.contains("grid-stack-static")', 'dashboard returns to static after cancel');
  await waitForExpression(session, 'JSON.stringify(' + orderExpression + ') === ' + JSON.stringify(JSON.stringify(baselineOrder)), 'cancel restores baseline widget order');
  const cancelled = await readSettings(session);
  assert(JSON.stringify(cancelled.widgetLayout) === baselineLayoutJson, 'cancel changed saved layout');
  const baselineEntry = layoutBefore.widgetLayout.find((entry) => entry.id === 'weaknessChartBar');
  await session.evaluate(scrollWeakness);
  const restored = await waitForWeaknessState(session, (state) => !!state.node && state.node.x === baselineEntry.x && state.node.y === baselineEntry.y && state.node.w === baselineEntry.w && state.node.h === baselineEntry.h, 'cancel restores baseline geometry');
  assert(restored.node.w === baselineEntry.w, 'cancel did not restore weakness width');

  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === ' + WIDGET_COUNT, 'edit mode resumed');
  const hiddenIdDone = await session.evaluate('document.querySelector(".cf-card-edit-bar").getAttribute("data-cf-edit-widget")');
  await session.evaluate('document.querySelector(".cf-card-edit-bar > .cf-chip-btn").click()');
  await waitForExpression(session, 'document.querySelectorAll("[data-cf-widget-id]").length === ' + (WIDGET_COUNT - 1), 'widget hidden again');
  const hiddenPendingAgain = await readSettings(session);
  assert(JSON.stringify(hiddenPendingAgain.widgetLayout) === baselineLayoutJson, 'second hide leaked to settings before Done');
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 0', 'edit bars removed after Done');
  await waitForExpression(session, 'document.querySelector("#cf-analytics-dashboard").classList.contains("grid-stack-static")', 'dashboard returns to static after Done');
  const hiddenSaved = await readSettings(session);
  assert(hiddenSaved.widgetLayout.length === WIDGET_COUNT - 1, 'Done did not persist hidden widget: ' + hiddenSaved.widgetLayout.length);
  assert(!hiddenSaved.widgetLayout.some((entry) => entry.id === hiddenIdDone), 'hidden widget is still in the layout after Done');

  const defaultLayout = chartCatalog.defaultWidgetLayout.map((entry) => ({ id: entry.id, width: entry.width }));
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === ' + (WIDGET_COUNT - 1), 'edit mode resumed for reset');
  const beforeReset = await readSettings(session);
  await session.evaluate(sel('#cf-layout-reset') + '.click()');
  await waitForExpression(session, 'JSON.stringify(Array.from(document.querySelectorAll("[data-cf-widget-id]")).map((node) => node.getAttribute("data-cf-widget-id"))) === ' + JSON.stringify(JSON.stringify(defaultLayout.map((entry) => entry.id))), 'layout reset to defaults');
  const resetPending = await readSettings(session);
  assert(JSON.stringify(resetPending.widgetLayout) === JSON.stringify(beforeReset.widgetLayout), 'reset leaked to settings before Done');
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 0', 'edit bars removed after saving reset');
  await waitForExpression(session, 'document.querySelector("#cf-analytics-dashboard").classList.contains("grid-stack-static")', 'dashboard returns to static after saving reset');
  const reset = await readSettings(session);
  assert(reset.widgetLayout.length === defaultLayout.length, 'Done did not persist reset layout: ' + reset.widgetLayout.length + ' widgets');
  defaultLayout.forEach((entry, index) => {
    const node = reset.widgetLayout[index];
    assert(node.id === entry.id && node.width === entry.width, 'reset order/width mismatch at ' + index + ': ' + JSON.stringify(node));
    assert(Number.isFinite(node.x) && Number.isFinite(node.y) && Number.isFinite(node.w) && Number.isFinite(node.h), 'reset did not persist GridStack geometry: ' + JSON.stringify(node));
  });

  const visibleAfterExit = await session.evaluate('Array.from(document.querySelectorAll("#cf-analytics-dashboard .grid-stack-item > .ui-resizable-handle")).filter((node) => { const rect = node.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; }).length');
  assert(visibleAfterExit === 0, 'resize handles remain visible after leaving edit mode: ' + visibleAfterExit);
  await session.evaluate('window.CFGalleryTest.showAll()');
  await waitForExpression(session, 'document.querySelectorAll("[data-cf-widget-id]").length === ' + WIDGET_COUNT, 'all widgets restored');
}});
checks.push({ name: 'shrinking a widget keeps neighbors in place and shared splitters resize both sides', fn: async (session) => {
  const baseline = await readSettings(session);
  const baselineJson = JSON.stringify(baseline.widgetLayout);
  const initial = await session.evaluate(GRID_NODES_EXPRESSION);
  assert(initial.weaknessChartBar && initial.weaknessChartPie && initial.tagsChartBar, 'splitter test widgets missing');
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === ' + WIDGET_COUNT, 'edit mode for splitter check');
  await waitForExpression(session, '!!document.querySelector(".cf-splitter-x[data-cf-split-first=weaknessChartBar][data-cf-split-second=weaknessChartPie]")', 'weakness splitter rendered');

  await session.evaluate('document.querySelector("[data-cf-widget-id=weaknessChartBar]").scrollIntoView({ block: "start" })');
  await delay(150);
  const southHandle = await session.evaluate(handleCenterExpression('weaknessChartBar', 's'));
  assert(southHandle, 'missing south resize handle on weakness chart');
  await mouseDrag(session, southHandle, { x: southHandle.x, y: southHandle.y - 110 });
  const shrunk = await waitForGridNodes(session, (nodes) => nodes.weaknessChartBar && nodes.weaknessChartBar.h < initial.weaknessChartBar.h && nodes.weaknessChartBar.w === initial.weaknessChartBar.w, 'south handle shrinks weakness without width change');
  assertNodesUnchanged(initial, shrunk, ['weaknessChartBar'], 'shrinking a widget reflowed its neighbors');
  let pending = await readSettings(session);
  assert(JSON.stringify(pending.widgetLayout) === baselineJson, 'resize leaked to settings before Done');

  const splitterCenter = async (axis, first, second) => {
    const selector = '.cf-splitter-' + axis + '[data-cf-split-first="' + first + '"][data-cf-split-second="' + second + '"]';
    await session.evaluate('document.querySelector(' + JSON.stringify(selector) + ').scrollIntoView({ block: "center" })');
    await delay(150);
    return session.evaluate('(() => { const el = document.querySelector(' + JSON.stringify(selector) + '); if (!el) return null; const rect = el.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; })()');
  };

  await waitForExpression(session, '!!document.querySelector(".cf-splitter-y[data-cf-split-first=speedChartHBar][data-cf-split-second=speedChartVBar]")', 'vertical splitter between speed charts');
  const yCenter = await splitterCenter('y', 'speedChartHBar', 'speedChartVBar');
  assert(yCenter, 'missing shared y splitter');
  const beforeY = await session.evaluate(GRID_NODES_EXPRESSION);
  await mouseDrag(session, yCenter, { x: yCenter.x, y: yCenter.y + 60 });
  const splitY = await waitForGridNodes(session, (nodes) => nodes.speedChartHBar && nodes.speedChartVBar && nodes.speedChartHBar.h > beforeY.speedChartHBar.h && nodes.speedChartVBar.y === nodes.speedChartHBar.y + nodes.speedChartHBar.h && nodes.speedChartHBar.h + nodes.speedChartVBar.h === beforeY.speedChartHBar.h + beforeY.speedChartVBar.h, 'shared y splitter grows top and shrinks bottom');
  assert(splitY.speedChartVBar.h < beforeY.speedChartVBar.h, 'shared y splitter did not shrink the lower widget');
  assert(splitY.speedChartVBar.y > beforeY.speedChartVBar.y, 'shared y splitter did not move the lower widget edge');
  assertNodesUnchanged(beforeY, splitY, ['speedChartHBar', 'speedChartVBar'], 'shared y splitter moved other widgets');
  pending = await readSettings(session);
  assert(JSON.stringify(pending.widgetLayout) === baselineJson, 'shared y split leaked to settings before Done');

  await waitForExpression(session, '!!document.querySelector(".cf-splitter-x[data-cf-split-first=weaknessChartBar][data-cf-split-second=weaknessChartPie]")', 'weakness splitter after resize');
  const xCenter = await splitterCenter('x', 'weaknessChartBar', 'weaknessChartPie');
  assert(xCenter, 'missing shared x splitter');
  const beforeX = await session.evaluate(GRID_NODES_EXPRESSION);
  await mouseDrag(session, xCenter, { x: xCenter.x - 150, y: xCenter.y });
  const split = await waitForGridNodes(session, (nodes) => nodes.weaknessChartBar && nodes.weaknessChartPie && nodes.weaknessChartBar.w === 2 && nodes.weaknessChartPie.x === nodes.weaknessChartBar.x + nodes.weaknessChartBar.w && nodes.weaknessChartPie.w === 4, 'shared x splitter shrinks left and widens right');
  assert(split.weaknessChartBar.w + split.weaknessChartPie.w === beforeX.weaknessChartBar.w + beforeX.weaknessChartPie.w, 'shared x splitter changed the combined width');
  assert(split.weaknessChartBar.h === beforeX.weaknessChartBar.h && split.weaknessChartPie.h === beforeX.weaknessChartPie.h, 'shared x splitter changed card heights');
  assertNodesUnchanged(beforeX, split, ['weaknessChartBar', 'weaknessChartPie'], 'shared x splitter moved other widgets');
  pending = await readSettings(session);
  assert(JSON.stringify(pending.widgetLayout) === baselineJson, 'shared x split leaked to settings before Done');

  await session.evaluate(sel('#cf-layout-cancel') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 0', 'edit bars removed after splitter cancel');
  await waitForExpression(session, 'document.querySelector("#cf-analytics-dashboard").classList.contains("grid-stack-static")', 'dashboard static after splitter cancel');
  const restored = await waitForGridNodes(session, (nodes) => nodes.weaknessChartBar && nodes.weaknessChartBar.w === initial.weaknessChartBar.w && nodes.weaknessChartBar.h === initial.weaknessChartBar.h && nodes.weaknessChartBar.y === initial.weaknessChartBar.y && nodes.tagsChartBar && nodes.tagsChartBar.h === initial.tagsChartBar.h, 'cancel restores splitter geometry');
  assertNodesUnchanged(initial, restored, [], 'cancel did not restore all widget geometry');
  const cancelled = await readSettings(session);
  assert(JSON.stringify(cancelled.widgetLayout) === baselineJson, 'cancel after splitter drag changed settings');
}});
checks.push({ name: 'shrinking a full-width widget packs lower widgets upward in order', fn: async (session) => {
  const baseline = await readSettings(session);
  const baselineJson = JSON.stringify(baseline.widgetLayout);
  const initial = await session.evaluate(GRID_NODES_EXPRESSION);
  assert(initial.speedChartHBar && initial.speedChartVBar && initial.speedChartHBar.w === 6 && initial.speedChartHBar.x === 0, 'gravity test widgets missing');
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === ' + WIDGET_COUNT, 'edit mode for gravity check');
  await session.evaluate('document.querySelector("[data-cf-widget-id=speedChartHBar]").scrollIntoView({ block: "start" })');
  await delay(150);
  const south = await session.evaluate(handleCenterExpression('speedChartHBar', 's'));
  assert(south, 'missing south handle for gravity check');
  await mouseDrag(session, south, { x: south.x, y: south.y - 110 });
  const settled = await waitForGridNodes(session, (nodes) => nodes.speedChartHBar && nodes.speedChartVBar && nodes.speedChartHBar.h < initial.speedChartHBar.h && nodes.speedChartVBar.y === nodes.speedChartHBar.y + nodes.speedChartHBar.h, 'shrink packs lower widgets upward');
  const delta = initial.speedChartHBar.h - settled.speedChartHBar.h;
  assert(delta > 0, 'gravity check height did not shrink');
  assert(settled.speedChartHBar.w === initial.speedChartHBar.w && settled.speedChartHBar.y === initial.speedChartHBar.y, 'fixed widget changed geometry while packing');
  const topEdge = initial.speedChartHBar.y + initial.speedChartHBar.h;
  Object.keys(initial).forEach((id) => {
    const before = initial[id];
    const after = settled[id];
    if (id === 'speedChartHBar' || !before || !after) return;
    if (before.y >= topEdge) {
      assert(after.y === before.y - delta, id + ' did not pack upward by ' + delta + ': ' + after.y);
      assert(after.x === before.x && after.w === before.w && after.h === before.h, id + ' changed size or column while packing: ' + JSON.stringify(after));
    } else {
      assert(after.x === before.x && after.y === before.y && after.w === before.w && after.h === before.h, id + ' above the shrunk widget moved: ' + JSON.stringify(after));
    }
  });
  const pending = await readSettings(session);
  assert(JSON.stringify(pending.widgetLayout) === baselineJson, 'gravity packing leaked to settings before Done');
  await session.evaluate(sel('#cf-layout-cancel') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 0', 'edit bars removed after gravity cancel');
  const restored = await waitForGridNodes(session, (nodes) => nodes.speedChartHBar && nodes.speedChartHBar.h === initial.speedChartHBar.h && nodes.speedChartVBar && nodes.speedChartVBar.y === initial.speedChartVBar.y, 'cancel restores gravity geometry');
  assertNodesUnchanged(initial, restored, [], 'cancel did not restore geometry after gravity packing');
  const cancelled = await readSettings(session);
  assert(JSON.stringify(cancelled.widgetLayout) === baselineJson, 'cancel after gravity packing changed settings');
}});
checks.push({ name: 'dragging a full-width widget downward keeps the layout packed', fn: async (session) => {
  const compactLayout = [
    { id: 'growthRatingChart', width: 'full', x: 0, y: 0, w: 6, h: 15 },
    { id: 'growthAcRateChart', width: 'full', x: 0, y: 15, w: 6, h: 15 },
    { id: 'growthContestsChart', width: 'full', x: 0, y: 30, w: 6, h: 15 },
  ];
  await session.evaluate('window.CFGalleryTest.applyLayout(' + JSON.stringify(compactLayout) + ')');
  await waitForExpression(session, 'document.querySelectorAll("[data-cf-widget-id]").length === 3', 'compact drag layout applied');
  await waitForGridNodes(session, (nodes) => nodes.growthRatingChart && nodes.growthRatingChart.h === 15 && nodes.growthAcRateChart && nodes.growthAcRateChart.y === 15 && nodes.growthContestsChart && nodes.growthContestsChart.y === 30, 'compact drag layout geometry');
  await waitForExpression(session, 'JSON.parse(window.localStorage.getItem("cf_analytics_settings")).widgetLayout.length === 3', 'compact drag settings saved');
  const baseline = await readSettings(session);
  const baselineJson = JSON.stringify(baseline.widgetLayout);
  const initial = await session.evaluate(GRID_NODES_EXPRESSION);
  const initialHeight = await session.evaluate('document.querySelector("#cf-analytics-dashboard").getBoundingClientRect().height');
  assert(initial.growthRatingChart && initial.growthRatingChart.w === 6, 'drag blank test widget missing');
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 3', 'edit mode for drag blank check');
  await session.evaluate('document.querySelector("[data-cf-widget-id=growthRatingChart]").scrollIntoView({ block: "start" })');
  await delay(150);
  const handle = await session.evaluate('(() => { const card = document.querySelector("[data-cf-widget-id=growthRatingChart]"); const node = card && card.querySelector(".cf-drag-handle"); if (!node) return null; const rect = node.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; })()');
  assert(handle, 'missing drag handle for growth rating chart');
  const reflowed = [];
  let ghostDuringDrag = null;
  await mouseDrag(session, handle, { x: handle.x, y: handle.y + 450 }, 40, async (step) => {
    if (step < 4) return;
    const nodes = await session.evaluate(GRID_NODES_EXPRESSION);
    ['growthAcRateChart', 'growthContestsChart'].forEach((id) => {
      const before = initial[id];
      const during = nodes[id];
      if (!during || during.x !== before.x || during.y !== before.y || during.w !== before.w || during.h !== before.h) {
        reflowed.push({ step, id, expected: before, actual: during });
      }
    });
    if (step === 8) {
      ghostDuringDrag = await session.evaluate('(() => { const ghost = document.querySelector(".cf-drag-origin"); if (!ghost) return null; const rect = ghost.getBoundingClientRect(); return { w: Math.round(rect.width), h: Math.round(rect.height), pointerEvents: getComputedStyle(ghost).pointerEvents, canvases: ghost.querySelectorAll("canvas").length }; })()');
    }
  });
  assert(reflowed.length === 0, 'other widgets reflowed while dragging: ' + JSON.stringify(reflowed[0]));
  assert(ghostDuringDrag && ghostDuringDrag.w > 0 && ghostDuringDrag.h > 0, 'drag origin ghost missing during drag');
  assert(ghostDuringDrag.pointerEvents === 'none', 'drag origin ghost intercepts pointers');
  assert(ghostDuringDrag.canvases > 0, 'drag origin ghost lost chart canvases');
  const moved = await waitForGridNodes(session, (nodes) => nodes.growthRatingChart && nodes.growthRatingChart.y > initial.growthRatingChart.y, 'dragging growth rating moves it down');
  const ghostAfterDrop = await session.evaluate('document.querySelectorAll(".cf-drag-origin").length');
  assert(ghostAfterDrop === 0, 'drag origin ghost remained after drop');
  const afterHeight = await session.evaluate('document.querySelector("#cf-analytics-dashboard").getBoundingClientRect().height');
  assert(afterHeight <= initialHeight + 1, 'dragging left a growing gap: grid height ' + initialHeight + ' -> ' + afterHeight);
  const overlap = await session.evaluate('(() => { const nodes = Array.from(document.querySelectorAll("#cf-analytics-dashboard .grid-stack-item")).map((item) => item.gridstackNode).filter(Boolean); for (let i = 0; i < nodes.length; i += 1) for (let j = i + 1; j < nodes.length; j += 1) { const a = nodes[i]; const b = nodes[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) return [String(a.id), String(b.id)]; } return null; })()');
  assert(!overlap, 'drag produced overlapping widgets: ' + JSON.stringify(overlap));
  assert(moved.growthRatingChart.y > initial.growthRatingChart.y, 'growth rating did not move down');
  const pending = await readSettings(session);
  assert(JSON.stringify(pending.widgetLayout) === baselineJson, 'drag leaked to settings before Done');
  await session.evaluate(sel('#cf-layout-cancel') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 0', 'edit bars removed after drag cancel');
  const restored = await waitForGridNodes(session, (nodes) => nodes.growthRatingChart && nodes.growthRatingChart.y === initial.growthRatingChart.y, 'cancel restores dragged widget');
  assertNodesUnchanged(initial, restored, [], 'cancel did not restore geometry after drag');
  const cancelled = await readSettings(session);
  assert(JSON.stringify(cancelled.widgetLayout) === baselineJson, 'cancel after drag changed settings');
}});
checks.push({ name: 'shared boundary resizes a grouped set of touching cards together', fn: async (session) => {
  const groupedLayout = [
    { id: 'tagsChartBar', width: 'half', x: 0, y: 0, w: 3, h: 21 },
    { id: 'weaknessChartBar', width: 'half', x: 3, y: 0, w: 3, h: 21 },
    { id: 'speedChartHBar', width: 'full', x: 0, y: 21, w: 6, h: 21 },
    { id: 'speedChartVBar', width: 'full', x: 0, y: 42, w: 6, h: 21 },
  ];
  await session.evaluate('window.CFGalleryTest.applyLayout(' + JSON.stringify(groupedLayout) + ')');
  await waitForExpression(session, 'document.querySelectorAll("[data-cf-widget-id]").length === 4', 'grouped splitter layout applied');
  const initial = await waitForGridNodes(session, (nodes) => nodes.tagsChartBar && nodes.tagsChartBar.h === 21 && nodes.weaknessChartBar && nodes.weaknessChartBar.h === 21 && nodes.speedChartHBar && nodes.speedChartHBar.y === 21, 'grouped splitter layout geometry');
  await waitForExpression(session, 'JSON.parse(window.localStorage.getItem("cf_analytics_settings")).widgetLayout.length === 4', 'grouped splitter settings saved');
  const baseline = await readSettings(session);
  const baselineJson = JSON.stringify(baseline.widgetLayout);
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 4', 'edit mode for grouped splitter');
  const groupedSelector = '.cf-splitter-y[data-cf-split-first="tagsChartBar weaknessChartBar"][data-cf-split-second="speedChartHBar"]';
  await waitForExpression(session, '!!document.querySelector(' + JSON.stringify(groupedSelector) + ')', 'single grouped y splitter rendered');
  const yCount = await session.evaluate('document.querySelectorAll(".cf-splitter-y").length');
  assert(yCount === 2, 'expected one grouped y splitter plus the lower pair, got ' + yCount);
  await session.evaluate('document.querySelector(' + JSON.stringify(groupedSelector) + ').scrollIntoView({ block: "center" })');
  await delay(150);
  const center = await session.evaluate('(() => { const el = document.querySelector(' + JSON.stringify(groupedSelector) + '); if (!el) return null; const rect = el.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; })()');
  assert(center, 'missing grouped y splitter');
  await mouseDrag(session, center, { x: center.x, y: center.y + 60 });
  const split = await waitForGridNodes(session, (nodes) => nodes.tagsChartBar && nodes.weaknessChartBar && nodes.speedChartHBar && nodes.tagsChartBar.h > initial.tagsChartBar.h && nodes.weaknessChartBar.h === nodes.tagsChartBar.h && nodes.speedChartHBar.y === nodes.tagsChartBar.y + nodes.tagsChartBar.h && nodes.speedChartHBar.h < initial.speedChartHBar.h, 'grouped y splitter grows both top cards and shrinks bottom');
  const delta = split.tagsChartBar.h - initial.tagsChartBar.h;
  assert(delta > 0, 'grouped y splitter did not move');
  assert(split.weaknessChartBar.h === initial.weaknessChartBar.h + delta, 'top right widget did not share the height delta');
  assert(split.speedChartHBar.h === initial.speedChartHBar.h - delta, 'bottom widget did not give up the same delta');
  assert(split.speedChartHBar.y + split.speedChartHBar.h === initial.speedChartHBar.y + initial.speedChartHBar.h, 'grouped splitter changed the bottom edge');
  assert(split.tagsChartBar.x === initial.tagsChartBar.x && split.tagsChartBar.w === initial.tagsChartBar.w && split.weaknessChartBar.x === initial.weaknessChartBar.x && split.weaknessChartBar.w === initial.weaknessChartBar.w, 'grouped y splitter changed columns');
  assertNodesUnchanged(initial, split, ['tagsChartBar', 'weaknessChartBar', 'speedChartHBar'], 'grouped y splitter moved other widgets');
  const pending = await readSettings(session);
  assert(JSON.stringify(pending.widgetLayout) === baselineJson, 'grouped splitter leaked to settings before Done');
  await session.evaluate(sel('#cf-layout-cancel') + '.click()');
  await waitForExpression(session, 'document.querySelectorAll(".cf-card-edit-bar").length === 0', 'edit bars removed after grouped cancel');
  await waitForExpression(session, 'document.querySelector("#cf-analytics-dashboard").classList.contains("grid-stack-static")', 'dashboard static after grouped cancel');
  const restored = await waitForGridNodes(session, (nodes) => nodes.tagsChartBar && nodes.tagsChartBar.h === initial.tagsChartBar.h && nodes.weaknessChartBar && nodes.weaknessChartBar.h === initial.weaknessChartBar.h && nodes.speedChartHBar && nodes.speedChartHBar.y === initial.speedChartHBar.y, 'cancel restores grouped splitter geometry');
  assertNodesUnchanged(initial, restored, [], 'cancel did not restore grouped splitter geometry');
  const cancelled = await readSettings(session);
  assert(JSON.stringify(cancelled.widgetLayout) === baselineJson, 'grouped cancel changed settings');
  await session.evaluate('window.CFGalleryTest.showAll()');
  await waitForExpression(session, 'document.querySelectorAll("[data-cf-widget-id]").length === ' + WIDGET_COUNT, 'all widgets restored after grouped splitter');
}});
checks.push({ name: 'library modal lists every widget, traps focus, and closes on Escape or its close button', fn: async (session) => {
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, '!!' + sel('#cf-library-btn'), 'edit toolbar');
  await session.evaluate(sel('#cf-library-btn') + '.click()');
  await waitForExpression(session, '!!' + sel('#cf-library-modal'), 'library modal');
  const cards = await session.evaluate('document.querySelectorAll("[data-cf-library-card]").length');
  assert(cards === WIDGET_COUNT, 'library shows ' + cards + ' cards, expected ' + WIDGET_COUNT);
  const previews = await session.evaluate('document.querySelectorAll("[data-cf-library-preview]").length');
  assert(previews === WIDGET_COUNT, 'library shows ' + previews + ' previews');
  const canvases = await session.evaluate('document.querySelectorAll("[data-cf-library-preview] canvas").length');
  assert(canvases > 0, 'library previews rendered no canvases');
  const libraryDialog = await session.evaluate("(() => {\n  const node = document.querySelector(\"#cf-library-modal [role=\\\"dialog\\\"]\");\n  if (!node) return null;\n  const label = document.getElementById(node.getAttribute('aria-labelledby'));\n  return { modal: node.getAttribute('aria-modal'), label: label ? label.textContent.trim() : '' };\n})()");
  assert(libraryDialog, 'library modal has no role=dialog node');
  assert(libraryDialog.modal === 'true', 'library dialog is not aria-modal');
  assert(libraryDialog.label.length > 0, 'library dialog has no accessible name');
  const LIBRARY_FOCUS_INSIDE = "(() => { var node = document.querySelector(\"#cf-library-modal [role=\\\"dialog\\\"]\"); return !!(document.activeElement && node && node.contains(document.activeElement)); })()";
  const LIBRARY_FOCUS_STOPS = "(() => { var node = document.querySelector(\"#cf-library-modal [role=\\\"dialog\\\"]\"); return node ? Array.prototype.slice.call(node.querySelectorAll('button, [tabindex]:not([tabindex=\\\"-1\\\"])')) : []; })()";
  const libraryStops = await session.evaluate(LIBRARY_FOCUS_STOPS + '.length');
  // 全部控件都在仪表盘时，库里只剩关闭按钮一个可聚焦元素；至少要有它，界面上才没有焦点跑出弹窗。
  assert(libraryStops > 0, 'library dialog exposes ' + libraryStops + ' focus stops');
  assert(await session.evaluate(LIBRARY_FOCUS_INSIDE), 'focus did not move into the library dialog');
  await session.evaluate(LIBRARY_FOCUS_STOPS + '[0].focus()');
  await session.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }))");
  assert(await session.evaluate(LIBRARY_FOCUS_INSIDE), 'Shift+Tab escaped the library dialog');
  await session.evaluate(LIBRARY_FOCUS_STOPS + '.slice(-1)[0].focus()');
  await session.evaluate("document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))");
  assert(await session.evaluate(LIBRARY_FOCUS_INSIDE), 'Tab escaped the library dialog');
  await session.evaluate("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
  await waitForExpression(session, '!' + sel('#cf-library-modal'), 'library modal closed on Escape');
  const focusInfo = await session.evaluate('JSON.stringify({ id: document.activeElement && document.activeElement.id, tag: document.activeElement && document.activeElement.tagName, text: document.activeElement && (document.activeElement.textContent || "").trim().slice(0, 20) })');
  assert(focusInfo && focusInfo !== 'null', 'focus was not restored after closing: ' + focusInfo);
  await session.evaluate(sel('#cf-library-btn') + '.click()');
  await waitForExpression(session, '!!' + sel('#cf-library-modal'), 'library modal reopened');
  await session.evaluate(sel('#cf-library-modal button') + '.click()');
  await waitForExpression(session, '!' + sel('#cf-library-modal'), 'library modal closed by close button');
  await session.evaluate(sel('#cf-edit-btn') + '.click()');
  await waitForExpression(session, '!' + sel('#cf-library-btn'), 'edit toolbar hidden');
}});

checks.push({ name: 'growth series chips toggle and persist', fn: async (session) => {
  const count = await session.evaluate('(' + SERIES_CHIPS + ').length');
  assert(count >= 2, 'growth chart has ' + count + ' series chips');
  const beforePressed = await session.evaluate('(' + SERIES_CHIPS + ')[1].getAttribute("aria-pressed")');
  await session.evaluate('(' + SERIES_CHIPS + ')[1].click()');
  await delay(300);
  const afterPressed = await session.evaluate('(' + SERIES_CHIPS + ')[1].getAttribute("aria-pressed")');
  assert(beforePressed !== afterPressed, 'series chip state did not change');
  const settings = await readSettings(session);
  const saved = settings.growthRatingSeries || null;
  assert(saved, 'growthRatingSeries was not persisted');
  const values = Object.keys(saved).map((key) => saved[key]);
  assert(values.indexOf(false) !== -1, 'persisted series has no hidden entry: ' + JSON.stringify(saved));
  await session.evaluate('(' + SERIES_CHIPS + ')[1].click()');
  await delay(300);
  const restored = await session.evaluate('(' + SERIES_CHIPS + ')[1].getAttribute("aria-pressed")');
  assert(restored === beforePressed, 'series chip did not restore');
}});

checks.push({ name: 'data export modal builds a preview and closes on Escape', fn: async (session) => {
  await session.evaluate(sel('#cf-data-export-btn') + '.click()');
  await waitForExpression(session, '!!' + sel('#cf-data-export-modal'), 'data export modal');
  await selectAllPeriod(session);
  const preview = await session.evaluate(sel('#cf-data-export-preview') + '.textContent');
  assert(preview && preview.trim().length > 20, 'export preview is empty');
  const downloadEnabled = await session.evaluate('!' + sel('#cf-data-export-download') + '.disabled');
  assert(downloadEnabled, 'download button is disabled with data loaded');
  const modalFlag = await session.evaluate(sel('#cf-data-export-modal [role=dialog]') + '.getAttribute("aria-modal")');
  assert(modalFlag === 'true', 'export dialog aria-modal is ' + modalFlag);
  await session.evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
  await waitForExpression(session, '!' + sel('#cf-data-export-modal'), 'export modal closed on Escape');
}});

checks.push({ name: 'data export download produces one markdown file', fn: async (session) => {
  await session.evaluate(sel('#cf-data-export-btn') + '.click()');
  await waitForExpression(session, '!!' + sel('#cf-data-export-modal'), 'data export modal');
  await selectAllPeriod(session);
  const started = session.waitForEvent('Browser.downloadWillBegin');
  await session.evaluate(sel('#cf-data-export-download') + '.click()');
  const begin = await withTimeout(started, 10000, 'download start');
  assert(/\.md$/i.test(begin.suggestedFilename || ''), 'unexpected download filename: ' + begin.suggestedFilename);
  await session.evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
  await waitForExpression(session, '!' + sel('#cf-data-export-modal'), 'export modal closed');
}});

checks.push({ name: 'page logged no console or runtime errors', fn: async (session) => {
  const statusErrors = await session.evaluate([
    '(() => {',
    '  const problems = [];',
    '  document.querySelectorAll("[data-state=error]").forEach((node) => problems.push(node.textContent));',
    '  return problems;',
    '})()',
  ].join('\n'));
  assert(statusErrors.length === 0, 'gallery error states: ' + statusErrors.join(' | '));
  assert(session.pageErrors.length === 0, 'runtime errors: ' + session.pageErrors.join(' | '));
  assert(session.consoleErrors.length === 0, 'console errors: ' + session.consoleErrors.join(' | '));
}});

async function run() {
  const chrome = findChrome();
  const jsonOutput = process.argv.includes('--json');
  if (!chrome) {
    console.log('SKIP e2e-gallery: no Chrome/Edge binary found (set CHROME_PATH to enable)');
    return 2;
  }
  const profileDir = await mkdtemp(join(tmpdir(), 'cf-e2e-'));
  const downloadDir = join(profileDir, 'downloads');
  await mkdir(downloadDir, { recursive: true });
  // CHROME_PATH 可覆盖浏览器位置；E2E_CHROME_ARGS 用来传入 CI 容器需要的额外参数（例如 --no-sandbox）。
  const extraArgs = (process.env.E2E_CHROME_ARGS || '').split(/\s+/).filter(Boolean);
  const child = spawn(chrome, [
    '--headless=new',
    ...extraArgs,
    '--remote-debugging-port=0',
    '--user-data-dir=' + profileDir,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    // GitHub Actions 容器（以及多数 CI 容器）缺少 /dev/shm 与共享内存，Chrome 会卡在
    // 启动阶段而不写 DevToolsActivePort；下列参数是该环境的标准组合。
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--window-size=' + VIEWPORT_WIDTH + ',' + VIEWPORT_HEIGHT,
    'about:blank',
  ], { stdio: 'ignore' });

  let exitCode = 0;
  const results = [];
  try {
    const port = await waitForDevtoolsPort(profileDir, child);
    const versionResponse = await fetch('http://127.0.0.1:' + port + '/json/version');
    const version = await versionResponse.json();
    const targetId = await createPageTarget(port);
    const targetResponse = await fetch('http://127.0.0.1:' + port + '/json/list');
    const targets = await targetResponse.json();
    const page = targets.find((item) => item.id === targetId);
    if (!page || !page.webSocketDebuggerUrl) throw new Error('page target has no debugger url');
    const session = await CdpSession.connect(page.webSocketDebuggerUrl);
    // Page.setDownloadBehavior 在无头模式里不派发 Browser.download* 事件，必须用 Browser 域并打开 eventsEnabled。
  await session.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir, eventsEnabled: true }).catch(() => {});
    await session.send('Runtime.enable');
    await session.send('Log.enable');
    await session.send('Page.enable');
    const loaded = session.waitForEvent('Page.loadEventFired');
    await session.send('Page.navigate', { url: GALLERY_URL });
    await withTimeout(loaded, BOOT_TIMEOUT_MS, 'page load');

    for (const item of checks) {
      const startedAt = Date.now();
      try {
        await item.fn(session);
        results.push({ name: item.name, ok: true, ms: Date.now() - startedAt });
        if (!jsonOutput) console.log('PASS ' + item.name);
      } catch (err) {
        exitCode = 1;
        results.push({ name: item.name, ok: false, ms: Date.now() - startedAt, error: err.message });
        if (!jsonOutput) console.log('FAIL ' + item.name + '\n     ' + err.message);
      }
    }
    session.close();
  } catch (err) {
    exitCode = 1;
    results.push({ name: 'e2e boot', ok: false, error: err.message });
    console.error('FAIL e2e boot: ' + err.message);
  } finally {
    if (child.exitCode === null) child.kill();
    await delay(200);
    await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }

  if (jsonOutput) {
    console.log(JSON.stringify({
      chrome,
      passed: results.filter((item) => item.ok).length,
      failed: results.filter((item) => !item.ok).length,
      results,
    }, null, 2));
  } else {
    const passed = results.filter((item) => item.ok).length;
    console.log('');
    console.log(passed + '/' + results.length + ' gallery e2e checks passed');
  }
  return exitCode;
}

run().then((code) => {
  process.exitCode = code;
}, (err) => {
  console.error(err);
  process.exitCode = 1;
});
