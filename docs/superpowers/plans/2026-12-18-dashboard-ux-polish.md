# 仪表盘可视化与交互完善实施计划

## Goal

按设计稿 docs/superpowers/specs/2026-12-18-dashboard-ux-polish-design.md 完成 12 项仪表盘体验改进：饼图 Top 8 + Other、主题化切片与无边框图例、固定标签列横向柱、标签/弱点展开收起、三模式分类图、attempts/participant 双子图、画像排序与窄图、周期提交数与全指标 delta、弱点排除首次通过、语言与交互状态持久化、响应式断点与导出宽度。

## Architecture

数据层先扩展 CFAnalytics 与 CFPeriods 的输出契约并更新单元测试；CFChartCatalog 更新顺序/宽度/kind 并导出纯函数 resolveEffectiveWidths；content.js 读取持久化设置、维护有效视口宽度、复用共享饼图/横向柱/分类图渲染器，按 catalog 顺序和有效宽度绘制；缓存通过 analyticsVersion 失效重算，不提升 IndexedDB schema。

## Tech Stack

Chrome MV3 扩展；原生 JavaScript IIFE 模块（globalThis.CFAnalytics / CFChartCatalog / CFPeriods / CFTheme / CFCache）；ECharts 5；node:test 与 node:assert/strict；web-ext lint；无构建步骤。

## Spec

docs/superpowers/specs/2026-12-18-dashboard-ux-polish-design.md

## Global Constraints

- 不修改扩展版本号，不打 tag，不发布或上传任何商店。
- CACHE_SCHEMA_VERSION 保持 2；只通过 ANALYTICS_VERSION = 2 让 analytics 重算。
- 不合并 tagsChart 与 weaknessChart（用户选择方案 A）。
- 保留现有视觉规范、圆角卡片和 CFTheme token；不引入 isCompact 标识符，不写 orient: 'horizontal' 或 orient: 'vertical'。
- content.js 必须保留恰好两处 'padding: 2em 1em;'（createPlaceholder 与 createChartContainer）；不要新增第三处。
- English/Chinese 文案必须成对；所有新增设置字段必须有默认值和非法值回退。
- 涉及文件读写用 OPS 文件操作；提交用中文 conventional commit，不加 emoji。
- 先写失败测试、确认红，再写最小实现、确认绿；每个任务跑相关测试并在绿后提交。

## Review Focus

1. 数据口径：one-shot 排除后 res.tags 仍包含全部已解决题；tagStats/tagAttemptsAvg 只含 tries > 1；首个活跃周期无 delta；flat/down 方向与 digits 正确。
2. 缓存迁移：旧缓存缺少 analyticsVersion 时重算一次并写回；submissions/ratings 不丢；CACHE_SCHEMA_VERSION 不变。
3. 宽度配对：基于当前启用图表按 tab 扫描；奇数 49% 段最后一张提升 100%；禁用 verdict 时 lang 单独成行提升 100%；compact 强制 100%；导出临时 1200 且 finally 恢复。
4. 图表共享逻辑：所有饼图都经 Top 8 + Other；Other 始终最后；弱点 Other 为 sum(tries)/sum(solved)；切片 borderColor 为 tokens.card；图例色块无边框。
5. 展开/收起与三模式：只重绘当前卡片；展开移除 dataZoom 并按 max(480, 96 + rows * 26) 增高；模式刷新保持；attemptsParticipant 两个子图同模式、同实例管理。
6. 回归：删除旧 drawPieChart/drawSpeedChart/drawSegmentedPairChart/appendSegmentedColumn 和旧 kind 分支后无残留引用；自动测试、lint、浏览器 smoke 全部通过。

## File Map

- src/analytics.js：ANALYTICS_VERSION、processSubmissions 返回版本号、标签尝试聚合守卫。
- src/periods.js：buildActiveBuckets 新增 submissionCount/contestCount/vpCount delta。
- src/chart-catalog.js：profile 顺序、lang 49%、speed 100%、categorical/categoricalPair kind、resolveEffectiveWidths(specs)。
- content.js：设置/语言/i18n/共享渲染/分类图/attempts 双子图/growth/弱点/缓存/响应式/导出。
- tests/analytics.test.mjs、tests/periods.test.mjs、tests/chart-catalog.test.mjs、tests/theme.test.mjs：更新并补充行为与源码断言。
- README.md、TODO.md：实现完成后只更新相关说明，不动版本和发布文档。

## Task 1: 数据层契约与测试

**Files**: src/analytics.js、src/periods.js、tests/analytics.test.mjs、tests/periods.test.mjs

**Interfaces (Consumes / Produces)**
- Consumes: globalThis.CFAnalytics 现有 processSubmissions 输入；buildActiveBuckets(options) 的 submissions/sessions/granularity/nowSeconds。
- Produces: CFAnalytics.ANALYTICS_VERSION = 2；processSubmissions(submissions) 返回对象新增 analyticsVersion: 2；tagTriesAgg 只对 pState.tries > 1 的已解决题累加；res.tags 保持全部已解决题口径；buildActiveBuckets 的 bucket.deltas 新增 submissionCount、contestCount、vpCount，均为 { diff:number, direction:'up'|'down'|'flat' }，使用 makeDelta(current, previous, 0)。

**TDD Steps**
1. 修改 tests/analytics.test.mjs：导入 ANALYTICS_VERSION，断言等于 2 和 res.analyticsVersion === 2；保留 res.tags 的 {greedy:1,dp:2,graphs:1}；把 tagAttemptsAvg 改为 {dp:2}，tagStats 改为 {dp:{solved:1,tries:2,avg:2}}；增加明确断言 one-shot 的 greedy/graphs 不进入 tagStats。
2. 修改 tests/periods.test.mjs：mar 的 deltas 增加 submissionCount:{diff:-3,direction:'down'}、contestCount:{diff:0,direction:'flat'}、vpCount:{diff:-1,direction:'down'}；jan.deltas 仍为 {}。
3. 运行 node --test tests/analytics.test.mjs tests/periods.test.mjs，确认新断言在实现前失败。
4. 在 src/analytics.js 导出 const ANALYTICS_VERSION = 2，在 res 初始化写入 analyticsVersion，给 tagTriesAgg 累加加 pState.tries > 1 守卫，返回对象加入 ANALYTICS_VERSION。
5. 在 src/periods.js 的 previous 分支加入三个 makeDelta(current, previous, 0) 并写入 deltas。
6. 运行两个测试文件及完整 node --test tests/*.test.mjs，确认绿。
7. git add 两个源文件和两个测试并提交：feat: 弱点统计排除首次通过并补齐周期变化值。

## Task 2: 图表 catalog 与有效宽度解析

**Files**: src/chart-catalog.js、tests/chart-catalog.test.mjs

**Interfaces (Consumes / Produces)**
- Consumes: 现有 catalog 数组；启用图表数组（每项含 id、width、tab）。
- Produces: CFChartCatalog.resolveEffectiveWidths(specs) -> Map<string,string>。按传入 specs 顺序扫描：width === '49%' 连续段从左到右两两配对；偶数段每张返回 49%；奇数段最后一张返回 100%；非 49% 项返回其原 width；缺失/非法项不返回。catalog 仍为 16 项数组，原 spec.width 不变。新 profile 顺序：ratingChart、tagsChart、weaknessChart、contestTrajectory、cumulativeChart、langChart、verdictChart、speedChart、attemptsParticipantChart、errorDiagChart、performanceChart、memoryChart、timeOfDayChart、unsolvedChart。kind 改动：verdict/speed/errorDiag 为 categorical，attemptsParticipant 为 categoricalPair；lang 49%，speed 100%，errorDiag localizeKeys 保持 true。

**TDD Steps**
1. 更新 tests/chart-catalog.test.mjs 的 expectedIds、kind/width 断言；把旧 segmentedPair 断言改为 categoricalPair；增加 resolveEffectiveWidths 行为测试：全 catalog 中 lang/verdict 为 49%、performance/memory 为 49%；仅传 [langChart] 返回 langChart=100%；传 [langChart, verdictChart] 返回两者 49%；传奇数连续段 [langChart, verdictChart, performanceChart] 时前两张 49%、最后一张 100%；传绩效/内存之外的 100% 图表后 run 重置。
2. 运行 node --test tests/chart-catalog.test.mjs，确认红。
3. 在 src/chart-catalog.js 重排条目、更新宽度/kind，并新增 resolveEffectiveWidths 纯函数挂到 catalog 数组属性上（module.exports 仍为该数组）。
4. 运行 catalog 测试和完整测试，确认绿。
5. 提交：refactor: 调整画像图表顺序与分类 kind 并解析有效宽度。

## Task 3: 设置、i18n、语言与缓存版本

**Files**: content.js、tests/theme.test.mjs

**Interfaces (Consumes / Produces)**
- Consumes: CFAnalytics.ANALYTICS_VERSION；userSettings 现有 localStorage 对象；CFTheme token；现有 openSettingsModal/loadInitial。
- Produces:
  - userSettings 新默认值：language='en'；growthMetrics.submissions=true；tagsChartShowAll=false；weaknessChartShowAll=false；verdictChartView='pie'；speedChartView='vBar'；attemptsParticipantChartView='hBar'；errorDiagChartView='pie'。读取时逐字段合并、非法值回退；growthMetrics 六项全 false 时回退默认值（avg/max/solved/submissions/acRate/contests）。
  - i18n 新 key：metricSubmissions、chartHBar、chartVBar、showAll、collapse、languageLabel、otherSlices；weaknessSubtitle 改为排除首次通过文案。
  - loadInitial 复用缓存条件为 cachedAnalytics.tagStats 存在且 cachedAnalytics.analyticsVersion === ANALYTICS_VERSION；不匹配时重算并写回缓存。
  - 顶栏 #cf-lang-toggle 和设置弹窗 #cf-language-select 均读写 userSettings.language 并保存；取消弹窗不改语言。
  - 设置弹窗新增 languageRow，选项 English(en)/中文(zh)。

**TDD Steps**
1. 在 tests/theme.test.mjs 增加源码断言：languageLabel/otherSlices/metricSubmissions/chartHBar/chartVBar/showAll/collapse 存在；#cf-language-select 与 userSettings.language 保存；userSettings 新字段默认值；analyticsVersion 守卫；weaknessSubtitle 不再含 first-try 字样。更新旧的 !cachedAnalytics.tagStats 精确断言为同时检查版本（若保留旧子串也仅在有版本条件时更新）。
2. 运行 node --test tests/theme.test.mjs，确认红。
3. 在 content.js 修改 imports（引入 ANALYTICS_VERSION）、默认值、load/save、currentLang 初始化、i18n 字典、header 按钮、settings modal 语言行、loadInitial 缓存守卫。
4. 运行 node --test tests/*.test.mjs，确认绿。
5. 提交：feat: 持久化语言与仪表盘交互设置并校验分析缓存版本。

## Task 4: 共享可视化、展开收起与三模式控件

**Files**: content.js、tests/theme.test.mjs

**Interfaces (Consumes / Produces)**
- Consumes: CFTheme.FLAT_COLORS、pieColors；chartCatalog；userSettings 的 showAll 与四个模式键；现有 drawPieCard/drawTagBarChart/drawTagWeaknessChart/buildViewSwitchControls。
- Produces:
  - 共享饼图：const PIE_TOP_N = 8；function mergePieEntries(entries) 过滤 value > 0、降序取前 8、尾部合并为 {label:t('otherSlices'), value:尾部求和或 sum(tries)/sum(solved), isOther:true, mergedCount, solved?, tries?}，Other 始终最后；弱点条目保留 solved/tries 用于加权。所有饼图统一调用该函数。切片 itemStyle.borderColor = tokens.card、borderWidth=2；图例色块移除 border；图例仍可滚动。
  - 固定标签列 helper：标签宽度 tagsBar compact 110/desktop 180，weakness compact 96/desktop 200，categorical compact 96/desktop 140；grid.containLabel=false，grid.left=labelWidth+margin，yAxis label width/overflow truncate；同一卡片内滚动不改变标签列。
  - 展开/收起：function expandedCardHeight(rows) = max(480, 96 + rows*26)；tags/weakness 横向柱提供胶囊按钮，showAll 时关闭 dataZoom 并以 expandedCardHeight 设置 card 高度；仅条目数大于收起窗口（tags compact 8/desktop 15，weakness compact 10/desktop 15）时显示；按钮设置 aria-pressed 并写回 userSettings.tagsChartShowAll/weaknessChartShowAll，只重绘当前卡片。
  - 三模式控件：const VIEW_MODES = ['hBar','pie','vBar']；buildThreeModeControls(currentView, onSelect) 同时用于 verdict/speed/attemptsParticipant/errorDiag；读写各自 userSettings.*View 键，未知值回退默认；点击只重绘当前卡片；attemptsParticipant 控制行只有一份。
  - 删除 .cf-seg-* CSS（保留恰好两处 padding: 2em 1em;）。

**TDD Steps**
1. 在 tests/theme.test.mjs 更新旧图例/边框/标签宽度/展开/CSS 断言，并新增：PIE_TOP_N = 8、mergePieEntries、borderColor tokens.card、无图例 border、expandedCardHeight、showAll/aria-pressed、三模式数组和四张卡片视图键、无 cf-seg 样式残留。
2. 运行 node --test tests/theme.test.mjs，确认红。
3. 在 content.js 实现 mergePieEntries 与共享饼图 body（保留 drawPieCard 作为卡片包装）；实现固定标签列 helper 并改造 tagsBar/weakness 横向柱；实现 expandedCardHeight 与 showAll 按钮；实现 buildThreeModeControls 并改造 tags/weakness 两模式控件兼容。
4. 运行完整测试，确认绿。
5. 提交：feat: 统一饼图合并与横向柱固定标签列并支持全部展开。

## Task 5: 分类图表与 attemptsParticipant 双子图

**Files**: content.js、tests/theme.test.mjs

**Interfaces (Consumes / Produces)**
- Consumes: 分类数据 analytics.verdicts/speedAnalysis/attempts/participantType/errorDiagnosis；userSettings 四个模式键；mergePieEntries；固定标签列与三模式控件；initChartOn/chartInstances。
- Produces:
  - 分类条目：speed 固定 6 档保持顺序；attempts 固定 try1/try2/try3_5/tryMore；participant 固定 CONTESTANT/OUT_OF_COMPETITION/VIRTUAL/PRACTICE 后接其余；verdict 降序同值按 key 字典序；errorDiag 先 localizeData 再降序同值按 key 字典序。非 speed 过滤 0；speed 仅 hBar/vBar 保留 0，pie 过滤 0 后全空显示空态。
  - drawCategoricalChart(spec, analytics, width)：hBar 全量一次展示、无 dataZoom、固定标签列、计数轴名 t('count')（speed 为 t('submissions')）；vBar 纵向柱；pie 走 Top 8 + Other；高度 pie/vBar 400px、hBar max(400, 96 + rows*26)；tooltip 含本地化标签、数量、百分比。
  - drawCategoricalPairChart(spec, analytics, width)：一张卡片、一个控制行、两个子图（attempts 与 participantType）并排/堆叠；桌面双列 gap 16px，compact 单列；桌面 hBar body max(220, 44 + max(rows)*26)，pie/vBar body 300px；compact hBar body max(180, 44 + rows*26)，pie/vBar 240px，间距 16px；卡片高度 80 + 子图高度（compact 为 80 + 两子图高度之和）；每个子图实例加入 chartInstances；模式切换/保存/断点重绘同时重绘两者。
  - drawSpec 删除 pie/speed/segmentedPair 分支，新增 categorical 与 categoricalPair；删除 drawPieChart、drawSpeedChart、drawSegmentedPairChart、appendSegmentedColumn；catalog 中不再有旧 kind。
  - getPlaceholderHeight 增加 categorical/categoricalPair 400px（保留 tags/weakness 480px）。

**TDD Steps**
1. 在 tests/theme.test.mjs 增加断言：drawSpec 有 categorical/categoricalPair 且无旧 kind 分支；正文无 drawPieChart/drawSpeedChart/drawSegmentedPairChart/appendSegmentedColumn 定义与调用；存在两子图布局、chartInstances 管理、speed 空态与 6 档；placeholder 400px；旧函数不再被引用。
2. 运行 node --test tests/theme.test.mjs，确认红。
3. 在 content.js 提取分类条目构造与共享分类 body；实现 drawCategoricalChart 与 drawCategoricalPairChart；接入 drawSpec；删除旧渲染函数及 .cf-seg 相关样式；改造 getPlaceholderHeight。
4. 运行完整测试，确认绿。
5. 提交：feat: 为分类图表增加三模式视图与双分布卡片。

## Task 6: 弱点、growth 指标与 delta 展示

**Files**: content.js、tests/theme.test.mjs

**Interfaces (Consumes / Produces)**
- Consumes: periods bucket 的全部 delta（Task 1）；tagStats（Task 1）；growthMetrics（Task 3）；mergePieEntries（Task 4）；deltaHtml。
- Produces:
  - 弱点：eligible 基于 tagStats（已排除 one-shot）；overallAvg 只对 eligible 求 sum(tries)/sum(solved)，分母 0 取 0；minSolved 规则与排序保持；饼图用 Top 8 + Other 加权，Other 为尾部加权平均；副标题使用更新后的 weaknessSubtitle。
  - growth：默认 growthMetrics.submissions=true；控制行新增 submissions 按钮（metricSubmissions）；submissions 单独柱 series（yAxisIndex 1，不叠 solved/contests，建议 #90a4ae、opacity .45、barMaxWidth 18）；tooltip 每个已开启指标都有 delta（计数类 isTotal=true，avg/max/acRate 为 false）；contests 开启时 contestCount 与 vpCount 分别带 delta；删除 tooltip 固定 kpiTotal 追加行。抽屉所有数值带 delta，submissionCount 用 metricSubmissions 标签，contest/vp 分别带 delta 且无记录时不显示。
  - 设置迁移：loadSettings 对六项 growthMetrics 检查，全 false 回退默认。

**TDD Steps**
1. 在 tests/theme.test.mjs 增加断言：growthMetrics 默认包含 submissions；控制行含 metricSubmissions；drawGrowthChart 含 submissions series；tooltip 不再无条件 kpiTotal；抽屉 meta 使用 deltaHtml 覆盖 submissionCount/contestCount/vpCount；弱点 overallAvg 仅对 eligible 求和、副标题含 first-try 排除文案；饼图弱点 Other 加权。更新旧的 weaknessSubtitle 精确断言与 growth 指标五键断言。
2. 运行 node --test tests/theme.test.mjs，确认红。
3. 在 content.js 修改 growth 控制行、drawGrowthChart、growthTooltipFormatter、renderGrowthDrawer；修改 drawTagWeaknessChart 的 eligible/overallAvg/饼图副标题；更新 loadSettings 六项迁移。
4. 运行完整测试，确认绿。
5. 提交：feat: 周期图展示提交数与全部指标变化并修正弱点口径。

## Task 7: 响应式有效宽度、导出与文档验证

**Files**: content.js、tests/theme.test.mjs、README.md、TODO.md

**Interfaces (Consumes / Produces)**
- Consumes: chartCatalog.resolveEffectiveWidths；getEnabledSpecs；createPlaceholder/createChartContainer/drawSpec/exportDashboardImage；userSettings 当前状态。
- Produces:
  - 有效视口：let exportViewportWidth = null；function getEffectiveViewportWidth() 返回 exportViewportWidth || window.innerWidth；所有 window.innerWidth < 800 判断改为 getEffectiveViewportWidth() < 800；createPlaceholder、createChartContainer、drawSpec 和分类图都用该值。
  - 宽度解析：按当前 tab 的启用图表调用 resolveEffectiveWidths；占位、drawSpec、导出共用解析后的宽度；compact 仍强制 100%。
  - 响应式断点：150ms debounce 的 resize 监听，记录上次 compact 状态；仅跨越 <800 阈值且 currentAnalytics/currentSubmissions 可用（且非 progressActive）时调用 redrawCurrent()；普通 resize 继续 chart.resize()。
  - 导出：设置 wrapper 1200px 时临时 exportViewportWidth = 1200，渲染 growth/profile 使用桌面布局，finally 恢复原值；导出镜像当前语言、模式和展开状态。
  - 文档：README 更新图表视图/设置说明；TODO 仅同步相关条目；不改版本号/发布文档。

**TDD Steps**
1. 在 tests/theme.test.mjs 增加源码断言：getEffectiveViewportWidth 存在且读取 exportViewportWidth；exportDashboardImage 设置 exportViewportWidth = 1200 并在 finally 恢复；resize 监听含 150ms debounce 与断点检测后调用 redrawCurrent；createPlaceholder/createChartContainer/drawSpec 使用 getEffectiveViewportWidth 或解析后的宽度；无旧 window.innerWidth < 800 遗漏（在关键绘制路径中检查）；getEnabledSpecs 调用 resolveEffectiveWidths。
2. 运行 node --test tests/theme.test.mjs，确认红。
3. 在 content.js 实现 effective viewport、宽度解析、断点监听、导出覆盖/恢复，并替换所有 compact 判断；更新 drawSpec/renderTab/renderGrowthDrawer 等共享宽度传入。
4. 运行 node --test tests/*.test.mjs、node --check content.js popup.js src/*.js scripts/*.mjs、npx web-ext@10.10.0 lint、git diff --check，确认全部通过。
5. 用 Chrome headless 扩展 smoke 验证 spec 11.3 清单（Top 8 + Other、展开/收起、三模式、双子图、growth delta、语言持久化、顺序与宽度、缓存重算、断点切换、禁用配对、导出、speed 全 0、旧 46 项基线），确认无 console error/warning/dialog。
6. 更新 README/TODO 后再次运行测试与 diff 检查。
7. 提交：feat: 按有效视口宽度响应式重绘并完善文档。
