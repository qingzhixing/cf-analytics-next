import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const grid = require('../src/layout-grid.js');

function spec(id, defaultWidth) {
  return { id, defaultWidth: defaultWidth || 'half' };
}

test('width keys map to six-column counts and back', () => {
  assert.equal(grid.widthToColumns('third'), 2);
  assert.equal(grid.widthToColumns('half'), 3);
  assert.equal(grid.widthToColumns('twoThirds'), 4);
  assert.equal(grid.widthToColumns('full'), 6);
  assert.equal(grid.widthToColumns('unknown'), 0);
  assert.equal(grid.columnsToWidthKey(3), 'half');
  assert.equal(grid.columnsToWidthKey(5), '');
});

test('rowsForHeight converts pixels using cell height and margin', () => {
  assert.equal(grid.rowsForHeight(400), 21);
  assert.equal(grid.rowsForHeight(520), 27);
  assert.equal(grid.rowsForHeight(200), 11);
  assert.equal(grid.rowsForHeight('bad'), grid.MIN_HEIGHT);
  assert.equal(grid.rowsForHeight(10), grid.MIN_HEIGHT);
});

test('height presets mirror the pixel-height conversion', () => {
  assert.deepEqual(grid.HEIGHT_PRESETS.map(preset => [preset.rows, preset.height]), [
    [9, '160px'],
    [11, '200px'],
    [13, '240px'],
    [15, '280px'],
    [17, '320px'],
    [19, '360px'],
    [21, '400px'],
    [23, '440px'],
    [25, '480px'],
    [27, '520px'],
    [29, '560px'],
    [31, '600px'],
    [33, '640px'],
  ]);
  for (const preset of grid.HEIGHT_PRESETS) {
    assert.equal(preset.rows, grid.rowsForHeight(parseFloat(preset.height)));
    assert.equal(preset.rows, grid.rowsForHeight(preset.height));
  }
  assert.ok(grid.HEIGHT_PRESETS[grid.HEIGHT_PRESETS.length - 1].rows >= grid.minSizeFor({ kind: 'contestAbility' }).h);
  assert.ok(grid.snapHeightRows(1, grid.minSizeFor({ kind: 'contestAbility' }).h) >= grid.minSizeFor({ kind: 'contestAbility' }).h);
});

test('drag snapping picks the nearest hidden preset and respects minimum sizes', () => {
  assert.deepEqual(grid.WIDTH_PRESETS, [2, 3, 4, 6]);
  assert.equal(grid.snapWidthColumns(1, 2), 2);
  assert.equal(grid.snapWidthColumns(2, 2), 2);
  assert.equal(grid.snapWidthColumns(5, 2), 4, 'ties prefer the smaller preset');
  assert.equal(grid.snapWidthColumns(5, 3), 4);
  assert.equal(grid.snapWidthColumns(6, 2), 6);
  assert.equal(grid.snapWidthColumns(2, 3), 3, 'minimum wins over a smaller preset');
  assert.equal(grid.snapWidthColumns(1, 4), 4);
  assert.equal(grid.snapHeightRows(10, 16), 17);
  assert.equal(grid.snapHeightRows(17, 16), 17);
  assert.equal(grid.snapHeightRows(20, 16), 19);
  assert.equal(grid.snapHeightRows(21, 16), 21);
  assert.equal(grid.snapHeightRows(22, 16), 21, 'ties prefer the smaller preset');
  assert.equal(grid.snapHeightRows(25, 16), 25);
  assert.equal(grid.snapHeightRows(30, 16), 29, 'ties prefer the smaller preset');
  assert.equal(grid.snapHeightRows(40, 16), 33);
});

test('legacy ordered layout is shelf-packed and equalizes row heights', () => {
  const entries = [
    { id: 'a', width: 'full', spec: spec('a', 'full') },
    { id: 'b', width: 'half', spec: spec('b', 'half') },
    { id: 'c', width: 'half', spec: spec('c', 'half') },
    { id: 'd', width: 'third', spec: spec('d', 'third') },
  ];
  const heights = { a: 400, b: 520, c: 400, d: 200 };
  const result = grid.materialize(entries, { heightFor: s => heights[s.id] });
  assert.deepEqual(result.map(item => [item.id, item.x, item.y, item.w, item.h]), [
    ['a', 0, 0, 6, 21],
    ['b', 0, 21, 3, 27],
    ['c', 3, 21, 3, 27],
    ['d', 0, 48, 2, 11],
  ]);
  assert.equal(result.some(item => item.autoPosition), false);
});

test('explicit layout preserves x/y and keeps free w/h', () => {
  const entries = [
    { id: 'a', width: 'half', x: 0, y: 4, w: 6, h: 10, spec: spec('a', 'half') },
    { id: 'b', width: 'third', x: 2, y: 0, spec: spec('b', 'third') },
  ];
  const result = grid.materialize(entries, { heightFor: () => 400 });
  assert.equal(result[0].x, 0);
  assert.equal(result[0].y, 4);
  assert.equal(result[0].w, 6);
  assert.equal(result[0].h, 10);
  assert.equal(result[1].x, 2);
  assert.equal(result[1].y, 0);
  assert.equal(result[1].w, 2); // third
  assert.equal(result[1].h, 21);
});

test('missing coordinates become autoPosition when other entries are explicit', () => {
  const entries = [
    { id: 'a', x: 0, y: 0, w: 3, h: 10, spec: spec('a') },
    { id: 'b', spec: spec('b', 'full') },
  ];
  const result = grid.materialize(entries, { heightFor: () => 400 });
  assert.equal(result[0].autoPosition, false);
  assert.equal(result[1].autoPosition, true);
  assert.equal(result[1].x, null);
  assert.equal(result[1].y, null);
  assert.equal(result[1].w, 6);
});

test('layoutFromNodes keeps only known ids and exact width keys', () => {
  const nodes = [
    { id: 'a', x: 0, y: 1, w: 3, h: 12, el: {}, grid: {} },
    { w: 2, h: 5 },
    { id: 'b', x: 2, y: 0, w: 5, h: 9 },
  ];
  assert.deepEqual(grid.layoutFromNodes(nodes), [
    { id: 'a', width: 'half', x: 0, y: 1, w: 3, h: 12 },
    { id: 'b', x: 2, y: 0, w: 5, h: 9 },
  ]);
});

test('minSizeFor protects axes and legends and clamps materialized sizes', () => {
  assert.deepEqual(grid.minSizeFor({ kind: 'growth' }), { w: 3, h: 14 });
  assert.deepEqual(grid.minSizeFor({ kind: 'tagsBar', view: 'bar' }), { w: 2, h: 12 });
  assert.deepEqual(grid.minSizeFor({ kind: 'tagsBar', view: 'pie' }), { w: 2, h: 12 });
  assert.deepEqual(grid.minSizeFor({ kind: 'categorical', view: 'vBar' }), { w: 3, h: 12 });
  assert.deepEqual(grid.minSizeFor({ kind: 'categorical', view: 'hBar' }), { w: 2, h: 12 });
  assert.deepEqual(grid.minSizeFor(null), { w: 2, h: 4 });
  const result = grid.materialize([
    { id: 'w', w: 1, h: 2, x: 0, y: 0, spec: { id: 'w', kind: 'weakness', view: 'bar' } },
    { id: 'v', width: 'third', h: 5, x: 0, y: 0, spec: { id: 'v', kind: 'categorical', view: 'vBar' } },
  ], { heightFor: () => 400 });
  assert.deepEqual(result.map(item => [item.id, item.w, item.h]), [
    ['w', 2, 12],
    ['v', 3, 12],
  ]);
});

test('grid options use float mode and toggle static mode', () => {
  const editing = grid.buildGridOptions(true);
  const view = grid.buildGridOptions(false);
  assert.equal(editing.column, 6);
  assert.equal(editing.mode, 'float');
  assert.equal(editing.float, undefined);
  assert.equal(editing.staticGrid, false);
  assert.equal(view.staticGrid, true);
  assert.equal(editing.resizable.handles, 'all');
  assert.equal(editing.alwaysShowResizeHandle, true);
  assert.equal(editing.handle, '.grid-stack-item-content');
});

test('shared split width keeps both sides above minimum and snaps to width presets', () => {
  assert.equal(typeof grid.snapSplitWidth, 'function');
  assert.equal(grid.snapSplitWidth(5, 6, 2, 2), 4);
  assert.equal(grid.snapSplitWidth(1, 6, 2, 2), 2);
  assert.equal(grid.snapSplitWidth(2.4, 6, 2, 2), 2, 'ties prefer the narrower left side');
  assert.equal(grid.snapSplitWidth(5, 5, 2, 2), 3);
  assert.equal(grid.snapSplitWidth(6, 4, 2, 2), 2);
  assert.equal(grid.snapSplitWidth(2, 3, 2, 2), null, 'no split can satisfy both minimums');
  assert.equal(grid.snapSplitWidth(4, 6, 3, 2), 4);
});
test('shared split height keeps both sides above minimum and snaps to height presets', () => {
  assert.equal(typeof grid.snapSplitHeight, 'function');
  assert.equal(grid.snapSplitHeight(23, 50, 12, 12), 23);
  assert.equal(grid.snapSplitHeight(16, 30, 14, 12), 15, 'ties prefer the shorter top side');
  assert.equal(grid.snapSplitHeight(4, 30, 12, 12), 13);
  assert.equal(grid.snapSplitHeight(30, 30, 12, 12), 17);
  assert.equal(grid.snapSplitHeight(12, 24, 12, 12), 12, 'fallback stays within minimums when no preset fits');
  assert.equal(grid.snapSplitHeight(12, 20, 12, 12), null, 'no split can satisfy both minimums');
});

test('shared split offsets snap a group delta within every card minimum', () => {
  assert.equal(typeof grid.snapSplitWidthOffset, 'function');
  assert.equal(typeof grid.snapSplitHeightOffset, 'function');
  assert.equal(grid.snapSplitWidthOffset(0.6, 3, -1, 1), 1, 'width offset snaps to the next column preset');
  assert.equal(grid.snapSplitWidthOffset(-0.6, 3, -1, 1), -1);
  assert.equal(grid.snapSplitWidthOffset(3, 3, -1, 1), 1, 'width offset clamps to the group limit');
  assert.equal(grid.snapSplitHeightOffset(1, 21, -2, 5), 0, 'Height ties prefer the smaller preset');
  assert.equal(grid.snapSplitHeightOffset(3, 21, -2, 5), 2);
  assert.equal(grid.snapSplitHeightOffset(0, 21, 4, 2), null, 'an empty group range cannot be split');
  assert.equal(grid.snapSplitHeightOffset(0, 12, 0, 0), 0, 'fallback stays inside a range with no preset');
});
test('ordered gravity packs nodes upward without crossing cards above them', () => {
  assert.equal(typeof grid.settleOrderedNodes, 'function');
  const nodes = [
    { id: 'top', x: 0, y: 4, w: 2, h: 4 },
    { id: 'middle', x: 3, y: 16, w: 3, h: 4 },
    { id: 'bottom', x: 0, y: 30, w: 2, h: 4 },
  ];
  assert.deepEqual(grid.settleOrderedNodes(nodes), [
    { id: 'top', y: 0 },
    { id: 'middle', y: 4 },
    { id: 'bottom', y: 8 },
  ]);
});

test('ordered gravity does not let a small card leap over a wide card above it', () => {
  const nodes = [
    { id: 'wide', x: 2, y: 0, w: 4, h: 6 },
    { id: 'small', x: 0, y: 12, w: 2, h: 4 },
  ];
  assert.deepEqual(grid.settleOrderedNodes(nodes), [
    { id: 'wide', y: 0 },
    { id: 'small', y: 6 },
  ]);
});

test('ordered gravity keeps side-by-side staggered cards free to rise while fixed cards stay put', () => {
  const nodes = [
    { id: 'left', x: 0, y: 0, w: 2, h: 10 },
    { id: 'right', x: 3, y: 5, w: 3, h: 4 },
    { id: 'pinned', x: 0, y: 20, w: 2, h: 4 },
  ];
  assert.deepEqual(grid.settleOrderedNodes(nodes, { fixedIds: ['pinned'] }), [
    { id: 'left', y: 0 },
    { id: 'right', y: 0 },
    { id: 'pinned', y: 20 },
  ]);
  assert.deepEqual(grid.settleOrderedNodes(nodes), [
    { id: 'left', y: 0 },
    { id: 'right', y: 0 },
    { id: 'pinned', y: 10 },
  ]);
});

test('ordered gravity ignores entries without full coordinates and leaves fixed rows unchanged', () => {
  assert.deepEqual(grid.settleOrderedNodes([
    { id: 'new-widget', width: 'half' },
    { id: 'a', x: 0, y: 9, w: 3, h: 4 },
    { id: 'b', x: 3, y: 20, w: 3, h: 4 },
  ], { fixedIds: ['a'] }), [
    { id: 'a', y: 9 },
    { id: 'b', y: 13 },
  ]);
});
