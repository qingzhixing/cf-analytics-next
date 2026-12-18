# 单页控件仪表盘与布局编辑设计（2026-12-18）

## 背景

- 仪表盘按 Period Data / Profile 两个标签页组织 16 张图表，设置弹窗用 16 个开关控制显示，常用项与非常用项混在一起。
- 多个视图（例如难度条形 / 饼图、标签条形 / 饼图、判定横向 / 饼图 / 纵向）被塞进同一张卡片，只能二选一，不能同时展示。
- 横向柱状图使用 `containLabel: false` 与 `bottom: '3%'`，底部 X 轴刻度被裁切。
- 周期成长图中的提交数使用独立柱状图，与堆叠柱视觉上拥挤。

## 目标

1. 默认只展示 7 个常用控件，其余控件进入控件库，按需添加。
2. 移除标签页，改为单一响应式仪表盘。
3. 提供轻量布局编辑：拖拽排序、上移/下移、宽度预设（1/3、1/2、2/3、整宽）、隐藏、从控件库添加、重置默认。
4. 把图表 + 视图拆分为独立控件，例如难度条形图和难度饼图可以同时存在。
5. 周期成长图中的提交数改为右轴折线。
6. 修复横向柱状图底部 X 轴刻度被裁切；确认标签/弱点条形图保留“全部展开/收起”。

## 非目标

- 不做 Android 启动器式的绝对坐标自由摆放、任意尺寸拖拽或空白占位；卡片按顺序自动流式排列。
- 不做卡片高度手动拖拽；高度仍由图表类型、展开状态和双分布卡片自动决定。
- 不迁移设置到 popup；本次仍使用页面内 `localStorage`。

## 数据模型

```js
widgetLayout = [
  { id: 'growthChart', width: 'full' },
  { id: 'ratingChartBar', width: 'half' },
  // ...
]
```

- 宽度键：`third | half | twoThirds | full`。
- 桌面宽度：`calc(33.333% - 8px)`、`calc(50% - 6px)`、`calc(66.666% - 4px)`、`100%`；容器 `gap: 12px`。
- 有效视口小于 800px 时统一 100%。
- 持久化到 `cf_analytics_settings.widgetLayout`；重置恢复默认 7 项。
- 无布局设置时按旧 7 项布尔开关 `growthChart / ratingChart / tagsChart / ratingChartBar / cumulativeChart / timeOfDayChart / performanceChart / memoryChart` 做一次性兼容迁移；不迁移已删除的旧视图选择。

## 控件目录（27 项）

| 图表 | 控件 ID |
| --- | --- |
| 周期成长趋势 | `growthChart` |
| 赛时能力 | `contestAbility` |
| 题目难度统计 | `ratingChartBar`、`ratingChartPie` |
| 题目标签 | `tagsChartBar`、`tagsChartPie` |
| 弱点分析 | `weaknessChartBar`、`weaknessChartPie` |
| 比赛轨迹 | `contestTrajectory` |
| 累计解题 | `cumulativeChart` |
| 编程语言 | `langChart` |
| 判定结果 | `verdictChartPie`、`verdictChartHBar`、`verdictChartVBar` |
| 解题速度 | `speedChartPie`、`speedChartHBar`、`speedChartVBar` |
| 尝试次数与参赛类型 | `attemptsParticipantChartPie`、`attemptsParticipantChartHBar`、`attemptsParticipantChartVBar` |
| 错误诊断 | `errorDiagChartPie`、`errorDiagChartHBar`、`errorDiagChartVBar` |
| 解题用时与难度 | `performanceChart` |
| 内存消耗与难度 | `memoryChart` |
| 提交时段分布 | `timeOfDayChart` |
| 未解决题目 | `unsolvedChart` |

默认 7 项：`growthChart`、`ratingChartBar`、`tagsChartBar`、`cumulativeChart`、`timeOfDayChart`、`performanceChart`、`memoryChart`。

## 编辑模式

- 页头按钮 `Edit layout` / `Done editing`，切换卡片编辑栏与工具栏，不改动数据。
- 工具栏：说明文字、`Widget library`、`Reset layout`。
- 卡片编辑栏：拖拽把手、上移、下移、宽度胶囊、`Hide`。
- 拖拽使用原生 HTML5 DnD，按目标卡片中线决定前后；隐藏后立即从仪表盘移除并持久化。
- 控件库弹窗仅列出未加入仪表盘的控件，点击添加即追加到末尾并持久化。
- 布局变化后若已有数据则重绘当前仪表盘；编辑栏插入后卡片高度增加 `编辑栏高度 + 8px`，图表宿主使用独立 `.cf-card-chart` flex 容器并通过 `initChartOn` 自动创建，保证图表不可见缩小。
- 设置弹窗只保留主题、语言、保存/取消；不再包含图表开关。

## 图表与响应式

- 所有控件使用同一份全局时间筛选后的分析数据；KPI 与周期成长走势仍为全局。
- 横向柱状图（标签、弱点、分类、双分布子图）统一 `grid.bottom = 36`，保证 X 轴刻度可见。
- 标签/弱点条形图在行数超过可视窗口时显示 Show all/Collapse，展开高度 `Math.max(480, 96 + rows * 26)`，并关闭 dataZoom；饼图不显示展开按钮。
- 周期成长图的提交数系列改为右轴折线（`yAxisIndex: 1`、`#90a4ae`、宽 1.5、symbol none），不堆叠；提示与抽屉保留提交数、参赛数、VP 数变化。
- 有效视口宽度由 `getEffectiveViewportWidth()` 提供；跨 800px 时 150ms 防抖重绘。导出把有效视口覆盖为 1200px、按桌面宽度重绘当前可见控件，截图完成后恢复布局、编辑模式与滚动位置。

## 验证

- `tests/chart-catalog.test.mjs` 覆盖 27 项目录、默认布局、宽度帮助函数与归一化。
- `tests/theme.test.mjs` 覆盖单页挂载、无 Tab、编辑布局、拖拽、宽度持久化、视图拆分、提交数折线、横向 36px 边距、弱点 Show all、编辑栏高度补偿、独立图表宿主与导出恢复。
- Chrome headless strict smoke：50/50 覆盖 7 默认控件、控件库与拆分视图、编辑模式、拖拽排序、宽度预设、隐藏/重载/重置、中文切换、600px 窄视口、1200px/2400px 导出与控制台干净。
