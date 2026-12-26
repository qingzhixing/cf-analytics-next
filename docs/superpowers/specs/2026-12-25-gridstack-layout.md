# GridStack 6 列自由网格布局

- 日期：2026-12-25
- 状态：已实现并进入候选 `v1.4.0-rc.7`（`manifest.json` 为 1.4.0；只发 GitHub prerelease，未提交商店）
- 相关实现：`src/layout-grid.js`、`src/layout-editor.js`、`content.js`、`src/export-stage.js`

## 背景

原来的仪表盘使用 flex 换行网格，布局编辑只有 HTML5 拖拽排序、宽度预设、隐藏与重置，并用 `src/row-heights.js` 做同行等高。拖动时无法自由换位或缩放宽高，也不能向任意网格位置放置卡片。

评估现成网格库后选择 **GridStack.js 14.1.1**（MIT，原生 JS，无运行时依赖，随包内置）：

- `lib/gridstack-all.min.js`（UMD 构建）
- `lib/gridstack.min.css`
- 许可证：`lib/gridstack-LICENSE.txt`
- 加载顺序：在 `lib/html2canvas.min.js` 之后、`src/layout-grid.js` 之前；`manifest.json`、`dev/widget-gallery.html`、`dev/store-demo.html` 保持一致。

后续按用户反馈移除了编辑条里的宽度预设，改为任意边缘/四角缩放，并让图表标签列宽随卡片宽度收缩、为过小的控件设最小尺寸；随后短暂加入的 320/480/640px 高度预设按钮也改为拖动时隐藏吸附，与宽度预设一致，编辑条只保留把手与隐藏。后续又按反馈把高度档位细化为 160–640px 每 40px 一档共 13 档，让初始高度与档位对齐，并加入拖动中图表实时重排、未解决题列表固定高度内滚动、SVG 加载环与难度趋势末标签右留白。后续又修复了标签/弱点横向条形图的滚动与编辑条布局，见「横向条形图滚动与编辑条」。rc.2 又按反馈移除全部横向条形图的 Show All 撑高并改为固定卡片滚动，同时把布局编辑改为完成/取消事务，见「横向条形图滚动与编辑条」「布局编辑」。rc.3 又关闭了缩小后的自动补齐（`mode: 'float'`、移除 `compact()`），并为相邻卡片加入可拖动共享分隔条，见「布局编辑」。rc.4 恢复向上补齐但改为保序重力（新增 `settleOrderedNodes()`），缩小或移走控件后下方卡片可上落但不能越过原本在上的卡片，见「布局编辑」「保序重力」。rc.5 又按反馈把共享分隔条从逐对调整为同一共享边界成组联动，见「布局编辑」。rc.6 又按反馈在拖动期间临时使用 GridStack `list` 模式重新打包其余卡片，避免向下拖动时在原位置留下并逐渐扩大的空白，松手仍切回 `float` 并执行保序重力，见「保序重力」。

## 布局模型

`cf_analytics_settings.widgetLayout` 的条目在原有 `{ id, width }` 上兼容扩展：

```js
{ id, width, x, y, w, h }
```

- `width` 保留 `third / half / twoThirds / full`，映射到 6 列网格的 `2 / 3 / 4 / 6` 列；它仅用于兼容旧设置与默认布局，界面不再提供宽度预设。
- `x / y` 为 0 起始的网格坐标，`w / h` 为列数和行数；只有数值字段会被持久化。
- 旧布局没有 `x / y` 时，`materialize()` 按原顺序做货架排布：逐行填满 6 列，同行取最大高度；已有显式坐标的布局保留坐标，缺少坐标的条目交给 GridStack 自动放置。
- `getLayoutSpecs()` 读取已有 `entry.h` 时先用 `snapHeightRows()` 吸附到最近预设，保证窗口初始高度与拖动档位一致；`materialize()` 本身仍保留显式 `x/y/w/h`。
- `materialize()` 与 `getLayoutNode()` 都用 `minSizeFor(spec)` 限制最小宽高，GridStack 节点也带 `minW / minH`，拖拽时不会缩到不可读。各控件最小尺寸：

| 控件（`spec.kind` / 特例） | 最小列 × 行 |
| --- | --- |
| `growth` | 3 × 14 |
| `contestAbility` | 3 × 16 |
| `contestTrajectory` | 3 × 14 |
| `cumulative` | 3 × 10 |
| `unsolved` | 2 × 8 |
| `tagsBar` / `weakness`（任意视图） | 2 × 12 |
| `categorical`（`view: vBar`） | 3 × 12 |
| `categorical`（其余视图） | 2 × 12 |
| `scatter` / `timeOfDay` / `langStats` | 3 × 12 |
| `rating` | 2 × 12 |
| 其它 / 未知 | 2 × 4 |

- 从网格回写时使用 `layoutFromNodes(nodes)`，按节点 id 更新原条目；`width` 仅在列数精确对应预设时改写，否则交给 `x / y / w / h` 表示。
- 存储键、旧版 `widgetLayout` 迁移与去重逻辑保持不变。

## 网格参数

`buildGridOptions(editing)`：

| 选项 | 值 |
| --- | --- |
| `column` | 6 |
| `cellHeight` | 20（px） |
| `margin` | 6（px） |
| `minRow` | 1 |
| `mode` | `float`（不启用 GridStack 内建重力；由 `settleOrderedNodes()` 在提交时执行保序重力；拖动期间临时切到 `list` 重新打包，松手切回） |
| `auto` / `animate` | `false` |
| `staticGrid` | `!editing` |
| `alwaysShowResizeHandle` | `true` |
| `resizable.handles` | `all`（n/e/s/w/ne/nw/se/sw） |
| `draggable.handle` / `handle` | `.grid-stack-item-content` |
| `removable` / `acceptWidgets` | `false` |

默认 `MIN_WIDTH = 2`、`MIN_HEIGHT = 4`；默认高度按 `rowsForHeight(px) = max(4, ceil((px + 12) / 20))` 换算。各控件未保存高度时的占位高度由 `getPlaceholderHeight(spec)` 决定：growth / contestTrajectory 520px（27 行）、cumulative 360px（19 行）、contestAbility 560px（29 行）、categorical 400px（21 行）、weakness / tagsBar 480px（25 行）、unsolved 200px（11 行）、默认 400px（21 行），均落在 13 档高度内。GridStack 在 `float` 模式下不自动上收或填补空位，仅在卡片实际重叠时将重叠的卡片推开；拖动期间临时切到 `list` 重新打包（见下节）；提交时由 `settleOrderedNodes()` 执行保序重力。卡片内容区四周各留 6px，因此视觉高度 = 节点高度 − 12px。

## 渲染与生命周期

- 仪表盘容器同时带 `.cf-widget-grid` 与 `.grid-stack`；`ensureDashboardGrid()` 初始化或切换 `staticGrid`，非编辑态与导出态均为静态。
- 每张卡片包装为 `.grid-stack-item.cf-grid-item > .grid-stack-item-content.cf-widget-card`，通过 `createGridCard()` 创建并由 `grid.makeWidget()` 接管；占位卡与真实卡使用同一结构。
- 抽屉与错误/加载提示移出仪表盘，分别进入 `#cf-dashboard-drawers` 与 `#cf-dashboard-notices`，不再混入网格子节点。
- `clearDashboard()` 先销毁图表与网格再清空；导出舞台在清理阶段调用 `destroyGridInScope()` 销毁网格。
- `resize` 触发 `handleGridResize()`：每次有效 resize 先用 `scheduleLiveChartResize(el)` 安排下一帧只重排当前卡片（`chartRegistry.resizeScope(el)`，详见下节）；随后按 `event.resizeDir` 只吸附被拖动的维度（e/w → 宽度 `[2, 3, 4, 6]`，n/s → 高度 `[9, 11, …, 33]`，即 160–640px 每 40px 一档），距离相同取较小档且不低于 `minSizeFor(spec)`；有变化时通过 `grid.update()` 实时更新，西/北侧用本次拖拽的 `_orig` 计算 `x = max(0, orig.x + orig.w − w)` / `y = max(0, orig.y + orig.h − h)` 以保持对侧边缘。
- `dragstop` 触发 `handleGridCommit(event, el)`：先把运行时模式切回 `float`，再通过 `gridWidgetIdFromEvent(event, el)` 固定被操作卡片并执行 `commitGridLayout()`（保序重力、回写布局、`chartRegistry.resizeAll()`、重算分隔条）；`persistWidgetLayout()` 在编辑态只更新内存、不写设置。
- `resizestop` 触发 `handleGridResizeStop(event, el)`：先执行 `handleGridCommit(event, el)` 固定被缩放卡片并整理布局，再通过 `setTimeout(0)` 延迟执行 `redrawChartCard(id)`。延迟一是等 GridStack 在回调返回后完成拖拽样式清理，避免重绘移除节点导致 `element.classList` 读取空引用；二是让 ECharts 按新宽高重算轴标签列宽与可见行数，仅 `resizeAll()` 无法改变写死的 `grid.left` 像素值；此外，回调开头会取消 `scheduleLiveChartResize()` 尚未执行的帧并清空目标，避免松手后的旧重排覆盖整卡重绘。
- `redrawChartCard(id)` 先记录旧节点的 `x/y/w/h`，销毁图表并用 `removeWidget()` 移除旧卡，再按新布局重绘；新卡生成后如处于编辑态会刷新编辑条，随后 `persistLayoutFromGrid()`、`resizeAll()` 与 `renderLayoutSplitters()`；不再调用 `compact()`。
- 卡片高度完全由网格节点决定：未解决题目、标签/弱点与分类横向条形图都不再自动撑高；“全部展开/收起”、`expandedCardHeight`、`setWidgetHeight`、`queueWidgetHeight`、`applyPendingWidgetHeights` 与 `tagsChartShowAll` / `weaknessChartShowAll` 设置均已移除。

## 响应式标签与可见行

标签类图表不再按视口宽度写死标签列宽，而是以图表宿主的实测宽度为准：

| `kind` | 最小 | 最大 | 占图表宽度比例 |
| --- | --- | --- | --- |
| `tagsBar` | 84px | 180px | 0.24 |
| `weakness` | 76px | 200px | 0.26 |
| `categorical` | 64px | 140px | 0.20 |

- `getLabelColumnWidth(kind, compact, chartWidth)` 在 `chartWidth > 0` 时返回 `round(clamp(chartWidth × ratio, min, max))`；拿不到宽度时退回旧逻辑（`compact` 取最大值的 60%，否则取最大值）。`getChartHostWidth(host)` 先读 `clientWidth`，再退回 `getBoundingClientRect().width`。
- `isNarrowChart(chartWidth)`：有效视口 < 800px 或图表宽 < 520px。窄卡减少右侧留白、使用更紧凑标签，并按 `visibleBarRows(host, maxRows, topPx) = max(3, min(maxRows, floor((height − topPx − 36 − 8) / 24)))` 计算可见条形数；该值同时决定滚动窗口的初始行数（`startValue: 0, endValue: rowLimit - 1`）与滑块显示。
- `tagsBar` / `weakness` 不再按视口截断候选条目，全部条目由 `visibleBarRows(host, 条目数, topPx)`（tags `topPx = 54`、weakness `topPx = 52`）按卡片高度决定初始可见行；`grid.left = labelWidth + 12`，`yAxis.axisLabel.width = labelWidth`，窄卡时 `grid.right` 分别缩到 44 / 76，数值轴刻度加 `hideOverlap`。弱点条末的“均次 · 已解题数”在窄卡省略已解题数。分类横向条形图同样按 `visibleBarRows(host, entries.length, 54)` 取窗口，`grid.right` 为窄卡 44 / 宽卡 78，以容纳右侧数值标签与滑条。
- `categorical` 的 `hBar` 使用实测标签列宽设置 `grid.left` 与 `yAxis.axisLabel.width`；`vBar` 继续通过 `CFChartEntries.categoricalVBarLabel()` 在 `compact` 时旋转/缩小标签。
- 横向条形图的 `dataZoom` 统一由 `buildBarRowDataZoom(rowLimit, tokens, { narrow })` 生成：纵向 `slider`（`right: narrow ? 2 : 6`、`top: 60`、`bottom: 12`、`width: 12`、`zoomLock: false`、`handleSize: '100%'`）与 `inside`（`zoomOnMouseWheel: false`、`moveOnMouseWheel: false`、`moveOnMouseMove: true`）共享 `startValue: 0` / `endValue: rowLimit - 1` 闭区间；滚轮由 `bindBarZoomWheel()` 平移整行，拖动滑块手柄由 ECharts 原生缩放改变可见行数。标签/弱点卡片固定 480px，分类横向条形图固定 400px，超出可见行时显示滑条。

## 加载、未解决与趋势图细节

- 加载占位：`createPlaceholder()` 用 SVG 圆环（32px，轨道 circle + 强调色弧段 circle，`pathLength="100"`、`stroke-dasharray="26 74"`），CSS 只负责 `cf-spin 1s linear infinite` 旋转；不使用 `border-radius` 或渐变，保持扁平约束。
- 未解决题目：`drawUnsolvedChart()` 在标题下放 `flex: 1 1 0; min-height: 0; overflow-y: auto` 滚动容器，题目链接按 `flex-wrap` 排列并 `align-content: flex-start`；不再自动撑高卡片，余量留在卡片底部，变矮时内部滚动。
- 实时预览：`handleGridResize()` 在每次有效 resize 事件调用 `scheduleLiveChartResize(el)`，用 rAF 合并到下一帧；帧回调只对 `chartRegistry.resizeScope(scope)` 内（`scope.contains(chart.getDom())`）的图表调用 `resize()`，逐个 try/catch，避免整页重算；`resizestop` 取消未执行帧并清空目标后再走持久化与延迟整卡重绘。
- 难度趋势：`drawGrowthChart()` 的 `grid.right` 改为 `hasAcRate ? 64 : 32`（原 58/16），为末尾日期标签预留半个标签宽度；x 轴 `axisLabel` 保持 `hideOverlap`。

## 横向条形图滚动与编辑条

- 标签、弱点与分类横向条形图：`dataZoom` 用 `startValue: 0, endValue: rowLimit - 1` 闭区间整数窗口代替百分比，slider 与 inside 均 `zoomLock: false`；inside 关闭 `zoomOnMouseWheel` / `moveOnMouseWheel`、保留 `moveOnMouseMove`，滚轮不再由 ECharts 平移，改由 `bindBarZoomWheel()`（`src/bar-zoom.js`）接管。
- `src/bar-zoom.js`：`WHEEL_STEP_PX = 120`，`normalizeWheelDelta(deltaY, deltaMode)` 把行/页模式换算为像素（×40 / ×400），`takeWheelSteps(accumulated, deltaPx)` 按整行取步，`shiftWindow(start, end, steps, totalRows)` 保持窗口行数不变、限制在 `0..totalRows - count`；方向反转时清空累加器，`ctrlKey` 放行浏览器缩放。每次变更用 `setOption({ dataZoom: ... }, { lazyUpdate: false })` 同步 slider 与 inside，所以滚轮平移时可见条数不再在 x 与 x+1 间跳动，拖滑块手柄则由 ECharts 原生缩放改变可见行数。
- 编辑条：`.cf-card-edit-bar` 去掉外框（无 border/background/padding），只保留左上拖拽把手与右上隐藏按钮，`justify-content: space-between`；隐藏按钮改为 `×`（`.cf-card-hide-btn`，24×24、透明底、hover 显示边框），`title` 与 `aria-label` 使用现有 `widgetHide` 文案；拖拽把手自带边框，不再与隐藏按钮共用一个容器。

## 布局编辑

- 编辑条只包含左上拖拽把手 `⋮⋮` 与右上角 `×` 隐藏按钮（无外框，两个按钮各自独立）；删除旧的 ↑↓ 按钮、宽度/高度预设按钮、HTML5 `draggable`、手工拖动调整卡片高度，以及 `setWidgetWidth` / `getWidthKeys` / `getWidthColumns` / `getWidgetHeightRows` / `setWidgetHeightPreset` 的 ctx 接线与 `widgetHeight` 文案。
- 拖动由 GridStack 原生拖拽完成；除按钮外的卡片主体都可拖动（GridStack 默认取消 input/textarea/button/select/option 的拖拽）。
- 缩放由 GridStack 的八向手柄完成（`.ui-resizable-handle` 的 n/e/s/w/ne/nw/se/sw）。样式去掉 GridStack 默认 SVG 箭头，改用 `--cf-accent` 细线与直角角标；非编辑态（`.grid-stack-static`）所有手柄隐藏。
- 尺寸预设隐藏在两处：`WIDTH_PRESETS = [2, 3, 4, 6]`（对应旧 1/3·1/2·2/3·整宽）与 `HEIGHT_PRESETS`（由 160–640px 每 40px 一档共 13 个像素档生成，行数沿用 `rowsForHeight(px)`，为 9/11/…/33；默认占位高度 200–560px 均落在档位内）。`snapToNearest()` 取最近档，平局取较小，候选均低于 `minSizeFor(spec)` 时取 `max(minimum, raw)`；`snapWidthColumns()` / `snapHeightRows()` 只在拖动缩放或 `getLayoutSpecs()` 读取初始 `entry.h` 时调用。卡片高度以网格节点 `h` 为准，编辑条不显示当前档位或预设文字。
- 布局编辑是事务式的：`setLayoutEditing(true)` 先把 `widgetLayout` 复制到 `layoutEditSnapshot`；拖动、缩放、隐藏、重置、从控件库添加或移除控件只改内存布局，`persistWidgetLayout()` 在 `layoutEditing` 为真且未传 `force` 时直接返回，`applySettings()` 在编辑期间不覆盖内存布局。
- 点击页头 `完成编辑` 调用 `setLayoutEditing(false)`：先 `persistLayoutFromGrid(grid)` 同步内存布局、切回非编辑态，再 `persistWidgetLayout(true)` 一次性写入设置；点击工具栏新增的 `#cf-layout-cancel`（`layoutCancel`：取消编辑 / Cancel editing）调用 `setLayoutEditing(false, { cancel: true })`，恢复快照后 `redrawCurrent()` 重绘并回到非编辑态。未确认或取消前保持编辑态；正常退出不整页重绘，取消会重绘恢复原布局。
- 相邻卡片共享分隔条：`collectGridCardEntries()` 读取可见真实卡片的网格节点与尺寸，`layoutSplitterGroups()` 在编辑态按轴向与边界坐标分桶：左右相邻条件为 `left.x + left.w === right.x` 且垂直像素重叠 ≥24px，上下相邻为 `top.y + top.h === bottom.y` 且水平重叠 ≥24px；桶内将相邻边按 id 建邻接表并求连通分量，得到同一共享边界的左侧/上侧卡片组与右侧/下侧卡片组。`.cf-split-layer` 用绝对定位覆盖仪表盘，每组生成约 10px 的 `.cf-splitter-x` / `.cf-splitter-y`（落在间隙的透明命中区，`::after` 用 `--cf-accent` 线，hover/active 高亮），`data-cf-split-first` / `data-cf-split-second` 用空格连接组内多个 id（单卡与旧值一致）；仅在编辑态渲染，加载进度、导出与清空时隐藏，编辑态窗口 resize 时重算。
- 拖动分隔条由 `beginLayoutSplitterDrag()` / `handleLayoutSplitterMove()` / `handleLayoutSplitterEnd()` 处理：保存组内所有卡片原始几何，按参考卡片的网格节点与像素矩形求列/行 pitch；组内可用偏移范围为 `minDelta`（所有 first 卡片最小尺寸减去当前尺寸的最大值）到 `maxDelta`（所有 second 卡片当前尺寸减去最小尺寸的最小值），由 `snapSplitWidthOffset()` / `snapSplitHeightOffset()` 在合法偏移内吸附最近的宽度/高度预设（平局取较小档），没有预设则钳制取整；边界两侧组内卡片同步加减同一偏移，总宽/总高不变。移动时先缩小后扩大（偏移为负时先更新 first 再更新 second，否则相反），避免中间态碰撞；每帧用 `unionEntryRects()` 重算分隔条位置并对组内所有卡片 `scheduleLiveChartResize()`，松手通过 `commitGridLayout(ids)`（`drag.firstIds.concat(drag.secondIds)`）固定整组并对其余卡片执行保序重力、延迟重绘组内卡片并再次 `renderLayoutSplitters()`。缩放仍只改内存布局，`取消编辑` 恢复快照。
- 原 `src/row-heights.js`、`tests/row-heights.test.mjs`、`moveWidget`、`reorderWidgetsByDrop`、`initDashboardDragAndDrop` 已删除。

## 保序重力

- `src/layout-grid.js` 的 `settleOrderedNodes(nodes, options)` 是纯函数：只读取有限数字 `x/y/w/h`（`w,h >= 1`），忽略缺少完整坐标的条目；按 `y`、`x`、输入下标升序处理；`options.fixedIds` 中的 id 保持原 `y`。对每个非固定节点，取所有已放置节点中满足 `origBottom <= item.y` 的 `newBottom` 最大值作为 `floor`，`nextY = Math.max(0, Math.min(item.y, floor))`，即只上移不下移。结果返回按新 `y/x` 排序的 `{ id, y }` 列表。
- 该规则优先保证“原本完全位于上方的卡片”阻挡下方卡片：即使两张卡片横向不重叠，下方小卡片也不能越过上方大卡片去填洞；并排且纵向重叠的交错卡片不互相约束，仍可各自上浮。固定节点保持 `y` 并以固定后的底边参与约束。
- `content.js` 接线：`settleGridLayout(grid, fixedIds)` 将结果逐个 `grid.update(node.el || node, { y })` 应用到 GridStack 节点；`commitGridLayout(fixedIds)` 依次做保序重力、`persistLayoutFromGrid(grid)`、`chartRegistry.resizeAll()` 与 `renderLayoutSplitters()`。`dragstop` / `resizestop` 通过 `gridWidgetIdFromEvent(event, el)` 固定被操作卡片，共享分隔条松手固定整组卡片；`removeWidget()` 在写回前用 `settleStoredLayout()` 对内存布局做同样整理。仍不调用 `grid.compact()`、`grid.batchUpdate()` 或 `mode: 'top'`。
- 拖动期间仍保持 `mode: 'float'`：`grid.on('dragstart', handleGridDragStart)` 在 `handleGridDragStart(event, el)` 中调用 `setGridPackingMode(grid, 'float')` 并 `suspendGridCollisions(grid)`（保存并覆盖 `engine.collideAll` 返回空数组），其他卡片不会实时重排；同时 `createDragOriginGhost(grid, item)` 在原槽位克隆半透明 `.cf-drag-origin` 卡片快照（`copyGhostCanvases()` 复制 canvas，移除 id 与 `data-cf-widget-id`，隐藏编辑条与缩放手柄），避免原位置空出卡片等高空白。`dragstop` 时 `handleGridCommit(event, el)` 先 `clearDragOriginGhost()`、`restoreGridCollisions()`，再 `grid.mode('list'); grid.mode('float');` 一次性打包并切回 `'float'`，随后固定被操作卡片执行保序重力并回写；不恢复 `mode: 'top'`，也不调用 `grid.compact()` 或 `batchUpdate()`。

## 验证

- `tests/layout-grid.test.mjs`：宽度映射、高度换算、隐藏宽度/高度预设与拖动吸附、最小尺寸、旧布局货架迁移、显式坐标保留、节点回写、八向手柄、`mode: 'float'` 选项、`snapSplitWidth` / `snapSplitHeight`、`snapSplitWidthOffset` / `snapSplitHeightOffset`、共享分隔条分组辅助与 `settleOrderedNodes()` 保序重力纯函数。
- `tests/layout-editor.test.mjs`：编辑条只保留把手与右上角 `×` 隐藏（无外框），不出现宽度/高度预设或 `cf-controls-group`；`syncCardEditBars()` 不修改卡片高度。
- `tests/theme.test.mjs`：响应式标签列宽与窄卡判定、按高度计算可见条形、`resize` 吸附接线（`handleGridResize`、`snapWidthColumns`、`snapHeightRows`、`_orig`）、实时预览接线（`scheduleLiveChartResize(el)`、`chartRegistry.resizeScope(scope)`、`cancelAnimationFrame(liveResizeFrame)`）、`resizestop` 延迟重绘、`compact()` 后回写、八向手柄与 i18n 文案、SVG 加载环、未解决滚动容器、趋势右留白与初始高度吸附；新增 `bar-zoom` 的滚轮步进/整数窗口接线与编辑条 `×`/无外框样式断言；并覆盖横向条形图固定卡片、共享 `buildBarRowDataZoom()` / 三处 `bindBarZoomWheel` 接线、无 Show All 残留与编辑快照/取消按钮/完成才落盘；rc.3 增加 `mode: 'float'`、无 `grid.compact(`、`snapSplitWidth` / `snapSplitHeight` 与分隔条渲染/拖动接线断言；rc.4 增加 `settleOrderedNodes()` 及 `settleGridLayout` / `commitGridLayout` / `settleStoredLayout` 接线断言；rc.5 增加 `layoutSplitterGroups()`、`x` / `y` 共享边界分桶、组内最小/最大偏移、`snapSplitWidthOffset` / `snapSplitHeightOffset`、`data-cf-split-first` / `data-cf-split-second` 多 id、`grid.update(entry.item, target)` 与 `commitGridLayout(ids)` 整组固定断言；rc.6 增加 `dragstart` → `handleGridDragStart` 与 `setGridPackingMode()` 同步 `grid.engine._mode` / `grid.opts.mode` 的接线断言；rc.7 更新为拖动期间保持 `'float'`、`suspendGridCollisions()` / `restoreGridCollisions()` 覆盖 `engine.collideAll`、`grid.mode('list')` / `grid.mode('float')` 一次性打包、`createDragOriginGhost()` / `clearDragOriginGhost()` / `copyGhostCanvases()` 与 `.cf-drag-origin` CSS 接线断言。
- 单元套件 232/232；Chrome e2e 14/14、Firefox e2e 12/12（布局编辑确认前不写设置、取消恢复基线、完成才持久化；缩小控件不挪动相邻卡片；共享分隔条横向/纵向两侧互补缩放；缩小整宽 `speedChartHBar` 后下方卡片按原顺序向上补齐、取消恢复；四卡上二下一布局拖动共享纵向边界让上方两张同步增高、下方整宽缩小、其他卡片不变、取消恢复；三张整宽卡片中慢速下拖 450px 后网格高度不增加、节点不重叠、编辑中设置不变、取消恢复）；rc.7 在拖动中额外断言其他卡片几何不变、`.cf-drag-origin` 存在且宽高>0/不接收指针事件/含 canvas，松手后清除；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。新增 `tests/bar-zoom.test.mjs` 覆盖滚轮步进与整数窗口；e2e 断言编辑条只有 `×`、无外框、`space-between`。
- e2e 用 CDP / WebDriver BiDi 真实鼠标拖动 `weaknessChartBar` 的 w/n/e/s 手柄，校验节点几何在编辑期间只更新内存布局、宽度手柄吸附到 1/3 且使 `grid.left` 与图表宽度下降、n 下拖吸附 17 行、e 右拖吸附 4 列、s 下拖吸附 33 行、n 再下拖吸附 25 行；每步校验结果与最小宽高，断言编辑条只有隐藏按钮、无高度/宽度预设文案与节点，八向手柄可见；再验证确认前隐藏/重置不落盘、取消恢复基线、完成编辑后隐藏/重置才持久化，最后恢复全部控件。rc.3 新增独立检查：进入编辑后缩小 `weaknessChartBar` 高度，断言其他所有卡片几何与设置不变；拖动 `speedChartHBar` 与 `speedChartVBar` 之间的纵向分隔条（整行同宽的一对）让上方增高、下方 y 下移且 h 缩小、总高不变、其他卡片不变；再拖动 `weaknessChartBar` 与 `weaknessChartPie` 之间的横向分隔条让左侧缩为 2 列、右侧扩为 4 列且总宽/高度不变、其他卡片不变；最后取消编辑恢复全部几何与设置。rc.4 新增独立检查：缩小全宽 `speedChartHBar` 后等待 `speedChartVBar` 贴到其底边，断言其上方面板坐标不变、原本在 `speedChartHBar` 底边及以下的每个节点只按同一 delta 上移且尺寸不变、设置不变，取消后恢复基线。rc.5 新增独立检查：用 `CFGalleryTest.applyLayout()` 布置 `tagsChartBar` / `weaknessChartBar` 两张半宽卡片在上、整宽 `speedChartHBar` 在下，再放 `speedChartVBar`；编辑态断言 `.cf-splitter-y` 数量=2 且存在 `.cf-splitter-y[data-cf-split-first="tagsChartBar weaknessChartBar"][data-cf-split-second="speedChartHBar"]`，鼠标下拖 60px 后上方两张 h 同步增加相同 delta、下方整宽 y 增加同 delta 且 h 减少、底边不变、上方两列不变、其他卡片不变、编辑中设置不变，取消后全部几何与设置恢复。rc.6 新增独立检查：用 `CFGalleryTest.applyLayout()` 布置三张整宽 growth 卡片（`h: 15`，y 0/15/30），进入编辑后把 `growthRatingChart` 滚动到视口顶部并拖动把手向下 450px（40 步），断言网格高度不增加、无节点重叠、编辑中设置不变；点取消后几何与设置恢复基线。rc.7 在该检查中增加拖动过程断言：第 4 步起其他卡片几何与初始一致、第 8 步 `.cf-drag-origin` 存在且宽高>0/不接收指针事件/含 canvas，松手后 `.cf-drag-origin` 数量为 0。
- 真实 Chrome 探针验证：store-demo 中弱点图从 `w=4` 拖 w 手柄右移 220 吸附到 `w=3`（`grid.left` 212→173、图表宽 841→620），再拖到 `w=2` 时 `grid.left` 115、图表宽 398，x 轴刻度无重叠；n 下拖 80 吸附 `h=17`、e 右拖 440 吸附 `w=4`、s 下拖 260 吸附 `h=33`、n 再下拖 80 吸附 `h=25`；每步节点与存储条目 `x/y/w/h` 同步，八向手柄可见，编辑条仅「⋮⋮ 隐藏」，无运行时报错。后续探针验证：默认 9 卡高度 21/25/27/27/21/21/25/25/19 全在 13 档内且 entry 同步；SVG 环 9 个、border-radius 0；未解决卡默认 h25 无溢出，编辑态缩到 h9 时滚动容器 clientH 12 / scrollH 100 可滚动到 maxScroll 88；拖弱点卡 W 手柄过程中卡内图表宽 841→717（canvas 728，松手后 620）；growthRatingChart 注入 187 个月数据后，旧 `right: 16` 在 620px 宽有刻度右缘 623 被裁，新 `right: 32` 在 460/620/914px 宽全部未裁切。后续条形图探针：离线控件页注入 39 个标签，tags 初始 11 条、上下滚轮 14 步始终 11 条、拖手柄 11→18 后滚轮保持 18；weakness 初始 12 条、滚轮始终 12 条、拖手柄 12→19 后滚轮保持 19；编辑条只有 `×` 与拖拽把手。rc.2 视觉探针：tags/weakness 固定 480px 各可见 13 行并带右侧滑条，verdict hBar 固定 400px 可见 10 行并带右侧滑条，编辑态工具栏出现 Cancel editing。rc.3 视觉探针（离线控件页全 33 控件）：`weaknessChartBar` 与 `weaknessChartPie` 之间有 10px 横向分隔条，`tagsChartBar` 与 `weaknessChartBar` 之间有纵向分隔条，颜色为 `--cf-accent`；e2e 通过真实鼠标拖动验证缩放与取消恢复。rc.4 复用 e2e 真实鼠标验证保序重力与取消恢复，未新增截图。rc.5 四卡上二下一编辑态视觉探针截图（1400×1000，`cf-grouped-out.png`）确认分组纵向分隔条横跨上方两张卡片与下方整宽卡片之间（rect x45 y852 width1295 height10，first 为两个 id），编辑条与 10px 命中区正常。rc.7 视觉探针（全 33 控件布局拖 `growthRatingChart` 300px/30 步）确认原槽位显示半透明卡片快照（含复制出的图表画布）、其他卡片静止，松手后回到原布局；截图 `cf-blank-probe.png`。

## 后续

- `store/` 截图素材仍是旧布局界面，尚未按 6 列网格重拍；发布前需要重新生成并人工核对。
- 存储键 schema 版本未变，不发起新的网络请求；`manifest.json` 的 1.4.0 与发布由 `v1.4.0-rc.7` 发布提交处理。
