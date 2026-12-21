import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const settingsSource = readFileSync(new URL('../src/settings.js', import.meta.url), 'utf8');
const STORAGE_KEY = 'cf_analytics_settings';

function createExt(store, mode) {
  const listeners = [];
  const writes = [];
  const local = {
    get(key, callback) {
      const out = {};
      if (Object.prototype.hasOwnProperty.call(store, key)) out[key] = store[key];
      if (mode === 'callback') {
        if (typeof callback === 'function') callback(out);
        return undefined;
      }
      const promise = Promise.resolve(out);
      if (mode === 'both' && typeof callback === 'function') callback(out);
      return promise;
    },
    set(value, callback) {
      Object.assign(store, value);
      writes.push(value);
      if (mode === 'callback') {
        if (typeof callback === 'function') callback();
        return undefined;
      }
      return Promise.resolve();
    },
  };
  return {
    ext: {
      storage: {
        local,
        onChanged: {
          addListener(listener) { listeners.push(listener); },
          removeListener(listener) {
            const index = listeners.indexOf(listener);
            if (index !== -1) listeners.splice(index, 1);
          },
        },
      },
    },
    store,
    writes,
    emit(changes, areaName) { listeners.slice().forEach((listener) => listener(changes, areaName)); },
    listenerCount() { return listeners.length; },
  };
}

function makeLegacyStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    map,
    api: {
      getItem: (key) => (map.has(key) ? map.get(key) : null),
      setItem: (key, value) => { map.set(key, String(value)); },
      removeItem: (key) => { map.delete(key); },
    },
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadSettings(globals) {
  const context = vm.createContext(Object.assign({ console }, globals));
  vm.runInContext(settingsSource, context);
  return context.CFSettings;
}

test('loads extension settings and prefers browser over chrome for promise and callback storage APIs', async () => {
  const first = { language: 'zh', theme: 'dark' };
  const second = { language: 'en', theme: 'light' };
  const browser = createExt({ [STORAGE_KEY]: first }, 'promise');
  const chrome = createExt({ [STORAGE_KEY]: second }, 'callback');
  const settings = loadSettings({ browser: browser.ext, chrome: chrome.ext });
  assert.equal(settings.hasExtensionStorage(), true);
  assert.deepEqual(await settings.load(), first);
  assert.deepEqual(await loadSettings({ chrome: chrome.ext }).load(), second);
  assert.deepEqual(await loadSettings({ chrome: createExt({ [STORAGE_KEY]: first }, 'both').ext }).load(), first);
});

test('migrates legacy localStorage settings into extension storage once', async () => {
  const legacy = makeLegacyStorage({ [STORAGE_KEY]: JSON.stringify({ language: 'zh', theme: 'dark' }) });
  const extension = createExt({}, 'callback');
  const settings = loadSettings({ browser: extension.ext, localStorage: legacy.api });
  assert.deepEqual(plain(await settings.load()), { language: 'zh', theme: 'dark' });
  assert.deepEqual(plain(extension.store[STORAGE_KEY]), { language: 'zh', theme: 'dark' });
  assert.equal(legacy.map.has(STORAGE_KEY), false);

  const freshLegacy = makeLegacyStorage({ [STORAGE_KEY]: JSON.stringify({ language: 'zh' }) });
  const freshSettings = loadSettings({ browser: createExt({}, 'promise').ext, localStorage: freshLegacy.api });
  assert.deepEqual(plain(await freshSettings.load({ migrateLegacy: false })), {});
  assert.equal(freshLegacy.map.has(STORAGE_KEY), true);
});

test('updates extension settings, skips identical writes, and subscribes to local changes', async () => {
  const extension = createExt({ [STORAGE_KEY]: { language: 'en', extra: 1 } }, 'promise');
  const settings = loadSettings({ browser: extension.ext });
  const merged = await settings.update({ language: 'zh', theme: 'dark' });
  assert.deepEqual(plain(merged), { language: 'zh', extra: 1, theme: 'dark' });
  assert.deepEqual(plain(extension.store[STORAGE_KEY]), plain(merged));
  assert.equal(extension.writes.length, 1);
  await settings.update({ language: 'zh' });
  assert.equal(extension.writes.length, 1);

  const seen = [];
  const unsubscribe = settings.subscribe((value) => seen.push(value));
  assert.equal(extension.listenerCount(), 1);
  extension.emit({ other: { newValue: 1 } }, 'local');
  extension.emit({ [STORAGE_KEY]: { newValue: { language: 'en' } } }, 'sync');
  extension.emit({ [STORAGE_KEY]: { newValue: { language: 'en' } } }, 'local');
  assert.deepEqual(plain(seen), [{ language: 'en' }]);
  unsubscribe();
  assert.equal(extension.listenerCount(), 0);
});

test('falls back to localStorage without extension storage and uses storage events', async () => {
  const legacy = makeLegacyStorage({ [STORAGE_KEY]: JSON.stringify({ theme: 'dark' }) });
  const listeners = {};
  const root = {
    localStorage: legacy.api,
    addEventListener(type, listener) { (listeners[type] = listeners[type] || []).push(listener); },
    removeEventListener(type, listener) {
      const list = listeners[type] || [];
      const index = list.indexOf(listener);
      if (index !== -1) list.splice(index, 1);
    },
  };
  const settings = loadSettings(root);
  assert.equal(settings.hasExtensionStorage(), false);
  assert.deepEqual(plain(await settings.load()), { theme: 'dark' });
  assert.deepEqual(plain(await settings.update({ language: 'zh' })), { theme: 'dark', language: 'zh' });
  assert.deepEqual(JSON.parse(legacy.map.get(STORAGE_KEY)), { theme: 'dark', language: 'zh' });

  const seen = [];
  const unsubscribe = settings.subscribe((value) => seen.push(value));
  assert.equal((listeners.storage || []).length, 1);
  for (const listener of listeners.storage || []) {
    listener({ key: 'unrelated', newValue: '{}' });
    listener({ key: STORAGE_KEY, newValue: JSON.stringify({ language: 'en' }) });
  }
  assert.deepEqual(plain(seen), [{ language: 'en' }]);
  unsubscribe();
  assert.equal((listeners.storage || []).length, 0);
});

function createDelayedExt(store, delayMs) {
  const wait = (fn) => new Promise((resolve) => setTimeout(() => resolve(fn()), delayMs));
  const local = {
    get(key) {
      return wait(() => {
        const out = {};
        if (Object.prototype.hasOwnProperty.call(store, key)) out[key] = store[key];
        return out;
      });
    },
    set(value) {
      return wait(() => { Object.assign(store, value); });
    },
  };
  return { storage: { local, onChanged: { addListener() {}, removeListener() {} } } };
}

test('serializes concurrent updates so rapid patches are not lost', async () => {
  const store = { [STORAGE_KEY]: { base: 1 } };
  const settings = loadSettings({ browser: createDelayedExt(store, 5) });
  const results = await Promise.all([
    settings.update({ a: 1 }),
    settings.update({ b: 2 }),
    settings.update({ c: 3 }),
  ]);
  assert.deepEqual(plain(store[STORAGE_KEY]), { base: 1, a: 1, b: 2, c: 3 });
  assert.deepEqual(plain(results[2]), { base: 1, a: 1, b: 2, c: 3 });
});
