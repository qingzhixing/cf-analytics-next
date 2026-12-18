# Rating 与表现时间轴悬浮与饼图 Other 图例明细实施计划

> 用户需求（m02682）：“rating 与表现分也需要悬浮信息显示。合并成其他的项右侧需要在其他后面展开列出来，右侧有空间展示”

## 步骤

1. 先写失败测试：`tests/pie-merge.test.mjs` 要求 Other 带 `mergedEntries`（普通与加权）；`tests/theme.test.mjs` 要求 Other 子行容器/属性/缩进样式与时间轴 `trigger: 'axis'`、最近场次选择；运行聚焦测试确认 RED。
2. 实现 `src/pie-merge.js` 保留 `mergedEntries`；在 `content.js` 的 `renderPieBody` 中追加 Other 子行；把 `drawContestTrajectoryChart` 的 tooltip 改为 axis 触发并按横轴最近场次查找。
3. `node --check` 与聚焦测试转 GREEN；运行全量测试。
4. 编写 `.smoke/hover-smoke.cjs`：在离线测试页校验难度/判定饼图 Other 子项、滚动可达性、子项合计与字号，校验时间轴 axis tooltip 在仅模拟 VP 点与官方场次上的内容；截图检查饼图与 tooltip 悬浮层。
5. 清理 smoke 临时文件；运行全量 `node --test`、语法、`web-ext lint`、`git diff --check`；更新 README、TODO、`docs/firefox-adaptation.md` 并创建设计/计划文档，本地提交（不发布、不推送）。

## 验收

- 悬停 `Rating 与单场表现` 时间轴任意位置（包括仅有模拟 Rating 的虚拟赛点）可显示最近场次的评分/表现详情。
- 所有带 Other 的饼图在右侧图例 Other 后展开被合并切片，排序、数值与格式正确，图例滚动到底可完整查看。
- 既有目录、布局、导出、控件库均不回归；自动化测试、lint 与 Chrome smoke 通过。
