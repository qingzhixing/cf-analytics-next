# content.js 渐进拆分：ctx 契约（Phase 1）

> 日期：2026-12-21。状态：Phase 1–5 已落地（1 基础设施、2 坐标轴助手、3 设置/导出弹窗、4 难度系列开关与控件库、5 图表生命周期），Phase 6 为现状盘点与后续边界，尚未开始。content.js 3845 行（重构前 4506 行）。

## 目标与边界

- content.js 最终只保留仪表盘编排、唯一状态源、数据抓取/缓存编排与离线 gallery 钩子。
- 继续使用现有 UMD 全局模块和 manifest.json 的经典脚本加载顺序，不引入构建工具、框架或新的存储格式。
- 本阶段只串行化 src/settings.js 的 update(patch)，并约定后续抽取边界；不改变控件行为、存储键、CFWidgetGallery 或发布流程。

## 状态所有权

- content.js 是唯一状态所有者。后续建立的 ctx 聚合现有状态及访问器，例如 userSettings、widgetLayout、currentAnalytics、chartInstances、t、getTheme、saveUserSettings、redrawCurrent 和 setControlsDisabled。
- 抽出的模块不得另建这些状态的副本，也不得直接读写 content.js 的闭包变量；所有读写都经 ctx 方法或明确的 ctx 状态字段完成。
- 模块返回的 dispose/cleanup 必须释放 DOM 监听器、ECharts 监听器和订阅，防止单卡重绘后残留。

## 两类模块契约

1. 纯助手模块：使用 UMD 导出纯函数，不接收 ctx，不访问 DOM、存储或全局可变状态；格式化器等依赖作为参数注入。优先用于坐标轴、散点刻度和格式化逻辑。
2. DOM/交互模块：使用 createX(ctx) 工厂，由 content.js 创建并接线。返回值只暴露必要的 mount/update/dispose 方法，不泄漏内部 DOM 状态。

新模块必须在 manifest.json 中排在 content.js 之前，并沿用“CommonJS module.exports / 浏览器 globalThis.CFX”的现有 UMD 形态。

## 测试与兼容约束

- 新纯函数优先用 require 后的行为断言，不再对 content.js 源码字面量做断言；必须保留的结构性断言改为读取实际所属模块。
- 每个抽取簇独立提交并保持全量测试通过；任何阶段可用 git revert 单独回退。
- 暂不强行迁移 ECharts 生命周期、离屏 PNG 导出、同行等高等最敏感逻辑，待模式经过小簇验证后另行评估。
- CFWidgetGallery 的 mount/showAll/resetLayout 钩子保留在 content.js。

## Phase 1 验证基线

- settings.update 通过模块级 Promise 队列串行执行读-合并-写；legacy localStorage 分支与返回值语义不变。
- 单次更新失败仍拒绝该调用方 Promise，但不会阻塞队列后续更新。
- tests/settings.test.mjs 使用延迟存储并发提交三个 patch，断言最终状态包含全部 patch。

## Phase 2 试点：src/chart-axis.js

- 已从 content.js 抽出纯助手：`getTooltipStyle`、`getTitleStyle`、`categoryAxis`、`valueAxis`、`buildScatterTicks`、`xTicksAxisFormatter`；UMD 导出 `globalThis.CFChartAxis`，在 manifest.json 与 dev/widget-gallery.html 中排在 content.js 之前。
- content.js 保留同名薄包装（委托 `chartAxis.*`），`xTicksAxisFormatter` 通过注入的格式化器对象选择单位（seconds/mib/kib/bytes/millis），不再闭包依赖 content.js 的 `formatAxis*` 包装。
- 新测试 `tests/chart-axis.test.mjs` 以行为断言覆盖样式、轴合并、刻度数学（等距、单位锁定、宽度自适应、空数据）与格式化器映射；`tests/theme.test.mjs` 的散点断言改为验证 content.js 委托与包装存在。
- 全量测试 164/164；Chrome 158 headless 离线 gallery 冒烟：33 控件渲染、两张散点图刻度/竖线/tooltip 与抽取前一致、无 console error。


- 新增 `src/settings-modal.js`（UMD `globalThis.CFSettingsModal`，`createSettingsModal(ctx)` → `{ open, close }`）与 `src/data-export-modal.js`（UMD `globalThis.CFDataExportModal`，`createDataExportModal(ctx)` → `{ open, close }`），在 manifest.json 与 dev/widget-gallery.html 中排在 content.js 之前。
- 状态仍由 content.js 单一持有：模块只拿到读取器（`getTheme`、`getCurrentLang`、`getCurrentSubmissions` 等）与写入钩子（`setCurrentLang`、`saveUserSettings`、`applySettings`、`downloadBlob`、`dataExport.*`）；content.js 保留 `openSettingsModal`/`closeSettingsModal`/`openDataExportModal`/`closeDataExportModal` 四个薄委托。
- 抽取缺陷教训：DOM 构建代码迁移后仍有三处引用 content.js 作用域名字（`cancelBtn` 的 `closeSettingsModal`、`closeBtn` 的 `closeDataExportModal`、订阅回调里的 `settingsModalCleanup` 判断），以及一处把 ctx 读取器当变量赋值（`currentLang = nextLanguage` → `Assignment to constant variable`）。因此约定：**模块内事件处理必须绑定模块自己的 `open`/`close`；对共享状态的写入一律走 ctx 写入钩子，模块内不得给 ctx 读取器赋值。**
- 测试：新增 `tests/modals.test.mjs`（工厂导出、DOM id 保留、不提前触达 DOM、ctx 读取状态、manifest/gallery 顺序）；`tests/data-export.test.mjs`、`tests/theme.test.mjs`、`tests/gallery.test.mjs`、`tests/release.test.mjs` 的源码断言改读新模块。
- 验证：`node --test` 169/169；`node --check` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158 headless 离线 gallery 冒烟 16/16（设置弹窗打开/保存/主题与语言写入本地存储/`widgetLayout` 保留、导出弹窗 role+aria、Escape 关闭、无 console error）。

## Phase 4：难度趋势系列开关与控件库弹窗

- 新增纯逻辑模块 `src/growth-rating-series.js`（UMD `globalThis.CFGrowthRatingSeries`）：`normalize`、`isChart`、`isVisible`、`legendSelected`、`withKey`、`fromLegend`、`chipActive`、`chipKeyForDataKey`，不访问 DOM、存储或 echarts；content.js 的 `normalizeGrowthRatingSeries`、`growthRatingMetricVisible`、`growthLegendSelected`、`toggleGrowthRatingSeries` 等改为薄委托，图例标签仍由 content.js 注入。
- 新增 DOM 模块 `src/library-modal.js`（UMD `globalThis.CFLibraryModal`，`createLibraryModal(ctx)` → `{ open, close }`）：控件库弹窗的 DOM 构建、每个控件的预览图与 ECharts 实例都留在模块内，`close()` 先 dispose 预览再移除遮罩。ctx 只暴露 `translate`、`getTheme`、`getChartCatalog`、`isOnDashboard`、`getSpecTitle`、`addWidget`、`createPreviewOptions`。
- content.js 保留 `openLibraryModal`/`closeLibraryModal` 薄委托与 `previewOptions` 构建（沿用 `CFWidgetPreviews.createPreviewOptions` 的注入依赖），并删除已迁走的 `libraryPreviewCharts` 闭包变量。
- 新增测试 `tests/growth-rating-series.test.mjs`（纯逻辑 6 项）与 `tests/modals.test.mjs` 中三个控件库测试（工厂导出与 `ctx.*` 访问、模块自有 `open`/`close` 处理、无 DOM 环境下不崩）；`tests/theme.test.mjs` 的控件库断言改读新模块。
- 验证：`node --test` 178/178；`node --check` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158 headless 离线 gallery 控件库冒烟 14/14（33 张控件卡、32 个预览画布、隐藏控件后出现“添加”、添加后仪表盘 32→33、重建后该控件显示“已在仪表盘”、关闭按钮与遮罩关闭、无 console error）与系列开关冒烟 9/9。
- 教训：`const xxxApi = globalThis.CFXxx` 之类的模块引用必须写在文件顶部、首次使用之前，否则会触发 TDZ `Cannot access 'xxxApi' before initialization`，而且整页脚本静默失效（gallery 不加载、无界面报错）。

## 浏览器回归：scripts/e2e-gallery.mjs

- 拆分之后，单测只能看源码文本，而抽取期的真实故障（`closeSettingsModal is not defined`、`formatAxisSeconds is not defined`、`Assignment to constant variable`）全部只在浏览器里炸开。因此新增 `scripts/e2e-gallery.mjs`：零依赖，spawn headless Chrome/Edge（`CHROME_PATH` 覆盖路径，`E2E_CHROME_ARGS` 传容器参数），通过 CDP 打开 `dev/widget-gallery.html` 并真实驱动 DOM。
- 9 项检查：gallery 启动与 33 个控件、每个图表控件都有 canvas、设置弹窗外观（零圆角 / 无阴影 / 3px 顶边）与取消关闭、保存后主题与语言写入存储且面板背景随之重绘、控件库 33 卡 + 预览画布 + 内置关闭按钮、难度趋势系列 chips 切换并落盘、数据导出预览 + Escape 关闭、真实 `.md` 下载完成、全程无 console/运行时错误。
- 该脚本抓到了 Phase 3 遗留缺陷：`src/data-export-modal.js` 的 `reportTranslate` 用了未定义的 `i18n`，导出预览恒显示失败文案且下载/复制按钮被禁用。修法是遵守契约「模块不碰全局」——从 `ctx.i18n` 取翻译，content.js 注入 `i18n: { translate: (lang, key, params) => globalThis.CFI18n.translate(lang, key, params) }`，并在 `tests/modals.test.mjs` 加回归断言。
- 环境事实（写死在脚本里，改动时注意）：`applyWrapperTheme` 只写内联样式与 CSS 变量、不写 `data-*` 属性，主题只能比对面板 computed 背景色；离线 gallery 没有 `chrome.storage`，设置落在 `localStorage` 的 `cf_analytics_settings`；`Page.setDownloadBehavior` 在无头模式不派发下载事件，必须用 `Browser.setDownloadBehavior` 且 `eventsEnabled: true`。
- CI：`.github/workflows/tests.yml` 在 push main / PR 上跑单元测试与浏览器 e2e 两个 job；`release.yml` 的 build 在打包前也跑一遍 e2e。无浏览器时脚本以退出码 2 结束并打印 skip。

## Phase 5：图表生命周期（src/chart-lifecycle.js）

- 新增 UMD 模块 `src/chart-lifecycle.js`（`globalThis.CFChartLifecycle`），导出 `createChartRegistry(options)` 与 `createChartHost(card, className)`。它只是 content.js 内同一份 ECharts 实例登记表的**操作外壳**，不持有第二份状态：实例数组仍由 content.js 创建的那一个 registry 独占。
- registry API：`add`、`count`、`all`、`disposeOne`、`initChart(echarts, dom, createHost)`、`resizeAll()`、`dispose(scope)`、`disposeChartsInScope(scope)`、`waitForAnimations(scope, timeoutMs)`、`currentScope()`。`scopeOf` 由 content.js 注入为「当前 renderStage」，为后续离屏导出阶段的迁出预留接口，Phase 5 未使用。
- content.js 保留的薄面：`disposeCharts(scope)`、`waitForChartAnimations(scope)`、`initChartOn(dom)`、`createCardChartHost(card)`，全部一行委托；`chartRegistry.resizeAll()` 替换了等高布局与 `resize` 事件里的两处 `chartInstances.forEach(function (chart) { chart.resize(); })`。
- 一处**行为修正**：离屏导出 `finally` 里原本按 `stage.stage` 作用域调 `disposeCharts(stage.stage)`，但 `getDashboardEl()` 在 `renderStage` 生效时优先返回导出仪表盘，而导出仪表盘是 `stage.stage` 的子节点，于是该次清理实际被跳过，导出舞台的图表实例会滞留到下一次离开导出时才收。现在改为在清空 `renderStage` 之前显式调用 `chartRegistry.disposeChartsInScope(stage.stage)`。
- 生命周期顺序保持：`dispose(scope)` 用 `scope.contains(dom)` 判断所有权；`initChart` 先清同名 dom 上的旧实例、再 `echarts.init`、再入册；任何单个实例抛错都不打断循环（与迁移前一致，纯防御）。
- 测试：新增 `tests/chart-lifecycle.test.mjs`（6 项——作用域内清理、单实例 resize 抛错不中断、卡片宿主复用与旧实例替换、无动画/空作用域/超时三条等待路径、宿主节点创建、content.js 委托与 manifest 顺序）；`tests/theme.test.mjs`、`tests/gallery.test.mjs`、`tests/data-export.test.mjs`、`tests/api-retry.test.mjs`、`tests/chart-catalog.test.mjs` 的顺序断言与源码断言改读新模块/list 项。
- 验证：`node --test` 197/197；`node scripts/e2e-gallery.mjs` 9/9；`web-ext lint` 0 errors / 0 notices / 19 warnings。

## Phase 6：现状盘点与后续边界（未开始）

- 截至 Phase 5，`src/` 共 21 个脚本模块（不含 `lib/` 的两个第三方库），content.js 3845 行（重构前 4506 行，Phase 4 结束时 3884 行）；manifest.json 与 dev/widget-gallery.html 顺序一致：analytics → chart-catalog → theme → download → cache → settings → periods → mle → contest → pie-merge → i18n → format → chart-axis → growth-rating-series → chart-entries → widget-previews → data-export → settings-modal → data-export-modal → library-modal → chart-lifecycle → content.js。
- 仍留在 content.js、按契约「最敏感、需另行评估」的簇：离屏 PNG 导出编排（`createExportStage` / `exportDashboardImage` 与 `renderStage`、`exportViewportWidth` 两个视图覆盖变量）、同行等高布局（`equalizeWidgetRowHeights` / `getWidgetIntrinsicHeight`）、布局编辑控件与停靠点（`appendCardEditBar` / `syncCardEditBars` / 拖拽排序）。这三簇共享同一批 DOM 所有权，建议一次只迁一簇，各自配 e2e 断言。
- 迁出前置条件已就位：registry 的 `scopeOf` 已能返回当前 renderStage，导出簇可先迁「舞台构建 + 清理 + 动画等待」，再迁「renderStage 覆盖」。
- 不做的事：不引入构建工具、不迁移到 ES module、不改变存储键与 `CFWidgetGallery` 钩子位置。
