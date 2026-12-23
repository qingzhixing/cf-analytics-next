# content.js 渐进拆分的顺序

> 日期：2026-12-21（Phase 1–6 已完成，Phase 6 于 2026-12-23 收尾）
> 涉及：`content.js`、`src/`、`manifest.json`、`dev/widget-gallery.html`
> 结论：按契约文档的 Phase 逐簇迁移，每簇配 `createX(ctx)` 契约 + 测试 + e2e 断言。

## 背景

`content.js` 从 4506 行降到约 3781 行（Phase 2–4），再抽 `src/chart-lifecycle.js`（Phase 5）与 `src/export-stage.js`、`src/row-heights.js`、`src/layout-editor.js`（Phase 6），最终 3665 行。契约写在 [../superpowers/specs/2026-12-21-content-refactor-contract.md](../superpowers/specs/2026-12-21-content-refactor-contract.md)。

## 做法

1. 选一簇共享同一批 DOM 所有权的代码（坐标轴、弹窗、系列开关、控件库、图表生命周期、导出舞台、同行等高、布局编辑……）。
2. 新模块用 UMD + `globalThis.CF*`，构造器形如 `createX(ctx)`，`ctx` 显式传入它需要的全部外部能力（i18n、storage、getDashboardEl…），不依赖闭包。
3. 同步三处加载顺序：`manifest.json` 的 `content_scripts[].js`、`dev/widget-gallery.html` 的 `<script>`、以及 `tests/` 里断言顺序的用例（`chart-catalog`、`gallery` 会严格比对）。
4. content.js 里只留薄包装（同名函数委托一行），保证调用点不动。
5. 补 `tests/<module>.test.mjs`；改过的既有测试要跟着改断言路径。
6. 跑 `node --test` + `node scripts/e2e-gallery.mjs`，再用离线 gallery 亲眼看一遍。

## 踩过的坑

- 抽离时容易漏接外层自由变量：导出弹窗抽到 `src/data-export-modal.js` 后漏了 `i18n`，预览恒显示「生成报告失败」（e2e 立刻抓到）。所以 `ctx` 一定要穷举。
- `disposeCharts(scope)` 旧实现因 `getDashboardEl()` 在导出舞台激活时返回舞台内的子节点，`!scope.contains(dom)` 恒成立而被跳过 → 改用 `chartRegistry.disposeChartsInScope(stage.stage)`，并在清空 `renderStage` 之前显式清理。
- 改完 UI 一定要看：单测只验证代码路径，不验证观感。商店素材脚本正好是低成本的目视验证手段。

## Phase 6 完成（2026-12-23）

- 离屏导出：`src/export-stage.js`（`createExportStage` + `createExportCoordinator(ctx)`）。视图覆盖变量仍归 content.js，经 ctx 读写；coordinator 顺序与原实现一致。注意 content.js 传给 coordinator 的 `html2canvas` 必须用函数包装，不能在脚本顶层直接引用全局（Node VM 测试环境没有它）。
- 同行等高：`src/row-heights.js` 的 `getWidgetIntrinsicHeight` / `equalizeWidgetRowHeights(dashboard, onResize)`；content.js 包装并注入 `getDashboardEl()` 与 `chartRegistry.resizeAll`。
- 布局编辑：`src/layout-editor.js` 的 `createLayoutEditor(ctx)`；`dragWidgetId` 收进模块局部，content.js 只留 `reorderWidgetsByDrop` 与三个薄委托。
- 三个模块均用纯 Node 假 DOM 测试（`export-stage` 4、`row-heights` 4、`layout-editor` 3）；导出源码断言迁到 export-stage，布局/等高断言迁到各自模块，顺序断言加进五个测试。全量 211/211、e2e 9/9、lint 0/0/19。
- 剩余：Firefox / Edge 实机回归（CI 仅有 Chromium headless）。
