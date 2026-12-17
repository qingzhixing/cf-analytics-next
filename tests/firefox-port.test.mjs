import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('manifest has Firefox/AMO metadata', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const gecko = manifest.browser_specific_settings?.gecko;
  assert.equal(gecko?.id, 'cf-analytics-pro-max@qingzhixing.dev');
  assert.equal(gecko?.strict_min_version, '140.0');
  assert.deepEqual(gecko?.data_collection_permissions, { required: ['none'] });
});

test('popup uses browser namespace with chrome fallback', () => {
  const source = readFileSync(new URL('../popup.js', import.meta.url), 'utf8');
  const run = (globals) => {
    const elements = [{ getAttribute: () => 'popupTitle', textContent: '' }];
    let onReady;
    const document = {
      addEventListener: (event, handler) => {
        if (event === 'DOMContentLoaded') onReady = handler;
      },
      querySelectorAll: () => elements,
    };
    const context = vm.createContext({ document, ...globals });
    vm.runInContext(source, context);
    onReady();
    return elements[0].textContent;
  };
  assert.equal(
    run({
      browser: { i18n: { getMessage: (key) => 'browser:' + key } },
      chrome: { i18n: { getMessage: (key) => 'chrome:' + key } },
    }),
    'browser:popupTitle',
  );
  assert.equal(
    run({ chrome: { i18n: { getMessage: (key) => 'chrome:' + key } } }),
    'chrome:popupTitle',
  );
});

test('vendored html2canvas patches document.open for Firefox content scripts', () => {
  const lib = readFileSync(new URL('../lib/html2canvas.min.js', import.meta.url), 'utf8');
  assert.match(lib, /\(o\.wrappedJSObject\|\|o\)\.open\(\)/);
  assert.doesNotMatch(lib, /return o\.open\(\),o\.write\(/);
});

test('content image export uses Blob URLs through the download module', () => {
  const content = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(content, /canvas\.toBlob\(/);
  assert.match(content, /downloadBlob\(/);
  assert.doesNotMatch(content, /downloadDataUrl\(/);
  const download = readFileSync(new URL('../src/download.js', import.meta.url), 'utf8');
  assert.match(download, /createObjectURL\(/);
  assert.match(download, /revokeObjectURL\(/);
});
