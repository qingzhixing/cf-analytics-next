import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const format = require('../src/format.js');

test('format module builds a text helper set from injected translator and escaper', () => {
  assert.equal(typeof format.createText, 'function');
  const text = format.createText({
    escapeHtml: value => String(value === null || value === undefined ? '' : value),
    translate: key => key,
  });
  for (const name of ['formatDate', 'formatClock', 'validRelativeSeconds', 'problemUrl', 'contestUrl', 'getRatingColor', 'ratingBadgeHtml', 'problemRowHtml', 'deltaHtml']) {
    assert.equal(typeof text[name], 'function', name);
  }
});
