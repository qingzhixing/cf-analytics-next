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

test('translate selects the active language and falls back to English and key', () => {
  assert.equal(i18n.translate('zh', 'loadingFetch'), i18n.dictionaries.zh.loadingFetch);
  assert.equal(i18n.translate('en', 'loadingFetch'), i18n.dictionaries.en.loadingFetch);
  assert.equal(i18n.translate('unknown-lang', 'loadingFetch'), i18n.dictionaries.en.loadingFetch);
  assert.equal(i18n.translate('zh', 'missingKey'), 'missingKey');
  assert.equal(i18n.translate('en', 'replayLiveWrong', { n: 3 }), '3 WA live');
});

test('translations stay in sync between English and Chinese', () => {
  assert.deepEqual(Object.keys(i18n.dictionaries.en).sort(), Object.keys(i18n.dictionaries.zh).sort());
  assert.ok(Object.keys(i18n.dictionaries.en).length > 100);
});

test('escapeHtml escapes text and nullish values', () => {
  assert.equal(i18n.escapeHtml('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(i18n.escapeHtml(null), '');
  assert.equal(i18n.escapeHtml(undefined), '');
});

test('typeLabel and granularityLabel translate from fixed vocabularies', () => {
  assert.equal(i18n.typeLabel('CONTESTANT', 'en'), i18n.dictionaries.en.typeContestant);
  assert.equal(i18n.typeLabel('OUT_OF_COMPETITION', 'zh'), i18n.dictionaries.zh.typeOutOfCompetition);
  assert.equal(i18n.typeLabel('VIRTUAL', 'en'), i18n.dictionaries.en.typeVirtual);
  assert.equal(i18n.typeLabel('PRACTICE', 'zh'), i18n.dictionaries.zh.typePractice);
  assert.equal(i18n.typeLabel('OTHER', 'en'), i18n.dictionaries.en.typeOther);
  assert.equal(i18n.granularityLabel('14d', 'en'), i18n.dictionaries.en.gran14d);
  assert.equal(i18n.granularityLabel('quarter', 'zh'), i18n.dictionaries.zh.granQuarter);
  assert.equal(i18n.granularityLabel('month', 'en'), i18n.dictionaries.en.granMonth);
  assert.equal(i18n.granularityLabel('anything', 'zh'), i18n.dictionaries.zh.granMonth);
});
