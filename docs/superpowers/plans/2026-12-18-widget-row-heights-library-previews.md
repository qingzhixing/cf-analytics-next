# 同行控件等高与控件库例图预览实施计划

> 用户需求（2026-12-18）：“控件同一行应该等高，控件库大概要让我知道有哪些控件,就是要有例图，可以把那个窗口做大一点，控件要预览”。

## 步骤

1. 在 `tests/theme.test.mjs` 先写失败测试，约束行等高 API/属性/调用点与控件库大弹窗、30 项预览、未解决题 DOM 预览、双图预览、活动状态和释放逻辑；运行聚焦测试确认 RED。
2. 扩展 `content.js`：i18n、`libraryPreviewCharts`、`buildWidgetPreviewOption`、`createLibraryPreview`、`openLibraryModal` 网格与活动徽标、`closeLibraryModal`/`disposeLibraryPreviews`。
3. 扩展 `content.js`：`getWidgetIntrinsicHeight`、`equalizeWidgetRowHeights`，写入 `data-cf-intrinsic-height`，并接入占位/渲染/单卡重绘/启动/视口重绘；编辑栏高度补偿与 `chart.resize`。
4. 运行 `node --check`、聚焦测试、全量测试，确认 GREEN。
5. 适配严格 Chrome smoke：新增初始/编辑态/添加后同行等高、弹窗尺寸、30 卡片、32 画布、未解决题预览及活动状态检查，并人工截图检查弹窗视觉。
6. 运行全量 `node --test`、`node --check`、`web-ext lint`、`git diff --check`；更新 README、TODO、`docs/firefox-adaptation.md` 并提交（不发布、不推送）。

## 验收

- 同一行控件实际高度一致，编辑栏出现后图表宿主高度不变。
- 控件库 1120×840 多列网格，所有控件有可见例图、名称、添加/已在仪表盘状态。
- 默认 7 项布局、已存布局、宽度预设与导出一致性不回归。
