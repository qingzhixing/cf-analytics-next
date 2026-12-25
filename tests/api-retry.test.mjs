import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// content.js 是整文件 IIFE，需要一个能跑到结尾的最小页面环境：init() 会因为没有 DOM 提前失败，
// 但我们只取它挂出来的 __CF_INTERNALS__ 探针。
const dependencyFiles = [
  'src/analytics.js',
  'src/chart-catalog.js',
  'src/pie-merge.js',
  'src/download.js',
  'src/theme.js',
  'src/cache.js',
  'src/periods.js',
  'src/mle.js',
  'src/contest.js',
  'src/data-export.js',
  'src/settings.js',
  'src/i18n.js',
  'src/format.js',
  'src/chart-axis.js',
  'src/growth-rating-series.js',
  'src/chart-entries.js',
  'src/widget-previews.js',
  'src/settings-modal.js',
  'src/data-export-modal.js',
  'src/library-modal.js',
  'src/chart-lifecycle.js',
  'src/export-stage.js',
  'src/layout-grid.js',
  'src/layout-editor.js',
  'src/bar-zoom.js',
];

function stub() {
  const fn = () => stub();
  const proxy = new Proxy(fn, {
    get(target, key) {
      if (key === Symbol.toPrimitive) return () => '';
      if (key === 'then') return undefined;
      return stub();
    },
    apply() { return stub(); },
    construct() { return stub(); },
  });
  return proxy;
}

async function loadInternals() {
  const storage = new Map();
  const document = {
    readyState: 'loading',
    addEventListener() {},
    removeEventListener() {},
    getElementById() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    createElement() { return stub(); },
    createTextNode() { return stub(); },
    head: stub(),
    body: stub(),
    documentElement: stub(),
  };
  const context = vm.createContext({
    console: { log() {}, warn() {}, error() {} },
    setTimeout, clearTimeout, setInterval, clearInterval,
    URL, TextEncoder, TextDecoder, Blob, AbortController,
    fetch: async () => { throw new Error('network disabled in tests'); },
    document,
    location: { pathname: '/profile/tourist', href: 'https://codeforces.com/profile/tourist' },
    navigator: { language: 'en' },
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => { storage.set(key, String(value)); },
      removeItem: (key) => { storage.delete(key); },
    },
    indexedDB: undefined,
    matchMedia: () => ({ addEventListener() {}, removeEventListener() {}, matches: false }),
    innerWidth: 1400,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
  });
  context.window = context;
  context.globalThis = context;
  for (const file of dependencyFiles) {
    vm.runInContext(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), context, { filename: file });
  }
  vm.runInContext(readFileSync(new URL('../content.js', import.meta.url), 'utf8'), context, { filename: 'content.js' });
  // init() 在无 DOM 环境里必然异步失败（没有 #pageContent）；先吞掉这次 rejection，
  // 免得它跑进测试运行器被算成失败。
  const swallow = () => {};
  process.on('unhandledRejection', swallow);
  await new Promise((resolve) => setTimeout(resolve, 50));
  process.removeListener('unhandledRejection', swallow);
  return context.__CF_INTERNALS__;
}

const internals = await loadInternals();

function response(body, status) {
  return { ok: (status || 200) < 400, status: status || 200, json: async () => body };
}

test('content.js exposes the API retry helpers for tests', () => {
  assert.equal(typeof internals.fetchApiJson, 'function');
  assert.equal(typeof internals.isFreshProfile, 'function');
  assert.deepEqual(Array.from(internals.API_RETRY_DELAYS_MS), [1200, 3000]);
});

test('rate limited and 5xx responses are retried, then succeed', async () => {
  const calls = [];
  const waits = [];
  const notices = [];
  const queue = [response({ status: 'FAILED', comment: 'Call limit exceeded' }, 429), response({ status: 'OK', result: [1, 2] })];
  const json = await internals.fetchApiJson('https://codeforces.com/api/user.status?handle=a', {
    fetchImpl: async (url) => { calls.push(url); return queue.shift(); },
    sleep: async (ms) => { waits.push(ms); },
    onRetry: (error, attempt, delay) => notices.push({ status: error.status, attempt, delay }),
  });
  assert.deepEqual(Array.from(json.result), [1, 2]);
  assert.equal(calls.length, 2);
  assert.deepEqual(waits, [1200]);
  assert.deepEqual(notices, [{ status: 429, attempt: 0, delay: 1200 }]);
});

test('permanent API failures are thrown without retrying', async () => {
  let calls = 0;
  await assert.rejects(
    () => internals.fetchApiJson('https://codeforces.com/api/user.rating?handle=a', {
      fetchImpl: async () => { calls += 1; return response({ status: 'FAILED', comment: 'handle: User with handle a not found' }); },
      sleep: async () => { throw new Error('should not sleep'); },
    }),
    /User with handle a not found/,
  );
  assert.equal(calls, 1);
});

test('retries stop after the configured delays and surface the last status', async () => {
  const waits = [];
  await assert.rejects(
    () => internals.fetchApiJson('https://codeforces.com/api/problemset.problems', {
      fetchImpl: async () => response({ status: 'FAILED', comment: 'busy' }, 503),
      sleep: async (ms) => { waits.push(ms); },
    }),
    (error) => error.status === 503,
  );
  assert.deepEqual(waits, [1200, 3000]);
});

test('minute-level call limits are retryable but hour/day quotas are not', () => {
  assert.equal(internals.isRetryableApiComment({ comment: 'Call limit exceeded. Try again in 0.5 minutes or use a larger period' }), true);
  assert.equal(internals.isRetryableApiComment({ comment: 'Call limit exceeded per day' }), false);
  assert.equal(internals.isRetryableApiComment({ comment: 'handle: User not found' }), false);
  assert.equal(internals.isRetryableApiComment(null), false);
});

test('profile cache TTL treats two minute old records as fresh', () => {
  const now = 1_700_000_000_000;
  assert.equal(internals.PROFILE_TTL_MS, 120000);
  assert.equal(internals.isFreshProfile({ updatedAt: now - 30000 }, now), true);
  assert.equal(internals.isFreshProfile({ updatedAt: now - 130000 }, now), false);
  assert.equal(internals.isFreshProfile({}, now), false);
  assert.equal(internals.isFreshProfile(null, now), false);
});

test('rate limited failures produce a rate limit message instead of a generic one', () => {
  const limited = internals.apiFailureMessage({ status: 429 });
  const forbidden = internals.apiFailureMessage({ status: 403 });
  const offline = internals.apiFailureMessage(new Error('offline'));
  assert.match(limited, /HTTP 429/);
  assert.match(forbidden, /HTTP 403/);
  assert.doesNotMatch(offline, /HTTP/);
});
