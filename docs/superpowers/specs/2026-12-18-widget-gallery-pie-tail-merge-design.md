# 离线控件测试页与饼图尾部合并设计

## 背景

用户需求（m02356）：“能不能出个测试页面测试所有控件。我之前开了饼状图的时候发现合并的余项有点多了，我希望合并的余项占一点点，只要把最密的部分合并就行了。”

当时共有 33 个独立控件，单页仪表盘默认只显示 7 个；真实页面上逐个从控件库添加并检查全部控件成本高，需要可重复的离线验收页面。饼图原实现固定保留前 8 个切片后把整个尾部合并为 Other，某些分布（例如难度分布）中 Other 可占总量的一半以上，视觉上余项过大。

## 目标

- 提供无需网络、扩展安装或 Codeforces 账号的离线测试页面，一次渲染全部 33 个控件，并可打开控件库检查全部预览。
- 饼图保留最大的前 8 个切片，仅从最小尾部累计合并，使 Other 始终不超过总量 5%；不足两个尾部切片可行时不强行合并。
- 保持现有控件 id、宽度预设、持久化结构、默认 7 项布局与导出逻辑不变。

## 设计

### 离线控件测试页

- `dev/widget-gallery.html` 是独立静态页面，按 `manifest.json` 相同的顺序加载 `lib/`、`src/` 与 `content.js`，并额外加载 `dev/gallery-flag.js`、`gallery-data.js`、`gallery.js`；页面只含最简零圆角样式，无内联脚本。
- `gallery-flag.js` 设置 `globalThis.__CF_WIDGET_GALLERY__ = true`。`content.js` 尾部检测该标记后暴露 `CFWidgetGallery` 并提前返回，不执行真实初始化和网络/IndexedDB 访问：
  - `mount(data)`：用 `CFGalleryData` 数据写入 `currentHandle`、`currentSubmissions`、`currentAnalytics`、`currentRatings`、`catalogState.problemsByContest/contestsById`，重置筛选并渲染全部 33 个控件（宽度取各自 `defaultWidth`）。
  - `showAll()`：切到全部控件布局并重绘。
  - `resetLayout()`：切回默认 7 控件布局并重绘。
- `dev/gallery-data.js` 生成确定性合成数据：8 场常规比赛（id 2001–2008）与 1 场虚拟赛（7001），8 条 rating，408 条常规已解记录及 2 条参赛类型/虚拟附加记录，最终 919 条提交、410 道已解；16 个难度桶、14 个标签、5 种语言、4 类参赛类型、4 档尝试次数、6 档解题耗时、4 档错误测试分布，并含未解决题、练习提交、额外 verdict 与重复 AC。
- `dev/gallery.js` 自动挂载并输出状态（`全部控件 · 已渲染 33 / 33 个控件 · 410 道已解题目 · 919 条提交`），暴露 `CFGalleryTest`，顶部按钮调用显示全部/恢复默认；就绪后在 `body` 写 `data-gallery-ready` 与控件数量。

### 饼图尾部合并

- 新增 UMD 模块 `src/pie-merge.js`，导出全局 `CFPieMerge`（测试环境走 CommonJS），包含 `PIE_TOP_N = 8`、`OTHER_SHARE_LIMIT = 0.05` 与 `mergeEntries(entries, options)`。
- `mergeEntries` 归一化并过滤非正值、按值降序排序；不超过 8 项时原样返回。否则保留前 8 项，尾部按值升序逐个累计，最多合并 k 项，使 `(尾部前 k 小之和) / 总值 <= 0.05`；一旦加入下一项超限即停止。可行 k < 2 时返回排序后的全部切片，不生成 Other。
- 若尾部每项都带数值 `solved` 与 `tries`（弱点饼图），Other 的 `value` 为 `sum(tries) / sum(solved)`，并携带 `solved`、`tries`；否则为尾部合并值的和。Other 位于最后，带 `isOther: true`、`mergedCount`，标签由 `options.otherLabel` 提供（默认 `Other`）。
- `content.js` 引入 `CFPieMerge`，`mergePieEntries(entries)` 仅作为包装调用 `mergeEntries(entries, { otherLabel: t('otherSlices') })`；`renderPieBody`、图例与 tooltip 的 `isOther`/`mergedCount` 逻辑保持不变。
- `manifest.json` 在 `src/contest.js` 与 `content.js` 之间加入 `src/pie-merge.js`，测试中的脚本顺序同步更新。

## 兼容与验证

- 旧布局迁移、宽度预设、布局持久化、控件库预览与导出逻辑不变；控件总数仍为 33（默认 7）。
- 自动化：新增 `tests/pie-merge.test.mjs` 覆盖短列表、最小尾部限额、可行合并少于 2、单尾部、加权 Other 与自定义标签；新增 `tests/gallery.test.mjs` 覆盖页面脚本顺序、gallery 模式钩子、合成数据对全部 33 个控件的覆盖；`tests/chart-catalog.test.mjs` 与 `tests/theme.test.mjs` 同步更新。`node --test tests/*.test.mjs` 83/83 通过。
- Chrome 158.0.8127.108 strict smoke 22/22 通过：初始 33 张卡片、32 个 canvas、14 个未解决题标签；默认/全部布局切换；控件库 1120×840、33 张预览卡/32 个预览 canvas、全部显示“已在仪表盘”；难度饼图为 16 个输入桶 → 14 片、Other=13/410=3.17%；标签饼图因最小尾部超 5% 不生成 Other；无控制台错误/warning、异常或 dialog。
- 验证局限：仅 Chrome strict smoke 与 Node 自动化；Firefox 及真实 Edge 回归待补。未创建新 tag 或发布。
