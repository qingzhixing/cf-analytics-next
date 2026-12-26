# 待做事项

> 记录已确认但暂缓的功能与改进，以及已讨论、待拍板的设计。完成一项后更新对应文档与测试，或从本文件删除（发布过的条目以 `docs/releases/` 为准）。
>
> 最近更新：2026-12-26。当前 `manifest.json` 为 `1.4.0`（候选 `v1.4.0-rc.7`，只发 GitHub prerelease）；最新稳定 `v1.3.4`（2026-12-22 发布，修复商店包校验的 `short_name` 长度）；AMO 已上架 `1.3.4`（AMO 版本 `6906227`，2026-12-22 审核通过并公开，[商店页](https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/)）；Microsoft Edge 已上架 `1.3.4`（2026-12-22 审核通过，[商店页](https://microsoftedge.microsoft.com/addons/detail/kblliidhgjobfhaaojhkbfhmdinllcnj)）；Chrome Web Store 未上架。文档入口见 [AGENTS.md](AGENTS.md) 与 [docs/README.md](docs/README.md)，版本规则见 [docs/versioning.md](docs/versioning.md)。

当前没有暂缓或待确认事项。

## 待办（商店上架）

- Chrome Web Store 的首次提交：文案见 [`store/listing-zh.md`](store/listing-zh.md) 与 [`store/listing-en.md`](store/listing-en.md)，素材在 `store/assets/`（中文界面）与 `store/en/`（英文界面），操作与审核备注见 [`EDGE-STORE.md`](EDGE-STORE.md)，验收清单见 [`docs/chrome-edge-release.md`](docs/chrome-edge-release.md)。必须在后台手工创建 listing（API 只能更新已存在的 listing）。

## 待办（兼容性回归）

- Firefox / Edge 实机回归：离线控件页已由 `scripts/e2e-firefox.mjs`（Firefox 162 headless，12/12）与 `scripts/e2e-gallery.mjs`（Chrome/Edge headless，14/14）覆盖；真实 `codeforces.com/profile/*` 页面与 `about:addons` 权限面板仍待人工复核（见 `docs/firefox-adaptation.md` 第 6、12 节）。

## 已完成（2026-12-26，拖动时保持卡片静止并显示原位占位快照）

- 按 rc.6 用户反馈修复编辑布局拖动时卡片重叠、占位块跳动与闪烁：GridStack 最终仍保持 `mode: 'float'` 与保序重力；`handleGridDragStart()` 在 `dragstart` 时为 GridStack 引擎临时暂停碰撞检测（保存并覆盖 `engine.collideAll` 返回空数组），拖动期间只移动被拖卡片，其余卡片保持静止，不再触发列表模式的全量重排。
- `content.js` 新增 `createDragOriginGhost(grid, item)` / `clearDragOriginGhost()` / `copyGhostCanvases()`：拖动开始时在原槽位克隆一张半透明 `.cf-drag-origin` 卡片快照并复制 canvas 画布，避免原位置空出与卡片等高的空白；克隆移除 `id` 与 `data-cf-widget-id`，并隐藏编辑条与缩放手柄。`dragstop` 时先清除占位快照并恢复碰撞检测，再通过 `grid.mode('list'); grid.mode('float');` 一次性打包，随后固定被拖卡片执行保序重力与布局回写。
- 不恢复 `mode: 'top'`，不调用 `grid.batchUpdate()` 或 `grid.compact()`；共享边界分组联动缩放与缩小不自动补齐保持不变。
- 单测 232/232（`theme` 新增碰撞暂停/恢复与占位快照接线断言）；Chrome e2e 14/14、Firefox e2e 12/12（拖动过程中断言其他卡片几何不变、原位置 `.cf-drag-origin` 存在且宽高>0/不接收指针事件/含 canvas，松手后清除；结果仍要求网格高度不增加、无重叠、确认前不落盘、取消恢复）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。
- 本批改动以 `v1.4.0-rc.7` 作为 GitHub prerelease 发布；不提交任何商店。

## 已完成（2026-12-26，拖动时保持布局紧凑）

- 按 rc.5 用户反馈修复编辑布局中向下拖动控件会在原位置留下并逐渐扩大的空白：`src/layout-grid.js` 保持 `mode: 'float'` 与保序重力；`content.js` 新增 `setGridPackingMode(grid, mode)` 与 `handleGridDragStart()`，`dragstart` 时把 GridStack 运行时切到 `mode: 'list'`（同步 `grid.engine._mode` 与 `grid.opts.mode`），拖动期间由 GridStack 重新打包其余卡片，不再留下随拖动增高的空洞；`dragstop` 在 `handleGridCommit()` 开头切回 `'float'`，再按固定卡片执行保序重力与布局回写。列表模式让被拖卡片每次越过下方卡片时重排，未跨过时回到原位；不恢复 `mode: 'top'`、不调用 `grid.batchUpdate()` 或 `grid.compact()`。
- 单测 232/232（`theme` 新增拖动模式切换接线断言）；Chrome e2e 14/14、Firefox e2e 12/12（新增三张整宽卡片中慢速下拖 450px 后网格高度不增长、节点不重叠、确认前不落盘、取消恢复）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。
- 本批改动以 `v1.4.0-rc.6` 作为 GitHub prerelease 发布；不提交任何商店。

## 已完成（2026-12-26，共享边界分组联动缩放）

- 按 rc.4 用户反馈把共享分隔条从“逐对调整”改为“同一共享边界成组调整”：`layoutSplitterGroups()` 按轴向与边界坐标分组，左右/上下相邻且重叠 ≥24px 的卡片构成相邻边，用邻接表求连通分量；同组左侧/上侧卡片与右侧/下侧卡片一起移动边界，`data-cf-split-first` / `data-cf-split-second` 以空格分隔多个 id（单卡仍与旧值一致）。
- 组内偏移由 `src/layout-grid.js` 新增的 `snapSplitWidthOffset()` / `snapSplitHeightOffset()` 吸附：按组内所有卡片的最小尺寸计算允许偏移范围，在范围内取最近的宽度/高度预设（平局取较小档），无预设时钳制取整；拖动时先缩小一侧再扩大另一侧，松手通过 `commitGridLayout(ids)` 固定整组并执行保序重力、延迟重绘组内卡片与重算分隔条。
- 单测 232/232（新组偏移吸附用例 + `theme` 分组接线断言）；Chrome e2e 13/13、Firefox e2e 11/11（新增“上二下一布局拖动共享纵向边界，上方两张同步增高、下方整宽缩小、其他卡片不变、取消恢复、确认前不落盘”）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过；Chrome headless 打开 `dev/widget-gallery.html` 目视确认分组纵向分隔条横跨上方两张卡片与下方整宽卡片之间。
- 本批改动以 `v1.4.0-rc.5` 作为 GitHub prerelease 发布；不提交任何商店。

## 已完成（2026-12-26，保序重力）

- 按 rc.3 用户反馈保留向上补齐、但禁止小卡片越过上方大卡片填洞：GridStack 仍为 `mode: 'float'` 且不调用 `grid.compact()`，在 `src/layout-grid.js` 新增/导出纯函数 `settleOrderedNodes(nodes, options)`。它按 `y` / `x` / 输入顺序处理有效节点；`fixedIds` 中的节点保持 `y`；非固定节点的 `floor` 取所有 `origBottom <= item.y` 的已放置节点 `newBottom` 最大值，`nextY = Math.max(0, Math.min(item.y, floor))`，只上移不下移；横向不重叠也受原本在上的卡片阻挡，并排交错卡片可各自上浮。
- `content.js` 新增 `settleGridLayout(grid, fixedIds)` / `commitGridLayout(fixedIds)` / `settleStoredLayout(fixedIds)`：`dragstop` / `resizestop` 通过 `gridWidgetIdFromEvent(event, el)` 固定被操作卡片后执行保序重力并回写布局；共享分隔条松手固定两侧卡片；`removeWidget()` 先整理内存布局再持久化。编辑仍走完成/取消事务，确认前不写 settings。
- 单测 231/231（`layout-grid` 新增 4 个保序重力用例，`theme` 增加纯函数与接线断言）；Chrome e2e 12/12、Firefox e2e 10/10（新增“缩小整宽控件后下方卡片按原顺序向上补齐、取消恢复、确认前不落盘”用例）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。
- 本批改动以 `v1.4.0-rc.4` 作为 GitHub prerelease 发布；不提交任何商店。

## 已完成（2026-12-26，关闭自动补齐与共享分隔条联动缩放）

- 按 rc.2 用户反馈：GridStack 改为 `mode: 'float'`，删除 `redrawChartCard()` / `renderDashboard()` 的 `grid.compact()`，缩小或移走控件时其他卡片保持原位（仅实际重叠时推开）。
- 编辑态新增相邻卡片共享分隔条（`.cf-splitter-x` / `.cf-splitter-y`，约 10px 间隙透明层，accent 线，非编辑/进度/导出隐藏）：左右共同边界且垂直重叠 ≥24px，或上下共同边界且水平重叠 ≥24px，且两侧均可满足最小尺寸时出现；拖动按 `snapSplitWidth()` / `snapSplitHeight()` 吸附列/行预设，两侧总尺寸不变且互补缩放（左侧/上方缩小则右侧/下方扩大），先缩小后扩大避免中态碰撞；松手走事务式布局（完成才落盘、取消恢复）并延迟重绘两侧、重算分隔条。
- 单测 227/227（`snapSplitWidth` / `snapSplitHeight`、`mode: 'float'`、无 `compact()`、分隔条接线）；Chrome e2e 11/11、Firefox e2e 9/9（新增缩小不挪动相邻卡片、横向/纵向分隔条互补缩放与取消恢复）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。
- 本批改动以 `v1.4.0-rc.3` 作为 GitHub prerelease 发布；不提交任何商店。

## 已完成（2026-12-26，横向条形图固定卡片滚动与布局编辑确认/取消）

- 按 rc.1 用户反馈处理两点：① 删除标签/弱点横向条形图的“全部展开”与卡片自动撑高（`tagsChartShowAll` / `weaknessChartShowAll`、`expandedCardHeight`、`appendShowAllButton`、`setWidgetHeight` / `queueWidgetHeight` / `applyPendingWidgetHeights`、`getLayoutSpecs()` 的 `preserveHeight` 均移除），标签/弱点条形图固定 480px、分类横向条形图固定 400px；三者的横向条形图共用 `buildBarRowDataZoom()` 生成纵向 `slider` + `inside`（整数 `startValue` / `endValue`、`zoomLock: false`、鼠标拖手柄改变可见条数、滚轮保持窗口），分类 hBar 也补上滚动条并加宽右侧留白（窄卡 44 / 宽卡 78），标签/弱点条形最小高度由 16 行降为 12 行。
- ② 布局编辑改为事务式：进入编辑时把 `widgetLayout` 复制到 `layoutEditSnapshot`，编辑期间的拖动/缩放/隐藏/重置/增删只改内存布局（`persistWidgetLayout()` 在 `layoutEditing` 时直接返回，`applySettings()` 也不再覆盖内存布局）；工具栏新增 `#cf-layout-cancel`（`layoutCancel`：取消编辑 / Cancel editing）；点击“完成编辑”才一次性 `persistWidgetLayout(true)` 落盘，点击“取消编辑”恢复快照并重绘，未确认或取消前一直保持编辑态。
- 单测 225/225（更新条形图固定高度/共享 dataZoom/无 Show All、编辑事务快照与取消、最小高度断言）；Chrome e2e 10/10、Firefox e2e 8/8（拖动/缩放/隐藏/重置在确认前不写 settings，取消恢复顺序与几何，完成才落盘）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。视觉确认（Chrome headless 打开 `dev/widget-gallery.html`）：tags/weakness 固定 480px 卡内显示 13 行并带右侧滑条，verdict hBar 固定 400px 显示 10 行并带右侧滑条，编辑态工具栏出现 Cancel editing。
- 本批改动以 `v1.4.0-rc.2` 作为 GitHub prerelease 发布；不提交任何商店。

## 已完成（2026-12-26，条形图整数窗口滚动与编辑条布局）

- 按用户反馈处理三点：① 标签与弱点横向条形图的 `dataZoom` 从百分比窗口改为 `startValue` / `endValue` 闭区间整数窗口（初始 `0` 到 `rowLimit - 1`，`zoomLock: false`），窗口行数在滚动时保持不变，修复滚轮平移时可见条数在 x 与 x+1 之间反复跳动；② 滚轮改由 `bindBarZoomWheel()` 接管（`src/bar-zoom.js`：`normalizeWheelDelta` / `takeWheelSteps` / `shiftWindow`，每 120px 一步、保留当前窗口跨度、反转清空累加），滑块手柄恢复原生缩放以拖拽改变可见条数，inside 关闭滚轮平移、保留拖拽平移；③ 编辑条去掉外框，隐藏改为右上角 `×` 按钮（`.cf-card-hide-btn`，`widgetHide` 作为 `title` / `aria-label`），拖拽把手独立保留在左上。
- 单测 225/225（新增 `bar-zoom` 用例与滚动/手柄/编辑条断言）；Chrome e2e 10/10、Firefox e2e 8/8（编辑条仅 `×` 与拖拽把手、无外框、`space-between`）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。真实 Chrome 探针（离线控件页注入 39 个标签）：tags 初始 11 条、上下滚轮 14 步始终 11 条、拖底端手柄 11→18 后滚轮保持 18；weakness 初始 12 条、滚轮始终 12 条、拖手柄 12→19 后滚轮保持 19；编辑条只有 `×` 与拖拽把手。
- 本批改动以 `v1.4.0-rc.1` 作为 GitHub prerelease 发布；不提交任何商店。

## 已完成（2026-12-25，高度档位细化、加载/未解决/实时预览与趋势右留白）

- 按用户反馈处理六点：① 加载占位动画改为 SVG 圆环（32px 轨道环 + 强调色弧段，仍零圆角、无渐变），替代原先的旋转边框圆点；② 高度预设从 320/480/640px 三档细化为 160–640px 每 40px 一档共 13 档（网格 9/11/…/33 行），拖动缩放仍隐藏吸附；③ 初始高度在 `getLayoutSpecs()` 中按 `snapHeightRows()` 对齐最近预设（Show All 临时展开高度除外），`getPlaceholderHeight()` 同时调整 growth/contestTrajectory 520px、cumulative 360px、contestAbility 560px，使默认卡初始即落在档位；④ 未解决题目删除 `queueWidgetHeight()` 自动撑高，改为标题下方 flex 滚动容器（`overflow-y: auto; min-height: 0`），卡片高度由网格决定；⑤ 拖动缩放过程中通过 rAF 调 `chartRegistry.resizeScope(el)` 只重算当前卡片的图表（新增 `resizeScope`），松手取消待执行帧并沿用延迟整卡重绘；⑥ 难度趋势图 `grid.right` 改为有 AC 率时 64、否则 32，为日期轴末标签预留半宽。
- 单测 221/221（新增 `chart-lifecycle` 的 `resizeScope` 作用域与异常用例，更新 layout-grid 13 档预设与 theme/加载/滚动/实时预览/趋势留白断言）；Chrome e2e 10/10、Firefox e2e 8/8；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。真实 Chrome 探针：store-demo 默认 9 卡高度 21/25/27/27/21/21/25/25/19 全在档位且 entry 同步；SVG 环 9 个、border-radius 0；未解决卡固定高度内滚动；拖弱点卡 W 手柄时卡内图表宽 841→717（松手 620）；187 个月数据下旧 `right: 16` 在 620px 宽有刻度右缘 623 被裁，新 `right: 32` 全未裁切。商店截图素材仍待重拍。

## 已完成（2026-12-25，拖动尺寸吸附，高度档位已被上方细化）

- 按用户反馈移除高度预设按钮（`cf-height-group` / `cf-height-chip`、`widgetHeight` 文案及 `setWidgetHeightPreset()` / `getWidgetHeightRows()`），编辑条只保留拖拽把手与隐藏。尺寸预设改为拖动缩放时隐藏吸附：`WIDTH_PRESETS = [2, 3, 4, 6]`（1/3·1/2·2/3·整宽）与 `HEIGHT_PRESET_ROWS`（17/25/33 行，对应 320/480/640px），`snapWidthColumns()` / `snapHeightRows()` 取最近档、平局取较小且不低于 `minSizeFor(spec)`；`content.js` 监听 GridStack `resize` 事件实时 `grid.update()` 吸附，西/北侧按 `_orig` 保持对侧边缘；`materialize()` 保留显式自由尺寸不吸附。
- 单测 218/218；Chrome e2e 10/10、Firefox e2e 8/8（真实鼠标拖动 w/n/e/s 依次吸附到 2/3/4/6 列或 17/25/33 行并校验节点与持久化同步、编辑条无预设按钮）；`web-ext lint` 0 errors / 0 notices / 19 warnings，`git diff --check` 通过。真实 Chrome 探针验证 store-demo 中宽 4→3→4、高 25→17→33→25 的吸附与存储同步，编辑条仅「⋮⋮ 隐藏」。商店截图素材仍待按新界面重拍。

## 已完成（2026-12-25，高度预设按钮，已被上方拖动吸附取代）

- 布局编辑条在拖拽把手与隐藏之间加入 320px / 480px / 640px 高度预设（17/25/33 网格行，沿用 `rowsForHeight` 换算，`HEIGHT_PRESETS`）；新增 `setWidgetHeightPreset()` / `getWidgetHeightRows()`，按 `minSizeFor(spec).h` 取下限，更新 `widgetLayout` 与网格节点后重绘卡片并高亮当前档位；节点更新后显式 `persistWidgetLayout()`，修复先改 entry 再让 `persistLayoutFromGrid()` 比对导致高度不落盘；新增中英文 `widgetHeight` 文案。
- 单测 217/217（layout-grid 高度预设、layout-editor 按钮与回调、theme 源文件接线）；Chrome e2e 10/10、Firefox e2e 8/8（编辑条只含把手/高度组/隐藏，真实点击 320px/640px 校验 `h` 与 `aria-pressed`）；`web-ext lint` 0 errors / 0 notices / 19 warnings，`git diff --check` 通过。真实 Chrome 探针点选 320/640 后存储条目 `h` 同步为 17/33、重复点击稳定，480 预设与默认 480px 卡高亮一致。商店截图素材仍待按新界面重拍。

## 已完成（2026-12-25，任意边缘缩放与响应式图表标签）

- 布局编辑条移除 1/3、1/2、2/3、100% 宽度预设（随后仅保留拖拽把手、高度预设与隐藏；高度预设按钮后又被拖动吸附取代，见上方第一条）；`src/layout-grid.js` 增加 `minSizeFor(spec)` 为每个控件设最小宽高，`resizable.handles` 改为 `all`，八个方向手柄用强调色细线与直角角标显示。`content.js` 删除 `setWidgetWidth`/宽度按钮接线；`resizestop` 先持久化再 `setTimeout(0)` 重绘被缩放卡片，`redrawChartCard` 在 `compact()` 后补一次 `persistLayoutFromGrid()`，修复重绘移除节点触发 GridStack `classList` 异常与从左侧缩放后持久化 `x` 滞后。
- 标签/弱点/分类图标签列宽改为按图表实测宽度在最小/最大值之间线性收缩（`getLabelColumnWidth(kind, compact, chartWidth)`）；窄卡（视口 <800px 或图表宽 <520px）自动减少可见条数、压缩右侧留白并省略弱点条末的已解题数文案，数值轴刻度加 `hideOverlap`。
- 单测 216/216；Chrome e2e 10/10、Firefox e2e 8/8（改为真实鼠标拖动 w/n/e/s 手柄、校验持久化与响应式标签列宽）；`web-ext lint` 0 errors / 0 notices / 19 warnings。商店截图素材尚未按新网格重拍。

## 已完成（2026-12-25，GridStack 6 列自由网格布局）

- 用 GridStack 14.1.1（`lib/gridstack-all.min.js` + `lib/gridstack.min.css`，MIT）取代原 flex 网格与 `src/row-heights.js`：新增 `src/layout-grid.js`（6 列、20px 行高、6px 间距、顶部重力、旧 `{id,width}` 货架迁移、节点回写），编辑态使用真实拖拽/右下角缩放，非编辑与导出态 `staticGrid`；保留宽度预设/隐藏/重置，移除旧 HTML5 拖拽与 ↑↓ 按钮。`widgetLayout` 兼容扩展 `x/y/w/h`，旧存储键与迁移保留；标签/弱点“全部展开”与未解题溢出的动态高度会同步更新网格 `h`。新增 `tests/layout-grid.test.mjs`，更新单测与 Chrome/Firefox e2e；全量 215/215，Chrome e2e 10/10、Firefox e2e 8/8，`web-ext lint` 0/0/19，动态高度与真实拖拽/缩放探针通过。商店截图素材尚未按新布局重拍。

## 已完成（2026-12-25，统一 Edge 风格品牌图标）

- 扩展运行时图标统一为商店 Edge logo 的蓝色渐变品牌：`icons/icon_16.png`（四根白柱）、`icon_32.png`/`icon_48.png`（CF + 四柱）、`icon_96.png`/`icons/icon.png`（完整 CF Analytics Next 版式，96/128）；`manifest.json` 的 `icons` 与 `action.default_icon` 补 32/96 两档。此前 `icons/` 自初始 fork 后未更新，导致 Firefox/Edge 运行时仍是旧彩色柱状图，与商店 logo 不一致。
- README 与 EDGE-STORE 的失效引用 `icons/icon128.png` 改为 `icons/icon.png`；`tests/release.test.mjs` 增加图标存在性/尺寸回归；全量 212/212，Chrome/Edge gallery 10/10、Firefox gallery 8/8，`web-ext lint` 0/0/19。实际已安装的 1.3.4 需随下个版本发布后才会更新图标。

## 已完成（2026-12-23，浏览器回归补齐）

- 布局编辑 e2e：`scripts/e2e-gallery.mjs` 新增第 10 项检查（进入编辑、7 个按钮、上移/下移边界与持久化、宽度预设、隐藏、重置默认布局、退出清理），Chrome headless 10/10、Edge（`CHROME_PATH` 指向 `msedge.exe`）10/10。
- Firefox 回归：新增 `scripts/e2e-firefox.mjs`（零 npm 依赖，WebDriver BiDi 直连 headless Firefox 162，8 项检查：33 控件与 canvas、设置弹窗、布局编辑、控件库焦点陷阱、系列 chips、导出预览、页面错误），8/8 PASS；下载类检查因 Firefox 不支持 `browsingContext.setDownloadBehavior` 不做。`tests/release.test.mjs` 的 `currentFiles` 纳入该脚本。

## 已完成（2026-12-23，Phase 6 拆分收尾）

- content.js 渐进拆分 Phase 6：新建 `src/export-stage.js`（`CFExportStage`：`createExportStage` + `createExportCoordinator`，导出编排经 ctx 注入状态读写与依赖，`exportViewportWidth`/`exportInProgress`/`renderStage` 仍由 content.js 持有）、`src/row-heights.js`（`CFRowHeights`：`getWidgetIntrinsicHeight`、`equalizeWidgetRowHeights`，content 保留包装并注入 `getDashboardEl()` 与 `chartRegistry.resizeAll`）、`src/layout-editor.js`（`CFLayoutEditor`：`createLayoutEditor(ctx)` 返回 `appendCardEditBar`/`syncCardEditBars`/`initDashboardDragAndDrop`，`dragWidgetId` 收进模块，content 新增 `reorderWidgetsByDrop` 注入）。manifest.json 与 dev/widget-gallery.html 在 chart-lifecycle.js 后依次加载这三个模块；content.js 由 3845 行降到 3665 行，状态键与行为不变。新增 `tests/export-stage.test.mjs`（4）、`tests/row-heights.test.mjs`（4）、`tests/layout-editor.test.mjs`（3），并迁移 theme/data-export/firefox-port/release 的源码断言与 api-retry/chart-catalog/data-export/gallery/release 的顺序断言。全量测试 211/211，e2e 9/9，web-ext lint 0/0/19。契约文档 Phase 6 已更新。

## 已完成（2026-12-22，随 v1.3.4 交付）

- AMO `1.3.4` 审核通过并公开上架（2026-12-22T13:51:33Z）：版本 `6906227`，公开页 <https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/>；此前补交的 `1.3.4` listed 版本已可下载，README、TODO 与各状态行中的 AMO 版本已从 `1.2.0` 更新为 `1.3.4`，tag 与 GitHub Release 未移动。
- Firefox AMO 首次 listed 上架：`1.2.0`（AMO 版本 `6888169`）于 2026-12-22T11:19:23Z 审核通过并公开，公开页 https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/ （slug `codeforces-analytics-next`，GUID `cf-analytics-next@qingzhixing.dev`）；`SKIP_AMO_SUBMIT` 已从 `true` 改回 `false`（2026-12-22），后续稳定 tag 恢复自动提交。
- AMO 手动补交流程与 `1.3.4` 提交：新增 `.github/workflows/amo-submit.yml`（`workflow_dispatch`，只接受稳定 tag；使用 `main` 的 `amo/metadata.json`，从目标 tag 的 GitHub Release 下载运行包与源码包，校验包内 `manifest.version` 后执行 `web-ext sign --channel listed`，并按 `sync_policy` 同步隐私政策）；提交 `883fc91`。手动触发 run `51073130194` 成功：AMO 版本 `6906227` 已提交待审核（<https://addons.mozilla.org/en-US/developers/addon/codeforces-analytics-next/versions/6906227>），`AMO_API_KEY` / `AMO_API_SECRET` Secrets 已由维护者更新（2026-12-22T13:37Z），隐私政策同步 HTTP 200。

- 接入 Edge Publish API 手动更新流程：新增 `.github/scripts/edge-upload.mjs`（上传草稿 / 查询操作 / 发布 / 只读 `--check` / `--dry-run`，由 `EDGE_UPLOAD=on` 保护）与 `.github/workflows/edge-upload.yml`（workflow_dispatch，只允许稳定 tag 且校验包内版本，默认 dry-run），已配置 Secrets `EDGE_API_KEY` / `EDGE_CLIENT_ID` / `EDGE_PRODUCT_ID` 与变量 `EDGE_UPLOAD=on`；操作说明见 `docs/chrome-edge-release.md` 第 6 节；`check=true` 与 `dry_run=true` 两次手动运行均通过（run `51027186992`、`51027992207`），尚未对正式版本执行上传/发布。

- Microsoft Edge Add-ons 首次上架审核通过（2026-12-22，v1.3.4）：商店页 https://microsoftedge.microsoft.com/addons/detail/kblliidhgjobfhaaojhkbfhmdinllcnj ，Product ID `0f44cef8-235b-4f1f-b8c7-04ad5a6da1e8`，Store ID `0RDCKF7GG18R`，CRX ID `kblliidhgjobfhaaojhkbfhmdinllcnj`；上架记录已回填 [`EDGE-STORE.md`](EDGE-STORE.md) 第 5 节，README 补安装链接与 Edge 徽章。

- 修复商店包校验阻塞：`manifest.json` 的 `short_name` 原为 `CF Analytics Next`（18 字符），超出 Chrome Web Store 与 Edge Add-ons 允许的 12 字符上限（Edge 报 `The string CF Analytics Next has exceeded the maximum length of 12. Code: short_name`），改为 `__MSG_shortName__` 并在 `_locales/{en,zh_CN}/messages.json` 补 `shortName: CF Analytics`；`tests/release.test.mjs` 增加解析后长度 ≤ 12 的断言（`web-ext lint` 与 AMO 都不检查该项，只能靠这条用例兜住）。
- 版本升到 `1.3.4`（PATCH）：`v1.3.3` 的 tag 与资产不可移动，修复必须以新版本重新出包；界面、存储键、权限与缓存结构均无变化。
- `store/assets`、`store/en` 的 8 张截图与 3 张宣传图按 1.3.4 重新生成（`scripts/store-shots/promo.mjs` 的 `VERSION` 默认值同步为 `v1.3.4`）。

## 已完成（2026-12-21，商店与文档体系整理，尚未发版）

- 商店素材重建：新增 `dev/store-demo.html` + `scripts/store-shots/`（零依赖 CDP 截图与宣传图裁剪），在 1.3.3 界面上重新生成中文（`store/assets/`）与英文（`store/en/`）各 4 张 1280×800 截图，以及 1400×560、440×280、300×300 三张宣传图；删除 `assets/screenshot.png`、`assets/banner.png`、`assets/store/*` 等 2026-12-17 的旧素材。
- 商店文案收敛到 `store/listing-zh.md` 与 `store/listing-en.md`（字段表、简短描述、详细描述、权限与数据使用、截图顺序），`EDGE-STORE.md` 改写为单页提交手册（含审核备注整段与上架记录表），`docs/chrome-edge-release.md` 与 `docs/firefox-adaptation.md` 改为引用新路径。
- README 按「居中图标 + 双语标题 + 徽章 + 商店截图 + 中英双语章节」重写，补 CI/Release 徽章与支持平台表，删去逐条历史堆叠。
- 新增 [AGENTS.md](AGENTS.md) 入口、[docs/README.md](docs/README.md) 索引、[docs/versioning.md](docs/versioning.md) 版本规则，以及 `docs/attempts/` 的模板与 5 篇踩坑笔记（发布线 git 顺序、CI 无头浏览器、商店素材、content.js 拆分、AMO 提交）。

## 已完成（2026-12-20，随 v1.3.0 交付）

- 截图 / 导出逻辑改善：高清 PNG 导出改为在离屏 1200px 舞台渲染，不再重建或闪动可见仪表盘；等待 ECharts 动画完成后调用 html2canvas，导出期间禁用页头按钮并设置 `aria-busy`，成功或失败都清理舞台、恢复按钮状态与视口。
- 插件设置迁移到 popup：工具栏 popup 成为设置中心，可设置语言（English/简体中文）与主题（自动/浅色/深色）；控件布局在页头编辑布局中调整（排序、宽度预设、隐藏、从控件库添加、恢复默认）；设置保存到扩展 `storage.local`（键 `cf_analytics_settings`，不使用 `storage.sync`、不发起网络请求），已打开的 profile 页通过 storage 变更事件即时重绘；首次运行从旧页面 `localStorage` 迁移并删除旧键。当时页头移除齿轮与语言按钮，只保留编辑布局、分享 PNG 与导出数据（后续条目恢复设置按钮）。
- Popup 精简与中文同步修复：工具栏 popup 仅保留语言与主题（控件布局仍在页头编辑布局）；popup 修改改为单次完整写入 `storage.local` 并保留既有 `widgetLayout`，立即关闭 popup 不再丢失语言/主题修改；补齐 popup 标题与底部链接的中英文案；切换中文后已打开页面的卡片/图表标题即时切换。
- 页面内设置与扁平化 UI：页头恢复“设置”按钮，弹窗仅调整语言（English/简体中文）与主题（自动/浅色/深色），工具栏 popup 保留同样两项，布局仍在页头编辑布局；全站改为零圆角、无模糊阴影的扁平面板，8 项 KPI 卡片按原插件分色（左侧 4px 色条与数值同色）；Chrome 158 headless 离线 gallery 验证弹窗/保存/即时重绘/KPI 分色/零圆角，全量测试 153/153。
- KPI 2×4 与难度趋势系列开关：8 项 KPI 卡片在桌面改为 4 列 2 行（窄于 800px 时 2 列 4 行），卡片更高、标签与数值字号更大；题目难度趋势新增“系列”chips 与可点击图例，独立隐藏/恢复平均难度与最高难度，状态写入 `cf_analytics_settings`，在切换粒度、刷新与 popup 保存后保持，隐藏系列从 tooltip 移除；Chrome 158 headless 离线 gallery 23 项冒烟全部通过，全量测试 153/153。
- 散点图横轴自适应单位（2026-12-21，随 `v1.3.1` 发布）：解题用时与内存散点图的横坐标不再显示毫秒/KB 原值，用时按 ms/s、内存按 B/KB/MiB 切换，刻度加 `hideOverlap`；横轴标题居中置于轴下方且容器底部留 28px，轴名不再被裁切；tooltip 使用同一套单位；中英文轴名为 `Solve Time`/`用时`、`Memory`/`内存`；全量测试 155/155，Chrome 158 离线 gallery 验证刻度、轴名与 tooltip（含中文）。
- 散点图横轴均匀刻度与每刻度竖线（2026-12-21，随 `v1.3.2` 发布）：用时与内存散点图的横轴改为从 0 起的等距刻度，每个刻度一条虚线竖直网格线；刻度数量按卡片实际像素宽度自适应（`getChartInnerWidth` 与容器 `clientWidth`，每格至少 64px、最多 7 格），标签宽度随格子调整且 `hideOverlap: false`，窄卡片下也不会互相压住；整条轴锁定单一单位（用时为 `s`，内存为 `KB` 或 `MiB`，跨 512 KiB 才用 MiB），不再出现 `0 ms / 2000 s` 或 `KB/MiB` 混排；新增 `formatAxisSeconds`/`formatAxisKibibytes`/`formatAxisMebibytes` 与 `buildScatterTicks`；全量测试 156/156，Chrome 158 离线 gallery 验证（`0 s…6000 s` 与 `0 KB…784 KB`，每个刻度均有竖线）。
- 散点图横轴自适应单位已随 2026-12-21 的稳定 `v1.3.1` 发布，等距刻度与每刻度竖线随同日稳定 `v1.3.2` 发布（均 `SKIP_AMO_SUBMIT=true`，仅正式 GitHub Release），发布说明见 [`docs/releases/v1.3.1.md`](docs/releases/v1.3.1.md) 与 [`docs/releases/v1.3.2.md`](docs/releases/v1.3.2.md)。
- 设置写入串行化与渐进拆分 Phase 1（2026-12-21，`v1.3.2` 之后 main 未发布）：`src/settings.js` 的 `update(patch)` 通过模块级 Promise 队列串行执行读-合并-写，避免极快速连续更新交错而丢 patch；单次失败仍拒绝当前调用，但不阻塞后续队列，legacy `localStorage` 分支、存储键和 schema 不变。`tests/settings.test.mjs` 新增延迟存储并发回归；对照实测旧实现最终仅剩 `{"base":1,"c":3}`，队列实现保留 `base/a/b/c` 全部字段。全量测试 157/157。后续 `content.js` 拆分的状态所有权与 `createX(ctx)` 契约见 [`2026-12-21-content-refactor-contract.md`](docs/superpowers/specs/2026-12-21-content-refactor-contract.md)，本阶段尚未抽出新模块。
- content.js 渐进拆分 Phase 2：坐标轴试点（2026-12-21，`v1.3.2` 之后 main 未发布）：新建 `src/chart-axis.js`（UMD `globalThis.CFChartAxis`），抽出 `getTooltipStyle`/`getTitleStyle`/`categoryAxis`/`valueAxis`/`buildScatterTicks`/`xTicksAxisFormatter` 六个纯助手；content.js 保留薄包装并注入格式化器映射，manifest.json 与离线 gallery 在 content.js 之前加载新模块；新增 `tests/chart-axis.test.mjs` 行为断言（样式、轴合并、刻度数学、单位锁定、空数据、格式化器映射），`tests/theme.test.mjs` 散点断言改为委托验证；全量测试 164/164，Chrome 158 headless 离线 gallery 冒烟 33 控件、两张散点图刻度/竖线/tooltip 与抽取前一致、无 console error；后续 Phase 3/4（设置弹窗、导出弹窗、系列开关、布局库）按契约逐簇推进。
- content.js 渐进拆分 Phase 3：设置弹窗与数据导出弹窗抽离（2026-12-21，`v1.3.2` 之后 main 未发布）：新建 `src/settings-modal.js`（`CFSettingsModal`）与 `src/data-export-modal.js`（`CFDataExportModal`），content.js 由 4506 行降到约 3883 行并保留四个 open/close 薄委托；修复抽离遗留的三处外层作用域引用与 `Assignment to constant variable`；新增 `tests/modals.test.mjs`，`tests/data-export.test.mjs`、`tests/theme.test.mjs`、`tests/gallery.test.mjs`、`tests/release.test.mjs` 源码断言改读新模块；全量 169/169、`web-ext lint` 0/0/19、Chrome 158 headless 离线 gallery 弹窗冒烟 16/16；后续 Phase 4（难度趋势系列开关、布局库与控件库）按契约推进。
- content.js 渐进拆分 Phase 4：难度趋势系列开关与控件库弹窗抽离（2026-12-21，`v1.3.2` 之后 main 未发布）：新建 `src/growth-rating-series.js`（`CFGrowthRatingSeries`，纯逻辑：normalize/isVisible/legendSelected/withKey/fromLegend/chipActive/chipKeyForDataKey，不触 DOM 或存储）与 `src/library-modal.js`（`CFLibraryModal`，`createLibraryModal(ctx)` 返回 `{ open, close }`，预览 ECharts 实例与 dispose 生命周期留在模块内），content.js 由 3883 行降到约 3781 行并保留 `openLibraryModal`/`closeLibraryModal` 与系列开关助手薄委托；新增 `tests/growth-rating-series.test.mjs`（6 个）与 `tests/modals.test.mjs` 三个控件库测试；全量 178/178、`node --check` 通过、`web-ext lint` 0/0/19、Chrome 158 headless 离线 gallery 控件库冒烟 14/14 与系列开关冒烟 9/9。
- 浏览器回归 e2e 与导出弹窗 i18n 修复（2026-12-21，`v1.3.2` 之后 main 未发布）：新增 `scripts/e2e-gallery.mjs`（零 npm 依赖，直连 Chrome/Edge headless 的 CDP），打开 `dev/widget-gallery.html` 后真实驱动 DOM 跑 9 项检查——33 个控件与 canvas、设置弹窗外观与保存（主题/语言落盘 + 面板背景重绘）、控件库、难度趋势系列 chips、数据导出预览与真实 `.md` 下载、全程无 console/运行时错误；找不到浏览器时退出码 2 便于跳过，支持 `CHROME_PATH` 与 `E2E_CHROME_ARGS`（CI 容器传 `--no-sandbox`）。新增 `.github/workflows/tests.yml`（push main / PR 跑单元测试 + 语法检查 + 浏览器 e2e 两个 job），`release.yml` 的 build 在打包前也跑 e2e。e2e 立刻抓到真实缺陷：`src/data-export-modal.js` 抽离时漏接 `i18n`，导出预览恒显示“生成报告失败/Unable to generate the report.”且下载按钮变灰；改为从 `ctx.i18n` 取翻译（content.js 注入 `i18n: { translate: ... }`），并加 `tests/modals.test.mjs` 回归断言。另修正 e2e 的环境假设：主题只能按面板背景色比对（`applyWrapperTheme` 不写 data-*），下载事件必须用 `Browser.setDownloadBehavior` 并开 `eventsEnabled`。全量测试 180/180，e2e 9/9。
- Codeforces API 限流退避与缓存 TTL（2026-12-21，`v1.3.2` 之后 main 未发布）：四个 API 调用（`problemset.problems`、`contest.list`、`user.status`（全量/分页）、`user.rating`）统一走 `fetchApiJson`，遇到 429/502/503/504、短窗口 “Call limit exceeded…Try again in N minutes”、网络错误时按 1.2s、3s 退避重试两次，`per hour`/`per day` 的长窗口配额不重试而是直接回退缓存；退避期间用 `flashStatus` 提示具体原因（新增中英文 `apiBusy`/`apiRateLimited`），最终失败时错误卡片与 toast 带 HTTP 状态（403/429 单独提示限流）；本地档案新增 2 分钟 TTL（`PROFILE_TTL_MS`），重复打开刚加载过的个人页不再多打一次 `user.status` + `user.rating`，目录缓存仍为 7 天。新增 `tests/api-retry.test.mjs`（7 项，vm 载入 content.js 后经只读探针 `globalThis.__CF_INTERNALS__` 验证重试/放弃/TTL/文案），全量 187/187，e2e 9/9。
- 控件库弹窗无障碍（2026-12-21，`v1.3.2` 之后 main 未发布）：`src/library-modal.js` 的弹窗容器改为 `role="dialog"` + `aria-modal="true"` + `aria-labelledby="cf-library-title"` + `tabindex="-1"`，控件列表 `role="list"`、每张卡 `role="listitem"`；新增 Escape 关闭、Tab/Shift+Tab 焦点循环（`focusables()` 只计可见且未被禁用的控件）、关闭后焦点还原到打开前的元素，打开时把焦点放进第一个“添加”按钮（没有则关闭按钮）。新增 `tests/library-modal-a11y.test.mjs`（4 项）与 e2e 中的 dialog 语义/焦点准入/Tab 环绕/Escape 关闭/焦点还原断言，全量 191/191，e2e 9/9。
- v1.3.3 发布（2026-12-21）：`main` 上的 Phase 2–5 模块拆分、API 限流退避与 2 分钟档案 TTL、控件库无障碍、设置串行化、导出作用域清理修复一并作为维护版本发布；tag `v1.3.3`（提交 `18eb5a2`）、Release run `50796374562` 全绿，GitHub Release 三资产齐全（`cf-analytics-next-1.3.3.zip` SHA-256 `baf0eb99…`），`SKIP_AMO_SUBMIT=true` 跳过 AMO；全量测试 197/197，e2e 9/9。详见 [`docs/releases/v1.3.3.md`](docs/releases/v1.3.3.md)。
- 详见 [`docs/releases/v1.3.0.md`](docs/releases/v1.3.0.md)、[`privacy-policy.md`](privacy-policy.md)、[`docs/firefox-adaptation.md`](docs/firefox-adaptation.md) 11.27、11.30、11.31、11.34、11.38、11.39 与后端测试（`tests/settings.test.mjs`、`tests/firefox-port.test.mjs`、`tests/theme.test.mjs`、`tests/release.test.mjs`）。