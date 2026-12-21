# content.js 渐进拆分的顺序

> 日期：2026-12-21（Phase 1–5 已完成）
> 涉及：`content.js`、`src/`、`manifest.json`、`dev/widget-gallery.html`
> 结论：按契约文档的 Phase 逐簇迁移，每簇配 `createX(ctx)` 契约 + 测试 + e2e 断言。

## 背景

`content.js` 从 4506 行降到约 3781 行（Phase 2–4） 후 再抽 `src/chart-lifecycle.js`（Phase 5）。契约写在 [../superpowers/specs/2026-12-21-content-refactor-contract.md](../superpowers/specs/2026-12-21-content-refactor-contract.md)。

## 做法

1. 选一簇共享同一批 DOM 所有权的代码（坐标轴、弹窗、系列开关、控件库、图表生命周期……）。
2. 新模块用 UMD + `globalThis.CF*`，构造器形如 `createX(ctx)`，`ctx` 显式传入它需要的全部外部能力（i18n、storage、getDashboardEl…），不依赖闭包。
3. 同步三处加载顺序：`manifest.json` 的 `content_scripts[].js`、`dev/widget-gallery.html` 的 `<script>`、以及 `tests/` 里断言顺序的用例（`chart-catalog`、`gallery` 会严格比对）。
4. content.js 里只留薄包装（同名函数委托一行），保证调用点不动。
5. 补 `tests/<module>.test.mjs`；改过的既有测试要跟着改断言路径。
6. 跑 `node --test` + `node scripts/e2e-gallery.mjs`，再用离线 gallery 亲眼看一遍。

## 踩过的坑

- 抽离时容易漏接外层自由变量：导出弹窗抽到 `src/data-export-modal.js` 后漏了 `i18n`，预览恒显示「生成报告失败」（e2e 立刻抓到）。所以 `ctx` 一定要穷举。
- `disposeCharts(scope)` 旧实现因 `getDashboardEl()` 在导出舞台激活时返回舞台内的子节点，`!scope.contains(dom)` 恒成立而被跳过 → 改用 `chartRegistry.disposeChartsInScope(stage.stage)`，并在清空 `renderStage` 之前显式清理。
- 改完 UI 一定要看：单测只验证代码路径，不验证观感。商店素材脚本正好是低成本的目视验证手段。

## 剩余（Phase 6 边界）

- 离屏 PNG 导出编排（`createExportStage` / `exportDashboardImage` / `renderStage` / `exportViewportWidth`）与图表注册表的耦合最高，先迁舞台构建 + 清理 + 动画等待，再迁 `renderStage` 覆盖。
- 同行等高（`equalizeWidgetRowHeights` / `getWidgetIntrinsicHeight`）与布局编辑控件（`appendCardEditBar` / `syncCardEditBars` / 拖拽排序）共享 DOM 所有权，要逐簇迁移并各配 e2e 断言。
