# 仪表盘可视化与交互完善设计

- 日期：2026-12-18
- 状态：设计稿，待用户确认后实施
- 前置决定：用户选择方案 A（m00098），标签图和弱点图保持为两张相邻卡片，不做合并视图
- 涉及文件：`content.js`、`src/chart-catalog.js`、`src/analytics.js`、`src/periods.js`、`tests/*.test.mjs`、`README.md`、`TODO.md`

## 1. 背景与目标

当前双标签仪表盘已具备周期数据与全局画像，但在图表密度、标签可读性、交互状态持久化和数据口径上仍有 12 项体验问题。本设计在不改变现有视觉主题、数据获取方式和缓存结构的前提下，完成以下目标：

1. 饼图过密时合并尾部条目。
2. 饼图图例与切片边界在浅色、深色主题下保持一致、不刺眼。
3. 横向柱状图翻页或滚动时，左侧标签列宽度固定，不再抖动。
4. 标签、弱点横向柱状图支持全部展开与收起。
5. 语言和所有新增交互状态随设置持久化。
6. 周期数据增加提交数展示。
7. 全局画像按 rating、tags、weakness 的顺序开头排列。
8. 语言统计图收窄为半宽。
9. verdict、speed、attempts/participant、errorDiag 支持横向柱、饼图、纵向柱三种视图。
10. 弱点统计排除首次通过（one-shot）题目。
11. 周期数据的每个指标都展示相对上一活跃周期的变化。
12. 保持现有标签/弱点卡片分离（方案 A）。

## 2. 非目标

- 不重新设计项目整体视觉规范，不把现有卡片、按钮、输入框改成零圆角风格；继续使用 `CFTheme` 的 token 和现有圆角卡片/胶囊按钮体系。
- 不修改数据抓取流程、IndexedDB 缓存结构、`CACHE_SCHEMA_VERSION`（保持 2），不修改扩展版本号，不执行发布、打 tag 或上传商店。
- 不合并 tagsChart 与 weaknessChart，不新增第四种 `segmentedPair` 视图。
- 不改变除本设计列出的 i18n 文案外的现有标签语义。
- 不把饼图/柱图改成新的图表库，继续使用 ECharts 和现有 DOM 卡片结构。

## 3. 共享可视化规则

### 3.1 饼图：Top 8 + Other

所有饼图（标签、弱点、verdict、speed、attempts、participant、errorDiag）统一经过一个合并函数，规则如下：

- 输入条目统一为带标签和数值的对象；先过滤数值 `> 0` 的条目。
- 按数值降序取前 8 个；不足或等于 8 个时不合并、不生成 Other。
- 超过 8 个时，尾部条目合并为最后一个切片，标签使用 i18n key `otherSlices`（en: `Other`，zh: `其他`），并设置 `isOther: true` 和 `mergedCount`。
- 计数型饼图：Other 的值是尾部计数之和。
- 弱点饼图：每个切片的值是平均尝试次数；Other 的值按尾部聚合计算 `sum(tries) / sum(solved)`，同时保留 `solved = sum(solved)`、`tries = sum(tries)`、`mergedCount = 尾部标签数`。若 `sum(solved) <= 0`，Other 值取 0，不得除零。
- 排好序的条目中，Other 始终排在最后，即使其数值大于某个前 8 项。
- 所有饼图共享同一个 ECharts body 渲染器，保证半径、中心、图例布局和 tooltip 行为一致。

样式规则：

- 切片使用 `itemStyle.borderColor = tokens.card`、`borderWidth = 2`。切片之间的间隔表现为卡片背景色，不使用 `tokens.axis` 的亮色描边，从而在浅色和深色模式下都自然融入卡片。
- 图例色块不使用边框（删除现有 `border: 2px solid tokens.axis`），保留 12px 尺寸、2px 圆角和 `pieColors` 背景色。
- 图例仍位于饼图右侧，宽度占比约 32%，超出时纵向滚动。
- 计数型饼图 tooltip 沿用 `{b} : {c} ({d}%)`；弱点饼图 tooltip 保留平均次数、solved、tries，Other 额外显示合并的标签数量。

### 3.2 横向柱状图：固定标签列

标签、弱点以及新增分类视图的横向柱状图共用固定标签列规则：

- 不使用 `grid.containLabel = true` 来撑开标签区；显式设置 `grid.left = labelWidth + margin`。
- y 轴标签设置 `width: labelWidth` 与 `overflow: 'truncate'`；标签内容过长时截断，hover 由现有 tooltip 显示完整标签。
- 固定标签宽度（compact 指视口宽度 `< 800`）：
  - tagsBar：compact 110，desktop 180。
  - weakness：compact 96，desktop 200。
  - 分类图：compact 96，desktop 140（participant 等长标签按此宽度截断）。
- `grid.right` 根据数值轴标签和 dataZoom 控件保留固定空间，左右布局不随滚动窗口变化。
- 只滚动/翻页类别窗口时，y 轴标签列宽度不变，柱形区域起点不变。

### 3.3 展开/收起与卡片高度

仅标签和弱点的横向柱图模式提供“全部展开/收起”：

- 收起时：沿用现有 dataZoom 滑块与内部缩放，窗口显示数量为 tagsBar compact 8、desktop 15；weakness compact 10、desktop 15。
- 展开时：关闭 dataZoom，一次显示全部有数据的条目；卡片高度随行数增长，公式为 `max(480, 96 + rows * 26)` 像素，其中 96 为标题、控制行和坐标轴留白，26 为每行高度。
- 展开/收起按钮为控制行中的一个胶囊按钮，仅在横向柱模式且条目数大于收起窗口数量时显示；饼图模式下隐藏。
- 按钮文案使用 i18n key `showAll`（en: `Show all`，zh: `全部展开`）和 `collapse`（en: `Collapse`，zh: `收起`），状态同时反映在 `aria-pressed`。
- 状态持久化为 `userSettings.tagsChartShowAll`、`userSettings.weaknessChartShowAll`，默认 false；切换后只调用 `redrawChartCard(id)`，不重绘整个页面。
- 收起/展开不改变左侧标签列宽度常量，也不改变同一卡片内其他控件的尺寸。

### 3.4 三模式切换控件

- verdict、speed、attemptsParticipant、errorDiag 四张卡片使用统一的三模式控件。
- 模式值固定为 `hBar`、`pie`、`vBar`，按钮文案使用 i18n key：
  - `chartHBar`：en `Horizontal`，zh `横向`
  - `chartVBar`：en `Vertical`，zh `纵向`
  - `chartPie`：现有 `Pie` / `饼图`
- 每个图表持久化自己的模式 key：`verdictChartView`、`speedChartView`、`attemptsParticipantChartView`、`errorDiagChartView`。
- 默认值：`verdictChartView = 'pie'`、`speedChartView = 'vBar'`、`attemptsParticipantChartView = 'hBar'`、`errorDiagChartView = 'pie'`，尽量保持与旧行为最接近。
- 读取到未知值时回退到各自默认值。
- 点击模式按钮后保存设置并只重绘当前卡片，保持滚动位置。

### 3.5 响应式断点与导出宽度

- compact 由“有效视口宽度”决定：正常页面使用 `window.innerWidth`，导出图片时临时固定为 1200px；所有现有 `window.innerWidth < 800` 判断统一改为读取该有效值。
- 正常窗口 resize 保留现有 `chart.resize()`；另外以约 150ms debounce 检测有效断点是否在 compact/桌面之间变化。只有跨越断点时才调用 `redrawCurrent()` 重绘当前标签页，避免每像素 resize 都重建图表。
- 跨越断点重绘时允许重置标签/弱点横向柱的 dataZoom 窗口和卡片内部滚动位置，不为此单独保存复杂缩放状态；页面滚动行为沿用 `redrawCurrent()` 现有逻辑。
- 若当前正在加载且没有可重绘数据，断点监听跳过重绘，后续渲染自然读取新的有效宽度。
- 导出图片仍设置 wrapper 宽度 1200px，并临时把有效视口宽度覆盖为 1200px，使导出按桌面布局绘制；导出镜像当前持久化状态（语言、三模式、展开/收起），不强制切回默认配置。有效视口宽度覆盖在 finally 中恢复。
- 展开状态下导出会因卡片高度按行数增长而得到较高图片，这是预期行为；用户可在导出前先收起。导出文件名、2x 缩放和 html2canvas 捕获流程不变。

## 4. 图表顺序与宽度

### 4.1 全局画像顺序

保持两张卡片分离并按以下顺序排列；即 rating 在第一位，随后 tags、weakness，其余图表保持原有相对顺序：

| 顺序 | 图表 id | 宽度 | kind | 说明 |
| --- | --- | --- | --- | --- |
| 1 | ratingChart | 100% | bar | 按难度分布 |
| 2 | tagsChart | 100% | tagsBar | 使用全部已解决题目标签 |
| 3 | weaknessChart | 100% | weakness | 排除首次通过后的弱点 |
| 4 | contestTrajectory | 100% | contestTrajectory | 原有顺序保留 |
| 5 | cumulativeChart | 100% | cumulative | 原有顺序保留 |
| 6 | langChart | 49% | langStats | 语言统计图收窄 |
| 7 | verdictChart | 49% | categorical | 新增三模式 |
| 8 | speedChart | 100% | categorical | 由 49% 调整为 100%，避免半宽图表落单 |
| 9 | attemptsParticipantChart | 100% | categoricalPair | 一张卡片内两个分布 |
| 10 | errorDiagChart | 100% | categorical | 新增三模式，保留 localizeKeys |
| 11 | performanceChart | 49% | scatter | 原有顺序保留 |
| 12 | memoryChart | 49% | scatter | 原有顺序保留 |
| 13 | timeOfDayChart | 100% | timeOfDay | 原有顺序保留 |
| 14 | unsolvedChart | 100% | unsolved | 原有顺序保留 |

半宽卡片必须成对连续出现。上述顺序中半宽连续段为 `langChart + verdictChart` 和 `performanceChart + memoryChart`，均为偶数长度。选择把 speedChart 改为 100% 而不是改动其他 49% 卡片，是为了保留各图表相对顺序并使配对最自然；`errorDiagChart` 保持 100%，`attemptsParticipantChart` 保持 100%。

配对的另一层规则：占用半宽的判定以“当前启用图表”为准，而不是完整 catalog。按 catalog 顺序扫描当前标签页启用的图表，对每一段连续的 49% 宽度卡片从左到右两两配对；若该连续段长度为奇数，把该段最后一张提升为 100%。占位卡片、`drawSpec` 和导出都使用解析后的有效宽度；catalog 里的 `spec.width` 保持原值，完整 catalog 仍满足偶数量配对。例如仅启用 `langChart` 时它为 100%，仅启用 `verdictChart` 时它为 100%，两者都启用时各 49%；`performanceChart`/`memoryChart` 同理。

growth 标签页的 `growthChart`、`contestAbility` 顺序和宽度不变。

### 4.2 语言统计图

- `langChart` 宽度由 100% 改为 49%，与 `verdictChart` 成对。
- 保持现有双 y 轴布局、legend、旋转 x 轴标签和 drawLangStatsChart 逻辑；在窄宽度下由现有 compact 规则处理，必要时压缩 legend 间距/字号，不得因窄宽度自动退回 100%。
- 默认完整 catalog 启用时保持 49%；仅当 `verdictChart` 被禁用、`langChart` 单独成行时，按 §4.1 的有效宽度解析提升为 100%。这是禁用配对后的例外，不是默认回退。

### 4.3 图表 catalog 的 kind 调整

- `verdictChart`：kind 由 `pie` 改为 `categorical`。
- `speedChart`：kind 由 `speed` 改为 `categorical`。
- `errorDiagChart`：kind 由 `pie` 改为 `categorical`，继续 `localizeKeys: true`。
- `attemptsParticipantChart`：kind 由 `segmentedPair` 改为 `categoricalPair`。
- 删除不再被 catalog 使用的 `drawPieChart`、`drawSpeedChart`、`drawSegmentedPairChart`、`appendSegmentedColumn` 以及无用的 `.cf-seg-*` 样式；`drawPieCard` / 饼图 body 渲染器仍作为共享内部实现保留。
- `drawSpec` 删除旧的 `pie`、`speed`、`segmentedPair` 分支，新增 `categorical` 和 `categoricalPair` 分支；其他 kind 保持不变。
- 更新所有依赖 `spec.kind` 的代码与测试断言。

## 5. 周期数据：提交数与变化值

### 5.1 周期统计增加变化值

在 `src/periods.js` 的活跃周期桶中，除现有 `solvedCount`、`avgProblemRating`、`maxProblemRating`、`acRate` 的 delta 外，新增：

- `submissionCount`：使用 `makeDelta(currentSubmissionCount, previousSubmissionCount, 0)`。
- `contestCount`：使用 `makeDelta(currentContestCount, previousContestCount, 0)`。
- `vpCount`：使用 `makeDelta(currentVpCount, previousVpCount, 0)`。

第一个活跃周期（没有上一活跃周期）不生成 delta。现有测试需要同步更新，例如 mar 相对上一活跃周期的 submissionCount 为 `2 - 5 = -3`（down）、contestCount 为 `1 - 1 = 0`（flat）、vpCount 为 `0 - 1 = -1`（down）。

### 5.2 growthMetrics 增加 submissions

- `growthMetrics` 默认值增加 `submissions: true`，完整默认值为 `{avg:true, max:true, solved:true, acRate:false, contests:false, submissions:true}`。
- 设置读取和迁移时检查六项都存在；若全部为 false，回退到默认值，至少保留一个指标。
- growth 控制行增加 `submissions` 指标按钮，文案使用 `metricSubmissions`（en: `Submissions`，zh: `提交数`）。
- 点击指标按钮继续写回 `userSettings.growthMetrics` 并只重绘 growthChart。

### 5.3 growth chart 与 tooltip

- 在 growth 图中为 `submissions` 增加柱状 series，使用 yAxisIndex 1，不加入 solved/contests 的 stack，避免把提交数和题量/参赛数叠成同一根柱子；建议颜色 `#90a4ae`、透明度约 0.45、barMaxWidth 约 18。
- 该 series 仅在 submissions 指标开启时渲染；其他指标依赖各自的开关。
- tooltip 只展示当前开启的指标：
  - solved 行显示数量及 delta。
  - avg/max 行显示数值及 delta。
  - acRate 行显示百分比及 delta。
  - submissions 行显示提交数及 delta。
  - contests 指标开启时，分别显示 contestCount 行和 vpCount 行（或同一行内分别带两个 delta），两项都必须有独立箭头。
- 删除旧 tooltip 末尾无条件追加的 `kpiTotal` 提交数行；`kpiTotal` 只保留给页面级总提交 KPI。
- 计数类指标（solved、submissions、contests、vp）调用 `deltaHtml` 时传 `isTotal = true`，使当前活跃周期下降时显示 `inProgress` 的弱化提示；平均值、难度、AC 率传 `isTotal = false`。

### 5.4 周期详情抽屉

- 抽屉继续显示该周期的完整数据，不受 growth 指标开关影响。
- 所有数值都带 delta：solved、avg、max、acRate、submissionCount、contestCount、vpCount。
- 周期提交数使用 `metricSubmissions` 标签，不再借用 `kpiTotal`。
- contestCount 和 vpCount 分别展示计数与 delta；如果没有相关记录，按现有规则不显示对应部分。
- 复用现有 `deltaHtml`，保持箭头、颜色、`inProgress` 规则一致。

## 6. 弱点统计排除首次通过

### 6.1 数据口径

在 `src/analytics.js` 的标签尝试聚合中，仅当 `pState.tries > 1` 时才把该题计入 `tagTriesAgg`：

- 首次通过（one-shot）题目不再进入 `tagStats`、`tagAttemptsAvg`。
- `res.tags`（标签图使用的标签计数）保持原有口径，仍包含所有已解决题目。
- 只有 2 次及以上尝试的已解决题目参与弱点平均次数和标签题量计算。
- 由 `tagTriesAgg` 生成的 `tagStats`、`tagAttemptsAvg` 都要反映排除结果，避免两个字段口径不一致。

### 6.2 弱点图表

- 弱点图的 minSolved 规则、排序、横向柱/饼图模式保留；但基于排除首次通过后的 `tagStats` 计算。
- 弱点图的整体平均线 `overallAvg` 只对所有满足 minSolved 的 eligible 条目求和（`sum(tries) / sum(solved)`），不再把被过滤掉的标签或无资格标签算进去；分母为 0 时取 0。
- 保留 xAxis 最小值 1；由于纳入的题目平均次数至少为 2，实际数据点不会落在 1 以下。
- 弱点饼图使用 Top 8 + Other 规则，按 avg 排序，Other 为尾部加权平均。
- 弱点副标题更新为明确说明排除首次通过：
  - en 建议文案：`{shown} tags · ≥{min} solved · first-try AC excluded · scroll to view`
  - zh 建议文案：`共 {shown} 个标签 · 至少 {min} 题 · 不含首次通过 · 滚动查看`
- 若展示全部标签，保持现有结构显示；具体参数名保持现有实现兼容即可。

### 6.3 缓存失效

- 在 `src/analytics.js` 导出常量 `ANALYTICS_VERSION = 2`，并在 `processSubmissions` 返回结果上写入 `analyticsVersion: 2`（引用常量）。
- `loadInitial` 复用缓存的条件增加：`cachedAnalytics.analyticsVersion === CFAnalytics.ANALYTICS_VERSION`；同时保留没有 `tagStats` 时重算的旧兜底。
- 版本不匹配时用缓存中的 submissions 重新调用 `processSubmissions`，写回缓存，再渲染；不提升 `CACHE_SCHEMA_VERSION`，避免丢弃已缓存的提交和 rating 数据。
- 旧缓存没有 `analyticsVersion` 字段，因此升级后首次加载会重算一次，之后重新命中缓存。

## 7. 状态持久化与语言

### 7.1 新增设置字段

所有状态继续集中在 `localStorage` 的 `cf_analytics_settings` 对象中；`loadSettings` 读取时把已保存对象与默认值合并并对非法值回退：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `language` | `'en'` | 允许 `'en'`、`'zh'` |
| `growthMetrics.submissions` | `true` | 周期提交数指标 |
| `tagsChartShowAll` | `false` | 标签横向柱是否展开全部 |
| `weaknessChartShowAll` | `false` | 弱点横向柱是否展开全部 |
| `verdictChartView` | `'pie'` | 三模式 |
| `speedChartView` | `'vBar'` | 三模式 |
| `attemptsParticipantChartView` | `'hBar'` | 三模式 |
| `errorDiagChartView` | `'pie'` | 三模式 |

现有 `theme`、`activeTab`、`growthGranularity`、`growthMetrics` 其余键、`contestAbility*`、`contestTrajectoryMode`、`tagsChartView`、`weaknessChartView` 保持兼容。

### 7.2 语言初始化与切换

- `currentLang` 初始值从 `userSettings.language` 读取，允许 `'en'` / `'zh'`，其余回退 `'en'`。
- 顶栏语言切换按钮：切换 `currentLang` 后写回 `userSettings.language`、`saveUserSettings()`，再 `redrawCurrent()`；刷新页面后保持选择。
- 设置弹窗增加一行语言选择，使用类似 themeRow 的布局和 `#cf-language-select`，选项为 `English`（en）、`中文`（zh），当前值来自 `currentLang`/settings。
- 保存设置时读取该 select，同时更新 `currentLang` 与 `userSettings.language`，写缓存后 `redrawCurrent()`；取消不改变语言。
- 顶栏切换和设置弹窗保存都只影响当前语言显示，不需要重新请求数据。

## 8. 三模式分类图表与 attemptsParticipant 双子图

### 8.1 通用分类渲染

verdict、speed、attemptsParticipant（两个子分布）、errorDiag 的计数分布统一由分类图表逻辑处理：

- 一个卡片包含标题、控制行和三模式控件，以及图表主体。
- 数据条目格式为 `label` + 数值；分类标签来源：
  - speed：固定 6 个档位 `['0-10min','10-30min','30-60min','1-2h','2-4h','>4h']`，包含数值为 0 的档位，保留现有档位顺序和标签。
  - attempts：固定顺序 `try1`、`try2`、`try3_5`、`tryMore`，标签通过 `t()` 取现有尝试次数文案。
  - participant：固定优先级 `CONTESTANT`、`OUT_OF_COMPETITION`、`VIRTUAL`、`PRACTICE`，其余类型按现有顺序排在后面，标签复用 `typeLabel`。
  - verdict：按计数降序，计数相同按 key 字典序。
  - errorDiag：先走现有 `localizeData`（`localizeKeys: true`），再按计数降序，计数相同按 key 字典序。
- 非速度分类过滤掉数值为 0 的条目；过滤后没有条目时使用现有 `showEmptyChart` 空态。speed 在 hBar/vBar 模式保留全部 6 个档位（包括 0）；在 pie 模式仍按第 3.1 节先过滤 0，若 6 个档位全为 0 则显示空态，不生成零值切片。
- hBar：所有条目一次展示，不使用 dataZoom；固定左侧标签列，标签宽度 compact 96 / desktop 140，柱形按计数水平绘制。
- vBar：纵向柱状图，x 轴为分类标签；分类多或标签长时使用现有旋转/截断策略，避免标签重叠。
- pie：经过 Top 8 + Other 合并规则，图例和切片样式遵循第 3.1 节。
- 颜色：柱图按当前条目顺序使用 `FLAT_COLORS[index % FLAT_COLORS.length]`；饼图按合并后切片数量使用 `pieColors(n)`。
- 轴和图例：
  - hBar/vBar 的数值轴显示 `t('count')`；speed 的数值轴显示现有 `submissions` 文案。
  - hBar/vBar tooltip 显示本地化标签、数量和百分比。
- 高度：
  - pie、vBar 卡片高度 400px。
  - hBar 卡片高度 `max(400, 96 + rows * 26)` 像素，rows 为条目数。
- 卡片宽度由 catalog 提供（49% 或 100%）；成对半宽的启用图表按 §4.1 的有效宽度解析，compact 下继续由 `createChartContainer` 强制为 100%。

### 8.2 attemptsParticipantChart 双子图

- `attemptsParticipantChart` 仍为一张 100% 宽度的卡片，标题和控制行各只有一份；控制行中只有一个三模式切换控件。
- 卡片主体包含两个子分布：attempts 和 participantType。两个子图分别有子标题（复用 `attempts`、`participant` 文案）和图表 body。
- 两个子图始终跟随同一个模式：
  - `hBar`：两个横向柱状图并排，固定左侧标签列，均一次展示全部条目。
  - `vBar`：两个纵向柱状图并排。
  - `pie`：两个饼图及其图例并排，使用共享饼图 body 渲染器。
- 响应式：桌面（`>= 800`）使用两列网格，列间距约 16px；compact（`< 800`）改为单列上下堆叠。
- 高度由共享 helper 计算，保证两个子图不裁切：
  - 卡头和控制行预留 80px。
  - 桌面 hBar：子图 body 高度 `max(220, 44 + max(attemptRows, participantRows) * 26)`，卡片高度为 80 + body。
  - 桌面 pie/vBar：子图 body 高度 300px，卡片高度为 80 + 300。
  - compact：两子图上下排列，子图 hBar 高度 `max(180, 44 + rows * 26)`，pie/vBar 高度 240px，中间留 16px 间距；卡片高度为 80 + 两子图高度之和。
- 每个子图创建的 ECharts 实例都要加入现有 `chartInstances` 管理，并在 `redrawChartCard` 替换整张卡片时被 dispose，避免残留实例。
- 两个子图在切换模式、设置保存，以及响应式断点跨越触发 `redrawCurrent()` 时都重新渲染；不能只更新其中一个。普通 resize 继续调用 `chart.resize()`，断点监听按 §3.5 实现。

## 9. 国际化（i18n）新增/修改 key

新增：

- `metricSubmissions`：en `Submissions`，zh `提交数`
- `chartHBar`：en `Horizontal`，zh `横向`
- `chartVBar`：en `Vertical`，zh `纵向`
- `showAll`：en `Show all`，zh `全部展开`
- `collapse`：en `Collapse`，zh `收起`
- `languageLabel`：en `Language`，zh `语言`
- `otherSlices`：en `Other`，zh `其他`

修改：

- `weaknessSubtitle`：en/zh 去掉“1.0 = first-try AC”，改为明确说明排除首次通过（见 6.2）。

保留：

- `chartBar`、`chartPie` 仍用于 tagsChart/weaknessChart 的两模式切换。
- `kpiTotal` 继续用于页面顶部/总览的累计总提交 KPI。
- `metricSolved`、`metricAvg`、`metricMax`、`metricAcRate`、`metricContests` 继续使用。

## 10. 实现边界与关键改动点

- `src/periods.js`：新增三个 delta，更新 periods 测试。
- `src/analytics.js`：标签聚合增加 `pState.tries > 1` 守卫；导出 `ANALYTICS_VERSION` 并在结果中写入；更新 analytics 测试。
- `src/chart-catalog.js`：更新 profile 顺序、lang 宽度 49%、speed 宽度 100%、四个 kind；更新 catalog 测试。
- `content.js`：
  - 设置：新字段默认值、读取合并/回退、保存、语言初始化；设置弹窗语言行。
  - 控件：三模式控件、show all/collapse 按钮、growth submissions 指标。
  - 渲染：饼图 Top 8 + Other 共享 body；固定标签列横向柱 helper；分类图表与 attempts 双子图；growth series/tooltip/drawer delta；弱点 eligible overallAvg/subtitle。
  - 国际化：新增 key 与修改弱点副标题。
  - 缓存：`loadInitial` 增加 analyticsVersion 判断。
  - 响应式：新增有效视口宽度读取（导出时临时覆盖为 1200px）和约 150ms debounce 的断点跨越监听，跨越时触发 `redrawCurrent()`。
  - 布局：新增基于启用图表的有效宽度解析器，占位、`drawSpec`、导出共用；`getPlaceholderHeight` 增加 `categorical`/`categoricalPair` 的 400px 占位高度。
  - 导出：`exportDashboardImage` 在临时覆盖有效视口宽度为 1200px 后渲染，并在 finally 恢复；沿用当前持久化 UI 状态。
  - 清理旧的 pie/speed/segmentedPair 渲染路径和无用 CSS。
- 测试：更新 `tests/analytics.test.mjs`、`tests/periods.test.mjs`、`tests/chart-catalog.test.mjs`、`tests/theme.test.mjs` 中与新行为冲突的精确源码断言，并增加对新 helper/持久化 key/缓存版本守卫的断言。
- 文档：实现完成后更新 `README.md` 中图表视图/设置说明；如 TODO 中已有相关条目则同步勾选或删除；不修改版本号和发布文档，除非另行授权。

## 11. 验证与验收

### 11.1 自动验证命令

- `node --test tests/*.test.mjs`
- `node --check content.js popup.js src/*.js scripts/*.mjs`
- `npx web-ext@10.10.0 lint`
- `git diff --check`

### 11.2 单元/源码测试覆盖

- periods：新增 submissionCount/contestCount/vpCount delta；首个活跃周期无 delta；flat/down 方向正确。
- analytics：首次通过题目不进入 tagStats/tagAttemptsAvg；2 次及以上尝试的题目仍进入；res.tags 仍包含首次通过题目。
- chart-catalog：profile 顺序为 rating、tags、weakness 开头；弱点在标签之后；2 个 growth + 14 个 profile；半宽连续段长度为偶数；kind 更新；弱点和标签宽度为 100%。
- theme：更新旧的 legend/swatch/pie border/lang width/cache guard/旧 kind 断言；检查 tokens.card 切片分隔、Top 8 常量、新设置字段、analyticsVersion 守卫、三模式 key。
- 响应式/布局：有效宽度解析在奇数连续半宽段把最后一张提升为 100%；有效视口宽度读取、导出 1200 临时覆盖与 finally 恢复有源码断言；speed 饼图全 0 走空态。
- 确认删除的旧函数/旧 kind 不再被引用。

### 11.3 浏览器 Smoke 验收清单

- 标签/弱点/各分类饼图条目 > 8 时显示 Top 8 + Other，Other 排最后；≤ 8 时无 Other。
- 弱点的 Other 平均次数为尾部加权平均，solved/tries 与标签数正确。
- 浅色和深色主题下饼图切片间隔为卡片背景色，图例色块无边框。
- tags/weakness 横向柱收起时滚动窗口，左侧标签列宽度与柱区起点不变；展开后所有条目可见、无 dataZoom、卡片高度按公式增长；饼图不显示展开按钮。
- verdict/speed/attemptsParticipant/errorDiag 四种三模式切换正常，刷新后模式保持；attemptsParticipant 两个子图同时切换、并排/堆叠布局正确、无残留图表实例。
- growth 默认展示提交数柱；tooltip 和周期详情抽屉的所有指标（含提交数、contestCount、vpCount）都有 delta，当前周期下降显示 inProgress 弱化提示；kpiTotal 不再作为 tooltip 的固定追加行。
- 顶栏语言切换到中文后刷新页面仍为中文；设置弹窗可切换语言并保存；语言和所有新交互状态通过 localStorage 持久化。
- 全局画像顺序和宽度符合第 4.1 节，langChart 为半宽，speedChart 为全宽，无半宽落单。
- 弱点统计排除首次通过题目；old cache 首次加载会重算一次 tagStats 并写回，之后命中缓存；cached submissions/ratings 不丢失。
- 在桌面与 <800px 间缩放窗口，跨越断点后当前标签页按 compact/桌面布局重绘；不跨越断点的 resize 不重建页面。
- 禁用任一成对半宽卡片中的一张时，剩余一张自动变为 100%；两张都启用时恢复 49%/49%。
- 在 <800px 窗口导出图片时按 1200px 桌面布局绘制并保留当前语言、模式、展开状态；导出结束后页面布局恢复。
- speed 饼图在全 0 数据下显示空态；hBar/vBar 仍显示 6 个档位。
- 现有 smoke 基线（46 项）继续通过，且无 console error/warning/dialog。

## 12. 风险与注意点

- ECharts dataZoom 与固定标签列组合时，必须验证滚动时 yAxis 标签区不会重新计算宽度；若 ECharts 在更新窗口时仍改变布局，应固定 grid 参数并使用 axisLabel width/overflow，而不是依赖 containLabel。
- 展开全部时极大量标签会生成很高的卡片，这是需求预期；必须保证 dataZoom 完全移除，避免同时存在滚动条和完整高度。
- Attempts 双子图需要确保 `initChartOn` 初始化时 DOM 已经有宽度；在 compact 单列布局和窗口变化后按 §3.5 触发 resize/断点重绘。
- 设置对象是旧版本数据的迁移点：缺少新字段时不能把现有用户设置整体清空，必须逐字段回退默认值。
- 删除旧 kind 时，检查 `drawSpec`、catalog 测试、theme 源码断言以及导出图片流程中是否还有依赖。
- 弱点排除首次通过改变了缓存中的 analytics 语义，必须依赖 analyticsVersion 失效；不要用提升 IndexedDB schema 的方式替代，否则会丢失缓存数据。
- 任何新控件沿用现有 .cf-chip-btn 尺寸、间距和主题 token；不要引入无法通过现有测试的垂直写法的 orient 属性（现有主题测试禁止特定 orient 用法），横向柱继续通过 series 的布局与 grid 实现。
- 本设计不处理发布动作；实现、验证完成后是否发布需用户另行明确授权。

## 13. 实施顺序建议

1. 先改数据层：periods delta、analytics one-shot 排除与 ANALYTICS_VERSION，更新对应测试。
2. 改 catalog：顺序、宽度、kind，并更新 catalog 测试。
3. 改 content.js 设置与 i18n：字段默认值/迁移、语言持久化、growth submissions 控制、设置弹窗语言行。
4. 提取/重构共享渲染：饼图 Top 8 + Other、固定标签列横向柱、展开/收起、三模式控件。
5. 接入分类图表与 attempts 双子图，移除旧渲染路径和无用 CSS。
6. 更新 growth 图/tooltip/drawer 全部 delta，更新弱点 overallAvg/subtitle。
7. 更新 theme 测试与结果断言，运行自动验证和浏览器 smoke，最后再更新 README/TODO。
