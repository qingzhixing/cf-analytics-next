import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const previews = require('../src/widget-previews.js');

test('widget previews module exposes an option factory', () => {
  assert.equal(typeof previews.createPreviewOptions, 'function');
  const api = previews.createPreviewOptions({
    translate: key => key,
    pieColors: () => ['#000'],
    growthSpecHasMetric: () => false,
    getRatingColor: () => '#000',
  });
  assert.equal(typeof api.buildWidgetPreviewOption, 'function');
});
