# Rating 与表现时间轴悬浮与饼图 Other 图例明细设计

## 背景

用户需求（m02682）：“rating 与表现分也需要悬浮信息显示。合并成其他的项右侧需要在其他后面展开列出来，右侧有空间展示”

当时 `contestTrajectory`（英文 Rating & Performance，中文“Rating 与单场表现”）的 tooltip 使用 `trigger: 'item'`，只有把指针精确移到散点/圆点上才出现；Simulated Rating 折线因 `symbol: 'none'` 没有命中点，虚拟赛点难以查看。饼图把尾部切片合并为 Other 后只显示汇总值和数量，右侧图例中看不出 Other 由哪些项组成。

## 目标

- 悬停时间轴任意位置即可显示该横轴最近场次的评分与表现详情，包括仅模拟的 VP 点。
- 在任何生成 Other 的饼图中，右侧图例的 Other 行后列出被合并的原始切片，保持降序、缩进、次要文字层级和原数值格式。
- 不改变控件目录、布局持久化、图表工具、导出逻辑，不引入新依赖。

## 设计

### 时间轴轴触发

- `drawContestTrajectoryChart` 的 tooltip 改为 `trigger: 'axis'`，轴指示线使用 `tokens.axisPointer`。
- formatter 将单对象/数组统一为列表，读取 `Number(list[0].axisValue)`；遍历参数用 `data.value[0]` 与轴值的距离选出最近场次，经 `sessionById.get(data.sessionId)` 解析后展示既有行（比赛名、日期与参赛类型、官方 Rating 变化、估算表现、模拟 Rating、名次、Session Replay）。没有可用场次的参数会被忽略。
- 既有 series、图例、点击回放抽屉与 Contest/VP/All 模式不变。

### 饼图 Other 明细

- `src/pie-merge.js` 构造 Other 时保留按值降序排列的 `mergedEntries`（归一化后的 label/value 项；加权模式仍保留 `solved`/`tries` 与 tries/solved 的 `value`）。
- `content.js` 的 `renderPieBody` 在 `legendList.appendChild(row)` 后检查 `entry.isOther && Array.isArray(entry.mergedEntries) && entry.mergedEntries.length > 0`，追加 `cf-pie-legend-children` 容器（`data-cf-pie-other-items` 记录项数）：`display:flex` 纵向、`gap:3px`、`padding-left:19px`、`margin-top:-4px`。
- 每个子项行带 `data-cf-pie-other-item`，使用 `–` 前缀、`font-size:0.76em`、弱化色和紧凑行高；文本优先调用传入的 `options.legendFormatter(mergedEntry)`，否则 `label : value`。弱点饼图因此沿用 tries/solved 加权倍数格式。
- 该逻辑适用于难度、标签、弱点与全部分类饼图；无 Other 或旧数据缺少 `mergedEntries` 时不显示子项。图例容器继续沿用原有高度与内部滚动，不强制改变卡片高度。

## 兼容与验证

- Other 仍位于图例最后并保持 `isOther`/`mergedCount` 字段；不新增控件 id 或脚本；现有饼图、控件库预览与导出逻辑不变。
- 自动化（TDD）：实现前新增断言为 RED（22 通过 / 3 失败，Other 缺少 `mergedEntries` 且新主题断言失败）；实现后聚焦 25/25、全量 `node --test tests/*.test.mjs` 84/84 通过；`node --check` 覆盖 `content.js`、`popup.js`、`src/*.js`、`scripts/*.mjs`、`dev/*.js`；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108 strict smoke（直接打开离线测试页）18/18 通过：难度饼图 Other 为 13，子项 `800 : 6`、`2200 : 5`、`2400 : 2` 紧跟在 Other 后并合计 13，子项字号小于主行，滚动到底后可见；判定饼图同样展开 3 个 Other 子项；时间轴 tooltip 为 axis 触发，悬停仅模拟的 Virtual 场次显示 Unrated 官方 / 模拟 1538，悬停官方场次显示 `1530 → 1538`、估算表现 2549、模拟 1538 与名次 909；无控制台错误/warning、无异常、无 dialog。
- 验证局限：仅 Chrome strict smoke 与 Node 自动化；Firefox 及真实 Edge 回归待补。未创建新 tag 或发布。
