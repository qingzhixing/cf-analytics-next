# 周成长控件拆分设计

日期：2026-12-18
状态：已实施（未发布）

## 背景

用户反馈单张“周成长趋势”图同时承载解题数、提交数、平均/最大难度、AC 率与参赛数，内容过多。将不同指标族拆为独立控件，继续沿用单页控件仪表盘、控件库与布局编辑体系。

## 拆分方案

| 控件 id | 标题 | 指标 | 图形 |
| --- | --- | --- | --- |
| `growthVolumeChart` | 解题与提交趋势 | `solved`, `submissions` | 解题柱 + 提交数折线（同一计数轴） |
| `growthRatingChart` | 难度趋势 | `avg`, `max` | 平均难度 / 最大难度折线（同一难度轴） |
| `growthAcRateChart` | AC 率趋势 | `acRate` | 折线（右侧 0–100% 轴） |
| `growthContestsChart` | 参赛趋势 | `contests` | 竞赛/VP 数量柱 |

- 拆分后控件目录共 30 项，默认布局仍为 7 项，首项为 `growthVolumeChart`；其余三个成长控件默认隐藏，可从控件库添加。
- 每个控件声明 `metrics` 数组；Y 轴、系列、tooltip 均按该数组动态构建，只显示自身指标。
- 周期粒度（14 天/月/季度）仍为全局设置，卡片内只保留粒度胶囊；切换后重绘全部 growth 与 cumulative 控件。
- 移除原卡片内的指标开关与 `userSettings.growthMetrics` 持久化；旧 `growthChart` 布局条目通过 `normalizeWidgetLayout` 迁移为 `growthVolumeChart`。
- 提交数仍使用 `#90a4ae` 折线、线宽 1.5、`symbol: none`。

## 验证

- `tests/chart-catalog.test.mjs`：30 项目录、成长控件 `metrics`、默认布局与旧 id 迁移。
- `tests/theme.test.mjs`：动态轴、系列、tooltip、粒度重绘、提交数折线、旧布局迁移。
- `node --test tests/*.test.mjs` 74/74；`node --check` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings。
- Chrome 158 strict smoke 54/54：默认 7 项、四个成长控件独立渲染、控件库、编辑模式、旧布局迁移、导出与恢复。

## 非目标

- 不改动版本号、不创建 tag、不发布商店或更新远程。
