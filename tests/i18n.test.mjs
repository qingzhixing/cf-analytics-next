import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const i18n = require('../src/i18n.js');

test('i18n module exposes dictionaries and locale helpers', () => {
  assert.equal(typeof i18n.dictionaries, 'object');
  assert.equal(typeof i18n.dictionaries.en, 'object');
  assert.equal(typeof i18n.dictionaries.zh, 'object');
  for (const name of ['translate', 'escapeHtml', 'typeLabel', 'granularityLabel']) {
    assert.equal(typeof i18n[name], 'function', name);
  }
});
