# 单页控件仪表盘与布局编辑实施计划（2026-12-18）

状态：已实施并验证（2026-12-18，未发布新 tag）。

## Task 1 目录重写

- 将 `src/chart-catalog.js` 从 16 个带 `tab`、`width`、`always` 的图表演进为 27 个视图级控件：`id`、`labelKey`、`kind`、`dataKey`、`defaultWidth`、可选 `view` / `viewLabelKey`。
- 导出 `byId`、`widthKeys`、`defaultWidgetLayout`、`widgetWidthStyle(widthKey, compact)`、`normalizeWidgetLayout(raw)`。
- 重写 `tests/chart-catalog.test.mjs` 并先观察红灯。

## Task 2 状态与旧设置迁移

- 移除 `TABS`、`currentTab`、`tagsView`、`weaknessView`、四个分类视图状态、`CHART_VIEW_DEFAULTS`、`VIEW_MODES` 与 `isChartEnabled`。
- 新增 `widgetLayout`、`layoutEditing`、`dragWidgetId`、`LEGACY_WIDGET_FLAGS`；实现 `persistWidgetLayout`、`getLayoutSpecs`、`getWidgetWidth`、`getSpecTitle`。
- 保证未知/重复 ID 被丢弃，非法宽度回退默认宽度。

## Task 3 单页仪表盘与设置简化

- 移除 Tab 栏与两个面板；`#cf-analytics-dashboard` 改为 flex wrap 网格。
- 页头加入 `Edit layout` 按钮；工具栏与编辑栏样式加入 `buildStyles`。
- 设置弹窗移除图表开关，只保留主题、语言与取消/保存；标题改为 Display Settings / 显示设置。
- 重写 `renderDashboard` 取代 `renderTab`，所有控件按布局顺序渲染。

## Task 4 视图拆分

- 每个 `spec.view` 对应独立控件；移除卡片内的饼图/横向/纵向切换按钮。
- 难度图拆为 `ratingChartBar` 与 `ratingChartPie`；标签/弱点拆为 bar/pie；判定/速度/尝试与参赛类型/错误诊断拆为 pie/hBar/vBar。
- `buildCategoricalEntries` 按 `spec.dataKey` 分发；`drawSpec` 根据 `spec.kind` 与 `spec.view` 渲染。
- 移除旧 `buildThreeModeControls`、`buildViewSwitchControls`、`buildTagsViewControls`、`buildWeaknessViewControls`。

## Task 5 编辑布局与控件库

- 实现 `setLayoutEditing`、`renderLayoutToolbar`、`openLibraryModal`、`addWidgetToLayout`、`removeWidget`、`setWidgetWidth`、`moveWidget`、`resetLayout`。
- 实现 `appendCardEditBar`、`syncCardEditBars` 与 `initDashboardDragAndDrop`；编辑模式持久化。
- 编辑栏插入后按 `data-cf-base-height + bar.offsetHeight + 8` 调整卡片高度；`initChartOn` 自动为直接初始化在卡片上的图表创建 `.cf-card-chart` 宿主。

## Task 6 图表修正

- 横向柱状图 grid 底部统一改为 `36`（含双分布子图）。
- 周期成长图提交数改为灰色折线。
- 复核标签/弱点 Show all/Collapse、展开高度、dataZoom 关闭与弱点加权 Other。
- 修复难度图读取 `analytics.rating`（原错误读取 `analytics.ratings`）。

## Task 7 响应式、导出与测试重写

- 重写 `tests/theme.test.mjs` 的旧双 Tab/旧视图断言为先红后绿。
- 保持有效视口、150ms 防抖断点重绘与导出 1200px 覆盖语义；导出期间不渲染编辑栏并恢复编辑模式。
- 导出只渲染一次当前布局，不再切换 Tab。

## Task 8 验证、文档与提交

- 重新运行完整 Node 测试、全量 `node --check`、`web-ext lint`、`git diff --check`。
- Chrome headless strict smoke 覆盖 7 默认控件、拆分视图、控件库、编辑模式、拖拽、宽度预设、隐藏/重载/重置、语言切换、窄视口、导出与控制台清洁。
- 更新 `README.md`、`TODO.md`、`docs/firefox-adaptation.md`，并写入本设计与计划文档。
- 提交中文 conventional commit；不修改版本号、不创建 tag、不发布商店。
