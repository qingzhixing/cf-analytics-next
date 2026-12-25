import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const barZoom = require('../src/bar-zoom.js');

test('wheel deltas normalize lines and pages to pixels', () => {
  assert.equal(barZoom.WHEEL_STEP_PX, 120);
  assert.equal(barZoom.normalizeWheelDelta(120, 0), 120);
  assert.equal(barZoom.normalizeWheelDelta(-3, 1), -120);
  assert.equal(barZoom.normalizeWheelDelta(1, 2), 400);
  assert.equal(barZoom.normalizeWheelDelta('bad', 0), 0);
  assert.equal(barZoom.normalizeWheelDelta(0, 0), 0);
});

test('wheel accumulation emits whole-row steps and keeps the remainder', () => {
  assert.deepEqual(barZoom.takeWheelSteps(0, 60), { steps: 0, rest: 60 });
  assert.deepEqual(barZoom.takeWheelSteps(60, 70), { steps: 1, rest: 10 });
  assert.deepEqual(barZoom.takeWheelSteps(0, -130), { steps: -1, rest: -10 });
  assert.deepEqual(barZoom.takeWheelSteps(-10, 10), { steps: 0, rest: 0 });
});

test('shiftWindow moves an inclusive row window without changing its size', () => {
  assert.deepEqual(barZoom.shiftWindow(0, 14, 1, 39), { start: 1, end: 15, count: 15, changed: true });
  assert.deepEqual(barZoom.shiftWindow(0, 23, 2, 39), { start: 2, end: 25, count: 24, changed: true });
  assert.deepEqual(barZoom.shiftWindow(4, 17, 0, 39), { start: 4, end: 17, count: 14, changed: false });
});

test('shiftWindow clamps at both ends and normalizes invalid windows', () => {
  assert.deepEqual(barZoom.shiftWindow(0, 14, -1, 39), { start: 0, end: 14, count: 15, changed: false });
  assert.deepEqual(barZoom.shiftWindow(24, 38, 3, 39), { start: 24, end: 38, count: 15, changed: false });
  assert.deepEqual(barZoom.shiftWindow(-5, 40, 1, 39), { start: 0, end: 38, count: 39, changed: false });
  assert.deepEqual(barZoom.shiftWindow(undefined, undefined, 1, 39), { start: 0, end: 38, count: 39, changed: false });
  assert.deepEqual(barZoom.shiftWindow(2, 5, 1, 1), { start: 0, end: 0, count: 1, changed: false });
});
