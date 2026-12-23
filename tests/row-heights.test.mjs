import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rowHeights = require('../src/row-heights.js');

function createCard(options) {
  const opts = options || {};
  const attrs = new Map(Object.entries(opts.attrs || {}));
  const card = {
    style: { height: opts.height || '' },
    getAttribute: name => (attrs.has(name) ? attrs.get(name) : null),
    setAttribute: (name, value) => { attrs.set(name, String(value)); },
    querySelector: selector => (selector === '.cf-card-edit-bar' ? (opts.bar || null) : null),
    getBoundingClientRect: () => ({
      top: typeof opts.top === 'number' ? opts.top : 0,
      height: typeof opts.heightNow === 'function' ? opts.heightNow(card) : (opts.measuredHeight || 0),
    }),
  };
  return card;
}

test('getWidgetIntrinsicHeight prefers a stored intrinsic height', () => {
  const card = createCard({ attrs: { 'data-cf-intrinsic-height': '140px' }, height: '90px', measuredHeight: 500 });
  assert.equal(rowHeights.getWidgetIntrinsicHeight(card), 140);
  assert.equal(card.style.height, '90px');
});

test('getWidgetIntrinsicHeight measures auto height minus the edit bar and restores style', () => {
  const bar = { offsetHeight: 28 };
  const card = createCard({
    bar,
    height: '120px',
    heightNow: current => (current.style.height === 'auto' ? 158 : 120),
  });
  assert.equal(rowHeights.getWidgetIntrinsicHeight(card), 122);
  assert.equal(card.style.height, '120px');

  const plain = createCard({ measuredHeight: 150 });
  assert.equal(rowHeights.getWidgetIntrinsicHeight(plain), 150);
  assert.equal(plain.style.height, '');
});

test('equalizeWidgetRowHeights equalizes cards sharing a row and keeps edit bar offset', () => {
  const bar = { offsetHeight: 24 };
  const cards = [
    createCard({ attrs: { 'data-cf-intrinsic-height': '100px' }, top: 10 }),
    createCard({ attrs: { 'data-cf-intrinsic-height': '180px' }, top: 12, bar }),
    createCard({ attrs: { 'data-cf-intrinsic-height': '90px' }, top: 200 }),
    createCard({ attrs: { 'data-cf-intrinsic-height': '120px' }, top: 201 }),
  ];
  const dashboard = { querySelectorAll: () => cards };
  let resized = 0;
  rowHeights.equalizeWidgetRowHeights(dashboard, () => { resized += 1; });

  assert.equal(cards[0].getAttribute('data-cf-base-height'), '180px');
  assert.equal(cards[1].getAttribute('data-cf-base-height'), '180px');
  assert.equal(cards[2].getAttribute('data-cf-base-height'), '120px');
  assert.equal(cards[3].getAttribute('data-cf-base-height'), '120px');
  assert.equal(cards[0].style.height, '180px');
  assert.equal(cards[1].style.height, '212px');
  assert.equal(cards[2].style.height, '120px');
  assert.equal(cards[3].style.height, '120px');
  assert.equal(resized, 1);
});

test('equalizeWidgetRowHeights handles missing, empty, and single-card dashboards', () => {
  let resized = 0;
  assert.doesNotThrow(() => rowHeights.equalizeWidgetRowHeights(null, () => { resized += 1; }));
  assert.doesNotThrow(() => rowHeights.equalizeWidgetRowHeights({ querySelectorAll: () => [] }, () => { resized += 1; }));
  assert.equal(resized, 0);

  const single = createCard({ attrs: { 'data-cf-intrinsic-height': '77px' }, top: 0 });
  rowHeights.equalizeWidgetRowHeights({ querySelectorAll: () => [single] }, () => { resized += 1; });
  assert.equal(single.getAttribute('data-cf-base-height'), '77px');
  assert.equal(single.style.height, '77px');
  assert.equal(resized, 1);
});
