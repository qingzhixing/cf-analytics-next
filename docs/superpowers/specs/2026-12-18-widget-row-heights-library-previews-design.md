# 同行控件等高与控件库例图预览设计

## 背景

用户反馈（2026-12-18）：“控件同一行应该等高，控件库大概要让我知道有哪些控件,就是要有例图，可以把那个窗口做大一点，控件要预览”。

宽度预设（1/3、1/2、2/3、整宽）下不同控件固有高度不同（标签/弱点折叠 480px、分类图 400px 等），同一行会出现高低不齐；原控件库只是小弹窗，仅列出隐藏控件的名称与“添加”按钮，无法辨认控件内容。

## 目标

- 同一行（卡片顶部距离 ≤2px）控件按本行最高固有高度等高显示；折行、宽度变更、编辑模式、Show all 展开、重载与导出后都保持。
- 控件库扩大为多列网格，为全部 30 个控件展示实时例图、名称和状态（添加 / 已在仪表盘），关闭时释放预览 ECharts 实例。
- 不改变默认 7 项布局、持久化结构和宽度预设含义；导出仍使用 1200px 有效视口。

## 设计

### 固有高度与等高

- 占位卡片和成品卡片分别写入 `data-cf-intrinsic-height`（由 `getPlaceholderHeight` / 实际创建高度计算）；`data-cf-base-height` 是可被行等高覆盖的基准高度。
- `getWidgetIntrinsicHeight(card)` 优先读取 `data-cf-intrinsic-height`；缺失（如未解决题自动高度）时临时设 `height:auto` 测量，并扣减编辑栏 `offsetHeight + 8`。
- `equalizeWidgetRowHeights()` 先把所有卡片重置到固有高度，按 `getBoundingClientRect().top` 以 2px 容差分行，取本行最大值写回 `data-cf-base-height` 和行内高度；若处于编辑模式，再叠加编辑栏高度并调用各 `chart.resize()`。
- 调用点：占位渲染、`renderDashboard` 完成、`redrawChartCard` 替换后、视口/宽度变化防抖后。编辑栏增高始终叠加在等高后的基准上，不压缩图表宿主。

### 控件库预览

- 弹窗宽度 `min(1120px, 100%)`、高度 `min(840px, calc(100vh - 40px))`，内容为 `repeat(auto-fill, minmax(240px, 1fr))` 网格，列表区域独立滚动。
- 所有 30 个控件都渲染：普通控件用 `buildWidgetPreviewOption` 生成静态小图；未解决题用 DOM 题号标签；尝试/参赛类型双分布用两个并排 ECharts 实例。预览高度 140px，`animation:false`。
- 卡片显示 `data-cf-library-card`、预览 `data-cf-library-preview`；已在仪表盘的控件显示 `data-cf-library-active` 徽标，其余显示 `data-cf-library-add` 添加按钮。添加后保持弹窗打开并重建，以更新状态。
- `libraryPreviewCharts` 收集实例，`disposeLibraryPreviews` 在关闭/重开/添加重建前释放；预览使用当前主题 tokens。
- 视觉遵循平面主题与零圆角新弹窗，不引入构建步骤。

## 兼容与验证

- 旧 `growthChart` 迁移、布局持久化与导出逻辑不变。
- 自动化：新增测试覆盖行等高函数/属性与预览弹窗/预览构建；`node --test tests/*.test.mjs` 76/76。
- Chrome strict smoke 59/59：默认 7 控件两行等高、编辑态等高且图表宿主高度不变、库内 30 卡片/30 预览/32 画布、未解决题预览、添加后状态刷新、Show all 后等高、宽度/拖拽/隐藏/重载/导出恢复、旧布局迁移。
