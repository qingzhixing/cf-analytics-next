# 学习数据导出实施计划

> 本计划使用 writing-plans 技能编写。执行时使用 test-driven-development：每个代码任务先写失败测试、运行并确认失败，再实现、再运行通过，最后本地提交。不推送、不改版本号、不创建 tag、不发布。

**Goal:** 在扩展内新增“导出数据 / Export data”功能：用户自选时期与粒度，生成单文件 Markdown 学习数据报告，供用户自己复制或下载后交给聊天 AI 分析薄弱点与能力。扩展不调用 AI、不上传、不新增网络请求。

**Architecture:** 新增纯逻辑 UMD 模块 src/data-export.js（全局 CFDataExport），依赖 src/periods.js，不依赖 DOM、网络、chrome.* 或 analytics 的窗口结果，负责时期解析、粒度分段、统计模型、Markdown/CSV 渲染。content.js 只负责按钮、弹窗、预览、复制、下载和传入全量数据。src/i18n.js 增加双语 UI 与报告文案；标签、verdict 代码、CSV 表头保持英文。

**Tech Stack:** 浏览器端 ES2019 UMD JavaScript，无构建步骤；Node 内置测试运行器 node --test；Chrome 158 headless CDP 临时 smoke（脚本放被忽略的 .smoke，不提交）。

**Spec:** docs/superpowers/specs/2026-12-19-study-data-export-design.md（已批准设计；本计划细化接口与步骤）。

**Global Constraints:**
- 不改 manifest.json 的 version（保持 1.2.0），不创建 tag、不推送、不发布；不改 docs/releases/*、amo/metadata.json、.github/workflows/*。
- 不新增依赖、权限、网络请求；不调用 ensureCatalogData；不写 userSettings/localStorage；不使用页面时间切片 timeFilter。
- 不修改既有 analytics、periods、contest、MLE 的计算结果，不改分享图片导出逻辑，不改缓存逻辑。
- 报告在本机生成，不包含源代码、提交正文、测试点内容。
- 报告文案跟随 UI 语言；标签、verdict 代码、CSV 表头不翻译。
- 所有文件路径相对仓库根；测试临时脚本不提交；保持现有代码风格（4 空格缩进、单引号、UMD 头）。
- 提交信息使用中文，前缀沿用仓库习惯（docs: / feat: / test:）。

**Review Focus:**
1. 时期、上一期、全期基线与数据截止的口径，尤其历史区间下未来 AC 不改变历史“未解”。
2. 自动粒度、14 天周一锚定、分段不重不漏、首尾部分段与 366 段上限。
3. 包含/不包含明细、en/zh、零活动、无上一期、超长范围及不可信题目名下的输出与 CSV 转义。
4. 弹窗按点击时最新数据生成，错误/禁用状态清楚，复制与下载同一口径。

**Required sub-skill:** test-driven-development（每个代码任务执行 RED → GREEN → 提交）；开始执行时声明使用该技能。设计阶段已使用 writing-plans。

---

## 公共接口与数据契约

### 常量

~~~js
const PERIODS = ['last7', 'last14', 'last30', 'last60', 'last90', 'month', 'quarter', 'year', 'all', 'custom'];
const GRANULARITY_OPTIONS = ['auto', 'none', 'day', '14d', 'month', 'quarter', 'year'];
const SEGMENT_LIMIT = 366;
~~~

### getCalendarContext({ submissions, ratings, nowSeconds })

返回 { today, currentYear, currentMonth, currentQuarter, earliestYear }。today 为本地 YYYY-MM-DD；currentMonth 1–12；currentQuarter 1–4；earliestYear 取最早有效活动（非 pending、带题目的提交，或 rating 更新时间）的本地年份，无活动或晚于当前年时取当前年。UI 用它生成年份/月份/季度选项与自定义日期上限。

### resolveRange(options)

options = { period, year, month, quarter, startDate, endDate, submissions, ratings, nowSeconds }。成功返回 { ok: true, range }；失败返回 { ok: false, error: { code } }。错误码：invalid_period、invalid_year、invalid_month、invalid_quarter、future_period、custom_required、invalid_date、end_before_start、future_end。

~~~js
range = {
  period, startSeconds, endSeconds, cutoffSeconds, generatedAtSeconds,
  startDate, endDate, cutoffDate,
  calendarDays, isPartial, previous
}
~~~

- startDate = start 所在本地日；endDate = 所选区间最后本地日（endSeconds - 1s 所在日）；cutoffDate = 实际数据截止最后本地日（cutoffSeconds - 1s 所在日）；calendarDays = startDate 到 endDate 的本地日历日数（含首尾）；isPartial = cutoffSeconds < endSeconds；generatedAtSeconds = Math.floor(nowSeconds)；cutoffSeconds = min(endSeconds, generatedAtSeconds + 1)。
- previous 为 null 或 { startSeconds, endSeconds, cutoffSeconds, startDate, endDate, cutoffDate, calendarDays, isPartial: false }，其中 previous.cutoffSeconds = previous.endSeconds。
- 近 N 天：start = 本地今天 -(N-1) 天 00:00，end = 本地明天 00:00；previous 为紧邻前 N 个本地日历日。
- 月：start = 所选月 1 日 00:00，end = 次月 1 日 00:00；上一期为前一日历月。
- 季度：start = 所选季度首日 00:00，end = 下一季度首日 00:00；上一期为前一日历季度。
- 年份：start = 所选年 1 月 1 日 00:00，end = 次年 1 月 1 日 00:00；上一期为前一日历年份。
- 全部历史：start = 最早有效活动所在本地日 00:00（无活动取今天 00:00），end = generatedAtSeconds + 1，previous = null；calendarDays 为最早活动日到今天（含）的日数，无活动为 1。
- 自定义：start = 起始日 00:00，end = 结束日次日 00:00；previous 为紧邻等长本地日历日窗口，当前区间含首尾日历日数 N 时上一期为 [start - N 天, start)。
- 年份默认当前年、月份/季度默认当前月/当前季度；月份 1–12、季度 1–4、年份为有效整数；当前年的未来月/季与未来年份返回 future_period。
- 自定义缺日期为 custom_required；格式或日期不存在为 invalid_date；start > end 为 end_before_start；end > 今天为 future_end。
- 所有日历日加减与边界使用本地日期构造（new Date(y, m, d) 或本地日期分量），不得用固定 86400 秒。
- endDate 用于报告“所选区间”、自动粒度的日历日数和文件名；cutoffDate 用于实际数据截止与报告说明。当前月/季/年、近 N 天、结束于今天的自定义区间通常 isPartial=true。上一期始终完整。

### resolveGranularity(range, granularity)

返回 { requested, resolved, segmentCount, segments, error }；未知 granularity 按 auto；error 为 undefined 或 { code: 'too_many_segments', count }。

- auto 按 range.calendarDays：≤14 → day；≤31 → 14d；≤366 → month；≤1826 → quarter；>1826 → year。
- none：resolved='none'，segments=[]，segmentCount=0，无上限错误。
- 其他：按全局周期边界切分后与 [range.startSeconds, range.cutoffSeconds) 求交。14 天粒度用 CFPeriods.getPeriodRange(ts, '14d') 的周一锚定边界；day/month/quarter/year 用本地日历边界。分段不重叠、不遗漏、按时间升序，覆盖到 cutoff，不生成未来分段。
- 段数超过 366：segments=[]，segmentCount 为准确总数，error={ code:'too_many_segments', count }。
- segments 每项：{ key, startSeconds, endSeconds, startDate, endDate, fullStartSeconds, fullEndSeconds, fullStartDate, fullEndDate, isPartial }。key 格式：day:YYYY-MM-DD、14d:YYYY-MM-DD、month:YYYY-MM、quarter:YYYY-Qn、year:YYYY。startDate/endDate 是实际覆盖首尾本地日（含）；full* 是所在自然周期的完整边界；isPartial = 实际边界 != 完整边界。

### buildReportModel(input)

input = { handle, submissions, ratings, sessions, period, year, month, quarter, startDate, endDate, granularity, includeDetails, language, nowSeconds }。内部先 resolveRange、resolveGranularity；范围/段数错误抛出带 .code 的 Error（段数错误另带 .count）。返回纯数据模型：

~~~js
{
  language, handle, includeDetails,
  generatedAtSeconds, timezoneOffsetMinutes,   // 东为正，例如 +480
  range, granularity: { requested, resolved, segmentCount },
  snapshot: { submissionCount, ratingCount, latestSubmissionSeconds, latestRatingSeconds, pendingTotal, pendingPeriod },
  overview: { current, previous, allTime },     // previous 在 all 模式下为 null
  segments: [ { ...分段字段, stats: { validSubmissions, okSubmissions, acRate, firstAcCount, avgRating, avgAttempts, oneShotRate, contestCount, vpCount } } ],
  difficulty: { current, allTime },             // { ratedCount, unratedCount, bins: [{ key, count, percent }], meanRating, medianRating, maxRating }
  attempts: { current, allTime },               // { total, bins: [{ key, count, percent }] }
  speed: { total, validCount, bins },      // 本期首次 AC 的有效 relativeTimeSeconds；key: 0-10min, 10-30min, 30-60min, 1-2h, 2-4h, >4h
  verdicts: { total, rows: [{ code, label, count, percent }] },
  errorDiagnosis: { total, rows: [{ key, count, percent }] }, // key: test1_2, test3_10, test11_50, test50plus
  tags: [ { tag, periodFirstAc, periodOneShot, periodOneShotRate, periodAvgTries, periodFailedSubmissions, periodUnsolvedProblems, allTimeFirstAc, allTimeAvgTries } ],
  languages: [ { language, validSubmissions, acSubmissions, firstAcCount, avgFirstAcRating, oneShotRate, avgAttempts } ],
  habits: { timeOfDay: [{ key, count, percent }], weekdays: [{ key, count, percent }] },
  contests: {
    current, previous, allTime,                 // { totalContestCount, officialRatedCount, otherContestCount, vpCount, allSessionCount }
    sessions: [ { contestId, name, url, participantType, startSeconds, date, solvedCount, upsolvedCount, estimatedPerf, oldRating, newRating, ratingDelta, maxSolvedRating } ]
  },
  firstAcProblems: [ { problemKey, contestId, index, name, url, rating, tags, firstAcTimeSeconds, wrongBeforeAc, wrongInPeriod, relativeTimeSeconds, language } ],
  unsolvedProblems: [ { problemKey, contestId, index, name, url, rating, tags, failedInPeriod, lastAttemptTimeSeconds, lastVerdict, languages } ]
}
~~~

overview 每个窗口字段：{ validSubmissions, okSubmissions, acRate, pendingSubmissions, firstAcCount, ratedFirstAcCount, unratedFirstAcCount, avgRating, medianRating, maxRating, oneShotCount, oneShotRate, avgAttempts, medianEffectiveMinutes, effectiveTimeCount, activeDays, maxStreak, unsolvedCount, totalContestCount, officialRatedCount, otherContestCount, vpCount, ratingStart, ratingEnd, ratingChange }。

统一定义：
- 有效提交 = 带 problem、有限 creationTimeSeconds、verdict 非 TESTING/IN_QUEUE 且非缺失的提交；无题目信息的提交忽略。待判包含缺失 verdict、TESTING、IN_QUEUE，只单独计数；pendingPeriod 按本期窗口，pendingTotal 为传入提交中全部待判数。
- 首次 AC 以“截至各自 cutoff 的全部提交”调用 CFPeriods.buildSolvedRecords 判定；当前/上一期/全期分别用自己的 cutoff。窗口首次 AC = firstAcTimeSeconds 落在窗口 [start, cutoff)。wrongAttemptsBeforeAc 包含窗口前历史中的有效错误尝试。全期基线从最早活动到本期 cutoff。
- attempts = 1 + wrongAttemptsBeforeAc；1A = wrongAttemptsBeforeAc === 0；平均尝试 2 位小数，其余比率/均值/中位数 1 位小数。空均值用 null。AC 率 = OK 有效 / 有效 × 100，无有效为 0。
- wrongInPeriod = 本题在 [range.startSeconds, firstAcTimeSeconds) 内的有效非 OK 提交数。
- 本期尝试未解 = 在 [start, cutoff) 有有效提交且截至 cutoff 无任何 OK 的题目；上一期/全期同逻辑、各自 cutoff。待判不算有效提交；未来 AC 不改变历史“未解”。
- 活跃日/最长连续活跃日只用窗口内有效提交的本地日期；最长连续按本地日历日连续计算。
- 官方 Rating 只取 ratings 的 ratingUpdateTimeSeconds/newRating，不用模拟值。ratingStart = 最近 time < start；ratingEnd = 最近 time < cutoff；任一缺失 ratingChange=null。全期窗口起点为最早活动日。
- 官方 rated = 非 Gym 且 isRatedOfficial；VP = 非 Gym 且 participantType === 'VIRTUAL'；其它正式比赛 = 非 Gym、非 VP、非官方 rated；totalContestCount = officialRatedCount + otherContestCount；allSessionCount = totalContestCount + vpCount。session 以 startTimeSeconds 落在窗口过滤；OUT_OF_COMPETITION 归入其它正式比赛。
- 难度桶：<1200、1200-1399、1400-1599、1600-1799、1800-1999、2000-2199、2200-2399、>=2400；无 rating 单列；占比分母为已定级首次 AC 数。尝试桶：1、2、3-5、>5；占比分母为首次 AC 总数。
- 解题速度有效值：relativeTimeSeconds 有限、>=0 且 <2147483647；边界沿用现有页面：<=10、<=30、<=60、<=120、<=240 分钟、>240。无效值不计入。
- Verdict 展示映射：OK→AC、WRONG_ANSWER→WA、TIME_LIMIT_EXCEEDED→TLE、MEMORY_LIMIT_EXCEEDED→MLE、COMPILATION_ERROR→CE、RUNTIME_ERROR→RE、PASSED_PRETESTS→PRETEST，其它原样；百分比按本期有效提交。
- 错误诊断只取本期 WA/TLE，沿用 src/analytics.js 现有边界：passedTestCount <2 → test1_2、<10 → test3_10、<50 → test11_50、>=50 → test50plus；百分比按诊断总数（WA+TLE）。
- 标签行只含本期有任一活动（本期首次 AC / 本期失败提交 / 本期未解题）的标签。periodFailedSubmissions 按提交×标签计数；periodUnsolvedProblems 按未解题×标签计数；allTimeFirstAc/allTimeAvgTries 来自截至 cutoff 的全量首次 AC。排序：periodFirstAc 降、periodFailedSubmissions 降、tag 升序。无最小样本阈值；无样本平均尝试为 null。
- 语言行按本期有效提交的 programmingLanguage 分组（空字符串表示未知）；acSubmissions 为该语言 OK 数；首次 AC 相关列使用该题首次 AC 提交的语言；avgFirstAcRating 只对该语言已定级首次 AC 求均值；无首次 AC 时 oneShotRate=0、avgAttempts=null；排序有效提交数降、语言名升序。
- 时段为本地 4 小时桶（00-03、04-07、08-11、12-15、16-19、20-23，key 用 00-03 等）；星期为本地周一到周日（mon..sun）。按本期有效提交。
- 比赛明细：url = https://codeforces.com/contest/<contestId>；name 来自 session.contestName，缺失为 Contest <id>；estimatedPerf 缺失 null；ratingDelta 仅在 isRatedOfficial 且 oldRating/newRating 有限时给出；maxSolvedRating 缺失 null；sessions 为本期非 Gym session，按 startTimeSeconds / contestId 升序。Gym 不进入。
- 所有来自 Codeforces 的文本视为不可信；模型保留原值，渲染时转义。

### renderMarkdown(model, { translate }) 与 generateReport(options)

generateReport(options) 的 options = buildReportModel 的输入 + translate。返回 { markdown, filename, summary }：

~~~js
summary = {
  granularity, requestedGranularity, segmentCount,
  firstAcCount, unsolvedCount, contestCount, vpCount,
  bytes, kb,
  range: { startDate, endDate, cutoffDate }
}
~~~

- bytes = TextEncoder().encode(markdown).length；kb = round(bytes/1024, 1)；contestCount 为 summary 中 totalContestCount。
- filename = cf-data-export-<handle>-<startDate>_<endDate>.md；handle 只保留 [A-Za-z0-9._-]，其他字符替换为 _，空串用 user；日期取所选区间起止的本地日期；全部历史的结束日用所选区间结束日（今天），开始日用最早活动日，无活动用生成日。
- 章节顺序：标题/生成信息/提示词 → 口径与数据范围 → 能力概览（本期/上一期/全期）→ 周期数据统计（仅非 none；列：时段、有效提交、AC 率、首次 AC、平均难度、平均尝试次数、1A 率、比赛/VP）→ 难度与解题效率 → 失败与提交结果 → 标签表现 → 语言与习惯 → 比赛与 VP（含明细时附 session 表）→ includeDetails 时的两段 CSV（不含明细时完全省略比赛明细表与 CSV）。
- 口径与范围包含：所选区间、实际数据截止、粒度解析（自动 → 实际）、上一期、生成时区、数据快照（加载提交/rating 数、最新提交/rating 时间、本期与全量待判数）、不含代码/本机生成说明、待判排除、跨期首次 AC、错误诊断边界、标签合计说明、占比分母。
- 本期无有效提交时写明提示；分段仍输出零值。all 模式无上一期，概览上一期列显示无值并说明。
- 标签/语言/标签表列和 CSV 字段按模型；标签、verdict 代码、CSV 表头保持英文。
- Markdown 表格单元格转义 | 与换行；比赛名链接文本同样处理 [、] 与换行。
- 时间：日期 YYYY-MM-DD；时刻用带本地偏移的 ISO 8601（如 2026-12-19T20:00:00+08:00）；报告记录时区偏移。
- 报告语言跟随 UI；提示词要求：分析优势、薄弱标签、难度区间、失败模式、解题速度、语言与习惯、比赛/VP 表现，结合分期趋势；对照上一期与全期；说明样本量限制；区分证据与猜测；给出 3–5 条按优先级排序的具体建议；报告不含代码，不能推断代码级知识；用报告语言回答。
- 报告文案全部经注入的 translate 取得；模块不硬编码中文/英文文案（数字、英文标签/verdict 映射、CSV 表头、URL、日期与括号除外）。
- CSV：RFC 4180；字段含逗号/双引号时加引号并把双引号写成两个双引号；单行字段中的 CR/LF 先替换为空格；tags 用 ; 连接；languages 去重排序后用 ; 连接；无 rating/relativeTimeSeconds 留空；无 contestId 时 url 留空；CSV 围栏长度 = max(3, 内容中最长连续反引号数 + 1)，info string 为 csv。首 AC 表头：problem_key, contest_id, index, name, url, rating, tags, first_ac_at, wrong_before_ac, wrong_in_period, relative_time_seconds, language；未解表头：problem_key, contest_id, index, name, url, rating, tags, failed_in_period, last_attempt_at, last_verdict, languages。零行时也输出只有表头的数据块。首次 AC 行按 firstAcTimeSeconds / problemKey 升序；未解行按 failedInPeriod 降、lastAttemptTimeSeconds 降。

### i18n 约定

- src/i18n.js 的 en/zh 键集合完全一致（tests/i18n.test.mjs 强制）；复用现有 typeContestant/typeOutOfCompetition/typeVirtual/typePractice/typeOther、gran14d/granMonth/granQuarter；新增 granAuto/granNone/granDay/granYear。
- 新增 UI 键前缀 de*：按钮/弹窗标题/说明、时期与粒度选项、年份/月份/季度/自定义日期标签、包含明细、预览标签（区间/粒度/分段/首次 AC/未解/比赛 VP/大小）、复制/下载/关闭/已复制/失败、全部错误码文案、没有可导出的提交数据。
- 新增报告键前缀 deReport*、deMetric*、deSeg*、deDifficulty*、deAttempt*、deSpeed*、deVerdict*、deError*、deTag*、deLang*、deHabit*、deContest*、deCsv*、deAiPrompt、deWeekdayMon..Sun 等，覆盖所有渲染文本（标题、提示词、章节、表头、指标名、桶名、说明、无值/部分/空状态）。参数用现有 {n}/{count}/{name} 插值风格。
- 不得破坏 i18n 现有行为：granularityLabel('anything','zh') 仍返回 granMonth。

---

## 任务 0：记录已批准的设计与计划

**Files:** 修改 docs/superpowers/specs/2026-12-19-study-data-export-design.md 第 4 行为“状态：已批准（2026-12-19）”；新增 docs/superpowers/plans/2026-12-19-study-data-export.md。

**Steps:** 改状态；git add spec 与 plan；本地提交 docs: 添加学习数据导出设计与实施计划。

---

## 任务 1：时期解析与日历上下文

**Files:** 新增 src/data-export.js（UMD 头、常量、本地日期工具、getCalendarContext、resolveRange；后续任务扩展）；新增 tests/data-export.test.mjs。

**Interfaces:** 实现契约中的 PERIODS、GRANULARITY_OPTIONS、SEGMENT_LIMIT、getCalendarContext、resolveRange；module.exports = api 且 root.CFDataExport = api。Node 下通过 require('./periods.js') 取 CFPeriods，浏览器取 root.CFPeriods。

**TDD steps:**
1. 写 tests/data-export.test.mjs，覆盖：模块可 require 与常量导出；固定 nowSeconds = new Date(2026, 11, 19, 20, 0, 0).getTime()/1000 时 last7/14/30/60/90 的 start/end/cutoff/startDate/endDate/cutoffDate/calendarDays/isPartial/previous；2026-11 完整月、2026-12 当前月、2026-Q3/Q4、2025/2026 年份及跨年上一期（2026-01、2026-Q1、2026）；自定义 2026-12-01..2026-12-10 与上一期 2026-11-21..2026-11-30、结束于今天时 cutoff=now+1；全部历史的提交/rating 最早活动、无活动回退与 previous=null、end=generatedAt+1；错误：当前 2026-12 时 2027-01/2027-Q1/2027 为 future_period 而 2026-12 合法，非法月/季、自定义缺失/非法日期 2026-02-30/倒置/晚于今天、未知 period；getCalendarContext 的 today/currentYear/currentMonth/currentQuarter/earliestYear（仅 rating、无活动回退）。日期用本地构造，不依赖 86400。
2. 运行 node --test tests/data-export.test.mjs 确认 RED。
3. 实现。日期解析需验证年月日回读一致；区间用本地 Date(y,m,d)；上一期按自然周期或等长日历日；cutoff=min(end, floor(now)+1)。
4. 目标测试与全套 node --test tests/*.test.mjs 通过。
5. 提交 feat: 解析学习数据导出的时期范围。

---

## 任务 2：粒度解析与分段

**Files:** 修改 src/data-export.js（resolveGranularity 与分段构造/计数）；修改 tests/data-export.test.mjs。

**Interfaces:** resolveGranularity(range, granularity) 按契约返回；内部可拆 resolveAutoGranularity/buildSegments/countSegments。

**TDD steps:**
1. 追加测试：auto 边界 calendarDays 14/15、31/32、366/367、1826/1827 → day/14d/month/quarter/year；none 为 0 段无 error；显式 day/14d/month/quarter/year；未知粒度按 auto；day 粒度 last7 当前时 7 段、首段起=start、末段终=cutoff、相邻相接、日期正确、末段 partial；14 天与 periods.getPeriodRange(ts,'14d') 对齐（可测 2026-12-09..2026-12-19 跨周中区间）；month/quarter/year 跨多个自然周期（含跨年）分段，完整段不 partial，首尾被 range 或 cutoff 截断的段 partial 且起止实际；自定义 historical 区间的 month 粒度首段/末段截断；空活动范围仍全量分段；367 天 day 粒度 segmentCount=367、error={code:'too_many_segments',count:367}、segments=[]；366 天恰好通过；none 不受上限影响。
2. 运行并确认 RED。
3. 实现：自动映射按 calendarDays；day 用本地逐日推进；14d 用 periods.getPeriodRange 的自然边界；month/quarter 用 periods.getPeriodRange；year 用本地 1 月 1 日；每个自然周期与 [start, cutoff) 求交；生成前算准确段数，超 366 立即返回错误；循环必须推进到下一自然周期以避免 DST/月末死循环。
4. 目标测试与全套通过。
5. 提交 feat: 实现学习数据导出的分段粒度。

---

## 任务 3：报告模型之一——核心指标、跨期首次 AC 与对照窗口

**Files:** 修改 src/data-export.js（输入归一化、首次 AC、窗口统计、buildReportModel 骨架）；修改 tests/data-export.test.mjs。

**Interfaces:** buildReportModel 先支持 range/granularity/snapshot/overview/segments/firstAcProblems/unsolvedProblems，并保留后续任务要填的空结构；错误按契约抛出。内部自动更新 previous（all 为 null）与 allTime 基线。

**TDD steps:**
1. 用固定夹具（本地时间构造，nowSeconds=2026-12-19 20:00），选自定义区间 2026-12-01..2026-12-10（cutoff=2026-12-11 00:00）：
   - 题目 A：窗口前失败 + 窗口内失败 + 窗口内首次 AC + AC 后失败；B：窗口内首次 AC；C：窗口前已 AC、窗口内又失败；D：窗口内失败、pending、截止后未来 AC；E：窗口内 WA/TLE、pending、截止后未来 AC；F：窗口内仅 pending；另加无题目信息提交。
   - 断言 range/previous（上一期 2026-11-21..2026-11-30，cutoff 2026-12-01）正确；firstAcProblems 只含 A、B 且 wrongBeforeAc/wrongInPeriod/language 正确；unsolvedProblems 只含 D、E，failedInPeriod 排除 pending，last_verdict 取最后有效提交，未来 AC 不影响；F 不出现；pendingPeriod、snapshot 正确。
   - overview.current：有效/OK/AC 率（排除 pending、缺失 verdict、无题目）、首次 AC/已定级/未定级、难度均值/中位/最大、1A 数/率、平均尝试（含历史失败）、有效用时中位（仅有效 relativeTime）、活跃日/最长连续活跃日、unsolvedCount、rating 起止/变化（截止后 rating 不计）、比赛计数。
   - overview.previous：上一期首次 AC（C）、未解（A 在 cutoff 2026-12-01 时尚未 AC 仍算未解）、AC 率、活跃日、rating 起止、比赛计数按自己的窗口与 cutoff。
   - overview.allTime：最早活动到本期 cutoff；窗口前已 AC 的 C 计入首次 AC；截止后才 AC 的 D/E 不计入。
   - 边界：时间恰好等于 cutoff 的提交排除，等于 start 的包含；同题后续 AC/失败不改变首次 AC 与错误数。
   - 分段不变量（day）：各段 validSubmissions 之和=本期有效提交数，firstAcCount 之和=本期首次 AC 数；段内首次 AC 看全局首次 AC 是否落在段内；零活动日段存在。
   - 范围/粒度错误抛 err.code，段数超限带 count。
2. 确认 RED。
3. 实现：归一化输入；按 cutoff 计算 buildSolvedRecords；窗口统计内部函数供 current/previous/allTime/segments 复用；全期起点为最早活动日 00:00；firstAcProblems 的语言通过按时间/id 遍历截至 cutoff 的提交记录每题第一条 OK 的 programmingLanguage；wrongInPeriod 用窗口内首 AC 前有效非 OK 计数；unsolvedProblems 从窗口有效提交归并并只保留截至 cutoff 无 OK 的题（元数据取最近提交的 problem，标签等非空合并）；比赛计数用非 Gym 且 startTimeSeconds 在窗口的 session；舍入与空分母按契约。
4. 目标测试与全套通过。
5. 提交 feat: 构建学习数据导出的核心指标。

---

## 任务 4：报告模型之二——分布、标签、语言、习惯与比赛明细

**Files:** 修改 src/data-export.js；修改 tests/data-export.test.mjs。

**Interfaces:** 填满 difficulty/attempts/speed/verdicts/errorDiagnosis/tags/languages/habits/contests.sessions；完成 contests.current/previous/allTime 与明细排序；不改变任务 3 语义。

**TDD steps:**
1. 在任务 3 夹具上追加断言：
   - 难度分布：本期 A=1200（1200-1399）、B=1800（1800-1999）各 1/50%；全期加 C=1400（1400-1599）各 1/33.3%；无 rating 的首 AC 单列 unratedCount；分母为已定级数。
   - 尝试分布：本期 1 次（B）、3–5 次（A）各 1/50%；全期 1 次（B、C）2/66.7%、3–5 次（A）1/33.3%；用历史错误数。
   - 速度：A=60 分钟→30-60min，B=10 分钟→0-10min；-1、2147483647、缺失不计入 validCount；total 为首次 AC 总数，validCount 为有效值覆盖题数并与桶和一致。
   - Verdict：本期 OK 3/WA 5/TLE 1（按夹具精确值），映射 AC/WA/TLE，百分比和 100；待判不入；PASSED_PRETESTS→PRETEST、未知 verdict 原样。
   - 错误诊断：只统计本期 WA/TLE，按 <2/<10/<50/>=50 归入 test1_2/test3_10/test11_50/test50plus；断言 passedTestCount 为 0/1/2/9/10/49/50/100 的归属与百分比分母。
   - 标签：dp/math/graphs/implementation 行的各字段精确值；AC 后失败计入 periodFailedSubmissions；C 的窗口前已解失败只计失败不计本期首次 AC；E 未解计入 dp；排序按 periodFirstAc 降、periodFailedSubmissions 降、tag 升；无首 AC 的 periodAvgTries=null；单题标签也出现。
   - 语言：C++/Python/空白语言三行；各字段精确值；首次 AC 相关列按首次 AC 提交语言；空语言保留、渲染显示 Unknown；排序有效提交数降、语言名升序。
   - 时段：6 桶计数/百分比和=本期有效提交；星期 7 桶以周一为起点，和相同；用夹具验证具体桶。
   - 比赛/VP：本期非 Gym session 官方 rated=2、其它=1、VP=1、totalContestCount=3；Gym 与窗口外排除；上一期与全期各按自己窗口；contests.sessions 只含本期非 Gym 且按时间/contestId 升序，字段/URL/type/estimatedPerf/old→new/ratingDelta/maxSolvedRating 正确，缺失为 null。
2. 确认 RED。
3. 实现各分布与聚合；文本原样保存；错误诊断与速度边界沿用现有页面；session 明细过滤并排序；不改变任务 3 的汇总与分段。
4. 目标测试与全套通过。
5. 提交 feat: 补全学习数据导出的分布与维度。

---

## 任务 5：Markdown 渲染、CSV、文件名与报告 i18n

**Files:** 修改 src/data-export.js（格式化、CSV、renderMarkdown、generateReport、summary）；修改 src/i18n.js（granAuto/granNone/granDay/granYear 与全部报告 de* 键，en/zh 同步）；修改 tests/data-export.test.mjs。

**Interfaces:** 实现 renderMarkdown(model,{translate}) 与 generateReport(options)，summary 按契约；filename 遵守 handle 清洗与 startDate/endDate；CSV 表头/标签/verdict 不翻译。

**TDD steps:**
1. 先补报告 i18n 最小键集（保持 tests/i18n.test.mjs 通过），追加：
   - generateReport 在 zh/en 下输出完整 Markdown：标题、生成信息、提示词、口径/范围、能力概览、周期数据统计、难度与效率、失败与结果、标签表现、语言与习惯、比赛/VP、两段 CSV；断言关键中英文标题、提示词要点（样本量、上一期/全期、3–5 条、不含代码/不能推断代码级知识等）、summary 字段与 bytes/kb/range；bytes 与 TextEncoder 长度一致。
   - includeDetails=false 时无比赛明细表与 CSV 块；none 时无分段表；零活动区间有明确提示且分段零值；all 模式无上一期、概览显示无值/说明。
   - 分段标签：完整月 2026-11、完整季度 2026-Q4、完整年 2026、完整 14 天起止；部分段实际起止加“部分”/partial。
   - CSV：用含 A|B, "C" 与换行、连续反引号的题目名/比赛名测试 Markdown 表格转义与 RFC 4180；CSV 围栏长度大于内容最长反引号串；表头精确；首次 AC 行与未解行字段/排序正确；tags/languages 以 ; 连接、languages 去重排序；无 rating/relativeTimeSeconds 留空；无 contestId URL 留空；零行仍输出表头。
   - 文件名：cf-data-export-<handle>-<startDate>_<endDate>.md；handle 的 /、:、空格等替换为 _；空 handle→user；当前月用所选月末（如 2026-12-31），数据截止日仍在报告内说明；历史月用月末；全部历史用最早活动日与今天（所选区间结束日），无活动用生成日。
   - 双语：zh/en 文案来自 i18n；标签、verdict、CSV 表头不翻译；model.language 一致；报告模块静态无 document/fetch/chrome/ensureCatalogData（允许 TextEncoder）。
2. 确认 RED。
3. 实现：统一单元格转义、数值格式（无值用 —；百分比/均值/中位 1 位、平均尝试 2 位）、本地 ISO 时间含偏移与时区标签；分章节输出；概览三列；提示词本地化；口径说明（待判排除、跨期首次 AC、标签合计说明、错误诊断边界、占比分母、MLE 预估值）；CSV 与动态围栏；generateReport 传播 .code/.count，计算 summary 与 TextEncoder 字节数；i18n en/zh 所有键同步补全，复用现有类型/粒度键。
4. 目标测试、i18n 测试与全套通过。
5. 提交 feat: 渲染学习数据导出 Markdown 与 CSV。

---

## 任务 6：页头按钮、导出弹窗与内容脚本接线

**Files:**
- manifest.json：content_scripts[0].js 在 src/widget-previews.js 与 content.js 之间加入 src/data-export.js。
- dev/widget-gallery.html：在 ../src/widget-previews.js 之后、gallery-flag.js 之前加入 ../src/data-export.js。
- content.js：顶部解构 CFDataExport 需要的函数；在 cf-share-btn 后新增 cf-data-export-btn（文案 t('deBtn')，title t('deBtnTitle')，点击 openDataExportModal）；applyWrapperTheme 的按钮数组加入 ['cf-data-export-btn','deBtn']；setControlsDisabled 数组加入 cf-data-export-btn；新增 openDataExportModal/closeDataExportModal 及预览/复制/下载/日期选项 helper；不改 exportDashboardImage。
- src/i18n.js：加入任务 5 未加入的 UI de* 键（en/zh 同步）。
- tests/chart-catalog.test.mjs：manifest 顺序加 src/data-export.js。
- tests/gallery.test.mjs：gallery 顺序加 ../src/data-export.js。
- tests/release.test.mjs：currentFiles 加 src/data-export.js。
- tests/data-export.test.mjs（或新建 tests/data-export-ui.test.mjs，若新建同步 README 测试列表/计数）。

**UI 行为：**
- 弹窗 overlay id cf-data-export-modal；dialog 容器 role="dialog"、aria-modal="true"；沿用 getTheme() 内联样式 token，不新增样式文件。默认近 90 天、粒度自动、包含明细勾选；不记忆选择。
- 时期：近 7/14/30/60/90 天、按月份、按季度、按年份、全部历史、自定义。月/季/年显示年份下拉（最早有效数据年..当前年）与月/季下拉；当前年的未来月/季不出现在选项，切年钳制；自定义两个 input[type=date]，默认近 90 天日期，max 为今天。
- 粒度：自动/不分组/按天/按 14 天/按月/按季度/按年；输入变化重新生成预览。预览用 generateReport 的 summary：所选区间、解析后粒度（自动时显示“自动 → 实际粒度”）、分段数、本期首次 AC 题数、尝试未解题数、比赛/VP 场数、约 KB；错误/无数据提示。超过 366 段显示准确段数并禁用复制/下载；自定义日期错误行内并禁用。
- 打开时若有数据调用 rebuildContestSessions()，再用最新的 currentSubmissions/currentRatings/contestSessions/currentHandle；不调用 ensureCatalogData，不联网。
- 复制/下载按点击时最新选择重新生成。复制用 navigator.clipboard.writeText，不可用时 textarea + document.execCommand('copy') 回退，成功短暂状态，失败行内。下载用 CFDownload.downloadBlob(new Blob([markdown],{type:'text/markdown;charset=utf-8'}),filename)。
- 关闭：关闭按钮、遮罩、Esc；关闭移除 keydown 监听与定时器。无提交数据时复制/下载禁用并显示“没有可导出的提交数据”。
- 加载期间由 setControlsDisabled 禁用；主题/语言切换时按钮文案随 applyWrapperTheme 刷新；不改变现有分享/设置按钮。错误码映射覆盖全部 resolveRange codes 与 too_many_segments。

**TDD steps:**
1. 写静态断言测试（RED）：manifest/gallery 顺序出现 data-export；content.js 含 cf-data-export-btn、cf-data-export-modal、dialog/aria-modal 写法、navigator.clipboard.writeText、execCommand('copy')、CFDownload.downloadBlob、generateReport、rebuildContestSessions、setControlsDisabled 列表含导出按钮、applyWrapperTheme 含导出按钮、exportDashboardImage 仍保留原下载；UI i18n 键 en/zh 同时存在。运行确认失败。
2. 实现 manifest/gallery、i18n UI 键与 content.js 接线。生成逻辑集中在 openDataExportModal 内部，避免全局状态污染；复用 makeHeaderButton 与现有 modal token。
3. 目标测试与全套通过。
4. Chrome 158 headless CDP 严格 smoke（临时 .smoke 脚本，不提交）：打开 dev/widget-gallery.html 等数据就绪；断言按钮存在且中文“导出数据”；点击打开 cf-data-export-modal 检查 dialog/aria、默认近 90 天/自动/含明细与预览；切换近 7/14/30/60/90、月（未来月不可选、切年钳制）、季、年、全部、自定义；切换自动/不分组/按天/按 14 天/按月/按季度/按年；验证日历日期/部分段/自动解析提示；测试自定义空/倒置/未来日期与 >366 段的禁用；切换明细开关验证预览计数/大小变化；关闭/遮罩/Esc 均关闭；复制（授权 clipboard 或页面内 stub 验证调用）与下载（CDP setDownloadBehavior 到临时目录）成功，文件存在、文件名与内容含“能力概览/周期数据统计/题目明细”；无 console error/warning。若 headless 权限受限，至少用页面内 stub 验证调用参数并单独用 CDP 验证真实下载；记录实际结果，不伪造。
5. 运行 node --test tests/*.test.mjs、node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js、npx --yes web-ext@10.10.0 lint --source-dir .（或等价 dist/extension），确认 0 errors/0 notices、warnings 不高于 19；git diff --check。
6. 提交 feat: 接入导出数据按钮与弹窗。若 smoke 发现问题，修复后重跑并合并进同一提交。

---

## 任务 7：README、最终校验与提交

**Files:** 修改 README.md（不改版本段/发布说明/AMO 元数据）：
- Features 增加“Study Data Export（学习数据导出）”条目：页头按钮、时期（近 7/14/30/60/90 天、月/季/年、全部历史、自定义）、粒度（自动/不分段/按天/按 14 天/按月/按季度/按年）、自动粒度规则、报告内容（概览/上一期/全期、分段统计、标签/语言/习惯、比赛/VP、题目与比赛明细，可选关闭明细）、本机生成不上传、不调用 AI、CSV 表头与标签英文。
- 在 Codeforces 使用步骤补充“点击页头‘导出数据’生成 Markdown，复制或下载后自行交给 AI”的说明。
- Project Structure 的 src/ 列表加 data-export.js 说明；Optional checks 的测试覆盖叙述加新测试文件，更新当前测试总数（以实际为准）；web-ext lint 警告数保持 19 则不改警告数。
- 建议不改 TODO.md，避免与发布记录混淆；若要改只记录功能完成，不触碰发布待办。

**Steps:**
1. README 改动；检查未误改 rc/发布/版本说明（只允许新增功能条目与结构/测试数）。
2. 运行全套：node --test tests/*.test.mjs；node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js；npx --yes web-ext@10.10.0 lint --source-dir .；git diff --check；git status --short。
3. 确认无 .smoke 文件进入提交；manifest 版本仍 1.2.0；无 tag/发布/推送。
4. 提交 docs: 补充学习数据导出说明。
5. 报告最终验证结果与新增测试数；不推送、不发布，等待用户另行授权。

---

## 验收清单

- [ ] tests/data-export.test.mjs 覆盖时期/上一期/全期、跨期首次 AC、待判、未来 AC、AC 率、尝试/1A、标签/语言/习惯、rating 起止、session 过滤、自动/显式粒度、14 天、分段不变量、部分段、零活动、>366、CSV、文件名、Markdown（明细开关、none、all、en/zh）。
- [ ] 报告渲染只经注入的 translate 取文案；en/zh 键集一致；CSV 表头/标签/verdict 英文。
- [ ] manifest.json、dev/widget-gallery.html 加载顺序与 tests/chart-catalog.test.mjs、tests/gallery.test.mjs、tests/release.test.mjs 一致。
- [ ] 页头“导出数据”按钮、弹窗、预览、错误禁用、复制/下载、Esc/遮罩/关闭、主题与语言同步、加载禁用均实现，Chrome smoke 通过。
- [ ] 全套 node --test tests/*.test.mjs 通过；node --check 通过；web-ext lint 0 errors/0 notices、warnings 不高于 19；git diff --check 通过。
- [ ] manifest.json 版本仍 1.2.0；无 tag、无发布、无推送；.smoke 未提交。
