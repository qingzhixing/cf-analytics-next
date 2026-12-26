<div align="center">

<img src="icons/icon.png" width="88" height="88" alt="Codeforces Analytics Next icon">

# Codeforces Analytics Next

**把 Codeforces 个人主页变成一块数据分析面板。**<br>
**Turn any Codeforces profile into a single analytics dashboard.**

[简中](#简中) · [English](#english)

[![CI](https://github.com/qingzhixing/cf-analytics-next/actions/workflows/tests.yml/badge.svg)](https://github.com/qingzhixing/cf-analytics-next/actions/workflows/tests.yml)
[![Release](https://img.shields.io/github/v/release/qingzhixing/cf-analytics-next?label=release&color=blue)](https://github.com/qingzhixing/cf-analytics-next/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Manifest V3](https://img.shields.io/badge/manifest-v3-success)
![Platform](https://img.shields.io/badge/platform-Chrome%20%7C%20Edge%20%7C%20Firefox%20140%2B-informational)
[![Microsoft Edge Add-ons](https://img.shields.io/badge/Microsoft%20Edge%20Add--ons-v1.3.4-success)](https://microsoftedge.microsoft.com/addons/detail/kblliidhgjobfhaaojhkbfhmdinllcnj)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox%20Add--ons-v1.3.4-orange)](https://addons.mozilla.org/firefox/addon/codeforces-analytics-next/)

<a href="store/assets/screenshot-1-dashboard-1280x800.png"><img src="store/assets/screenshot-1-dashboard-1280x800.png" width="820" alt="Dashboard: KPI header and widget dashboard on a Codeforces profile"></a>
<br>
<a href="store/assets/screenshot-2-library-1280x800.png"><img src="store/assets/screenshot-2-library-1280x800.png" width="404" alt="Widget library with live previews"></a>
<a href="store/assets/screenshot-4-dark-1280x800.png"><img src="store/assets/screenshot-4-dark-1280x800.png" width="404" alt="Dark theme"></a>

<sub>当前界面截图（1280×800，点击查看原图）；完整素材见 [`store/`](store/README.md)。</sub>

</div>

---

## 简中

### 功能

- **单页仪表盘 + KPI 顶栏**：8 张分色 KPI 卡片（总提交、已解决、参赛场次、最高 Rating、平均难度、AC 率、最长连续天数、所得分数）下方是一块可自定义的控件仪表盘，默认显示 9 个常用控件，全部控件共 33 个。改动某张卡片的选项只重绘该卡片，页面滚动位置不变。
- **控件库与布局编辑**：页头「编辑布局」进入 6 列自由网格：拖动卡片换位，拖动任意边缘或四角调整宽高（各控件有最小尺寸），拖动时宽度会自动吸附到 1/3·1/2·2/3·整宽，高度会自动吸附到 160–640px 的 40px 档位（编辑条不显示预设按钮）；共享边界上的分隔条会按组联动同一侧的所有接触卡片（例如上方两张半宽卡片与下方一张整宽卡片一起缩放），而不是单张小卡对一张大卡。拖动期间其他卡片保持静止、原位置显示半透明占位快照，松手后一次性打包并按保序重力只上移可上移的卡片，不越过原本位于上方的大卡片；初始高度与吸附档位对齐，缩放过程中图表实时重排，未解决题目列表在卡片内滚动；图表标签列宽会随卡片宽度收缩，窄卡片自动减少可见条数；标签与弱点的横向条形图按整数行滚动（滚轮时可见条数保持不变），拖动滚动条手柄可改变可见条数；编辑条只保留拖拽把手与右上角隐藏按钮；布局随设置持久化。
- **按指标拆分的图表**：四个周期趋势控件（解题与提交、题目难度、AC 率、参赛场次，支持 14 天 / 月 / 季度粒度），难度分布、标签、弱点分析、判定、解题速度、每题尝试次数、参赛类型、错误诊断、用时与内存散点图、活跃时段、累计解题、语言与平均难度双轴图；适用之处提供条形 / 饼图 / 横向条形视图。饼图保留前 8 片，只把最小的尾部并入 Other（不超过总量 5%），图例里缩进列出被合并的切片。
- **Rating 轨迹与表现分**：官方 Rating（实线）、模拟 VP Rating（虚线）与表现分标记同轴显示；按 MLE 模型估算表现分（至少 3 道计分题），悬停时间轴任意位置查看最近一场比赛的排名、解题时间与模拟 Rating，包括仅模拟 Rating 的 VP 点。点击比赛打开复盘抽屉，列出赛中通过、赛后补题与未解错题。
- **时间切片与下钻**：点击某个周期查看当期题目抽屉，框选多个周期对全部分布做切片，KPI 与趋势控件保持全局口径。
- **暗色模式与中英双语**：默认跟随系统主题，可固定为浅色 / 深色；界面支持简体中文与英文，可在工具栏弹窗或页头「设置」中切换，已打开的页面即时重绘。
- **两种导出**：「分享」把当前仪表盘整页导出为一张高清 PNG（离屏 1200px 舞台渲染，不重建、不闪动可见仪表盘）；「导出数据」按所选时期生成 Markdown 学习报告（概览、分期统计、难度、判定、标签、语言、比赛与可选题目 CSV），报告只在本地生成，扩展不上传数据、不调用任何 AI 服务。
- **本地缓存与增量刷新**：公开数据缓存在页面 IndexedDB（`cf-analytics-next-cache`，最多 5 个 handle），再次打开先渲染缓存、只拉取最新一页并增量重算；刷新失败时保留已渲染的图表。
- **零配置**：纯原生 JavaScript + Manifest V3，无构建步骤、无 npm 依赖、无后台 service worker；Node.js 只用于可选测试与发布脚本。

### 安装

Microsoft Edge Add-ons 已上架：[安装 Codeforces Analytics Next](https://microsoftedge.microsoft.com/addons/detail/kblliidhgjobfhaaojhkbfhmdinllcnj)（v1.3.4，2026-12-22 审核通过）；Firefox Add-ons（AMO）已上架：[安装 Codeforces Analytics Next](https://addons.mozilla.org/firefox/addon/codeforces-analytics-next/)（v1.3.4，2026-12-22 审核通过）；Chrome Web Store 准备中。

**从源码临时加载**（不需要构建）：

1. `git clone https://github.com/qingzhixing/cf-analytics-next.git`
2. **Chrome / Edge**：打开 `chrome://extensions`（或 `edge://extensions`），开启开发者模式，点击「加载已解压的扩展程序」，选择仓库根目录。
3. **Firefox 140+**：打开 `about:debugging#/runtime/this-firefox`，点击「临时加载附加组件」，选择根目录的 `manifest.json`。
4. 打开任意 Codeforces 个人主页（例如 `https://codeforces.com/profile/tourist`），仪表盘会自动出现在个人资料下方。

**离线体验全部控件**：直接在浏览器中打开 [`dev/widget-gallery.html`](dev/widget-gallery.html)，无需服务器、安装扩展或联网，内置合成数据一次渲染全部 33 个控件。

Firefox 也可从 AMO 永久安装（当前 v1.3.4），或使用签名构建；从源码加载的方式见上。最新稳定包见 GitHub Release [v1.4.0](https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.4.0)。

### 支持平台

| 平台 | 页面 | 说明 |
| --- | --- | --- |
| Chrome | `https://codeforces.com/profile/<handle>` | Manifest V3，Chrome 110+ |
| Edge | 同上 | 与 Chrome 共用同一份扩展包 |
| Firefox | 同上 | Firefox 140+，从 AMO 安装（v1.3.4）或签名后永久安装 |

不支持：Team 页、题目页、比赛页，以及需要额外权限的页面。

### 验证与开发

```bash
node --test tests/*.test.mjs          # 单元测试（当前 233 项）
node scripts/e2e-gallery.mjs          # 浏览器回归：无头 Chrome/Edge 打开离线控件页，驱动真实 DOM
node scripts/e2e-firefox.mjs          # Firefox 回归：headless Firefox 经 WebDriver BiDi 跑离线控件页
node scripts/e2e-profile.mjs          # 真实个人主页冒烟：加载扩展并读取真实 Codeforces 公开 API
npx --yes web-ext lint --source-dir . # 0 errors / 0 notices / 19 warnings
```

`scripts/e2e-gallery.mjs` 需要本机安装 Chrome/Edge（可用 `CHROME_PATH` 指定，容器里加 `E2E_CHROME_ARGS=--no-sandbox`，未安装浏览器时退出码 2）；`scripts/e2e-firefox.mjs` 需要 Firefox 162+（`FIREFOX_PATH` 指定，未安装时退出码 2）；`scripts/e2e-profile.mjs` 需要能加载未打包扩展的 Chrome for Testing / Chromium / Edge（branded Chrome 137+ 会忽略 `--load-extension`），默认在 `https://codeforces.com/profile/tourist` 上用本地页面壳拦截真实页面、调用真实公开 API；设置 `PROFILE_SMOKE_LIVE=1` 才会请求真实页面（当前可能被 Cloudflare 拦截）。其余检查：`node --check content.js popup.js src/*.js`；商店素材用 `scripts/store-shots/` 重新截取，见 [store/README.md](store/README.md)。

---

## English

### Features

- **One dashboard, KPI header first**: eight color-coded KPI cards (total submissions, solved, contests, highest rating, average difficulty, AC rate, longest streak, points) above a single customizable widget dashboard. Nine common widgets are shown by default out of 33. Changing a card control redraws only that card and keeps the page scroll position.
- **Widget library and layout editor**: Edit layout in the header opens a six-column free grid: drag cards to swap positions, drag any edge or corner to resize (each widget enforces a minimum size; while dragging, width snaps to 1/3, 1/2, 2/3 or full and height snaps to 160–640px in 40px steps, with no preset buttons in the edit bar). A shared boundary resizes every touching card on that side as a group (for example two half-width cards above one full-width card move together) instead of pairing one small card with one large card. While dragging, other cards stay still and a translucent snapshot marks the original slot; on drop the layout packs once and ordered gravity moves eligible cards upward without crossing a card that was originally above them. Initial heights line up with the snap presets, charts reflow live during resize, unsolved problem lists scroll inside the card, chart label columns shrink with the card width, narrow cards show fewer rows; tags and weakness horizontal bars scroll by whole rows (the visible row count stays steady under the wheel) and their slider handles resize the visible rows; the edit bar keeps only the drag handle and a top-right hide button; and the layout persists.
- **Widgets split by metric**: four trend widgets (solved & submissions, problem rating, AC rate, contest activity; 14-day, monthly or quarterly granularity), rating distribution, tags, weakness analysis, verdicts, solve speed, attempts per solved problem, participant types, error diagnosis, solve-time and memory scatters, time of day, cumulative solved, and language usage with average difficulty; bar, pie and horizontal variants where they make sense. Pie charts keep the top 8 slices and merge only the smallest tail into Other (at most 5% of the total), with indented breakdown rows in the legend.
- **Rating trajectory and performance**: official rating (solid), simulated VP rating (dashed) and performance markers share one axis; performance is estimated with the MLE model (at least three rated problems). Hovering anywhere along the timeline shows the nearest contest's rank, solve time and simulated rating, including simulated-only VP points. Click a contest for a replay drawer of live solves, upsolves and wrong attempts.
- **Time slicing and drill-downs**: click a period for its problem drawer, or brush several periods to slice every distribution while KPIs and trends stay global.
- **Dark mode and two languages**: follows the system theme with a permanent Auto/Light/Dark override; the interface is available in English and Simplified Chinese from the toolbar popup or the page header's Settings dialog, and open pages redraw immediately.
- **Two exports**: Share turns the dashboard into one high-resolution PNG rendered on an offscreen 1200px stage without rebuilding or flashing the visible dashboard; Export data builds a Markdown study report for the selected period (overview, period statistics, difficulty, verdicts, tags, languages, contests and optional problem CSVs). Reports are built locally: the extension never uploads them and never calls an AI service.
- **Local cache and incremental refresh**: public data is cached in the page's IndexedDB (`cf-analytics-next-cache`, up to five handles); revisits render the cache first, fetch only the newest page and recompute incrementally, and keep the rendered charts when a refresh fails.
- **Zero configuration**: plain JavaScript and Manifest V3 with no build step, no npm dependencies and no background service worker; Node.js is only needed for the optional tests and release scripts.

### Installation

Available on Microsoft Edge Add-ons: [install Codeforces Analytics Next](https://microsoftedge.microsoft.com/addons/detail/kblliidhgjobfhaaojhkbfhmdinllcnj) (v1.3.4, approved 2026-12-22), and on Firefox Add-ons (AMO): [install Codeforces Analytics Next](https://addons.mozilla.org/firefox/addon/codeforces-analytics-next/) (v1.3.4, approved 2026-12-22). The Chrome Web Store listing is in progress.

**Load from source** (no build step):

1. `git clone https://github.com/qingzhixing/cf-analytics-next.git`
2. **Chrome / Edge**: open `chrome://extensions` (or `edge://extensions`), enable Developer mode, click **Load unpacked** and pick the repository root.
3. **Firefox 140+**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `manifest.json` in the repository root.
4. Visit any Codeforces profile (for example `https://codeforces.com/profile/tourist`); the dashboard appears below the profile content.

**Try every widget offline**: open [`dev/widget-gallery.html`](dev/widget-gallery.html) directly — no server, install or network — to render all 33 widgets from bundled synthetic data.

A permanent Firefox install is available from AMO (v1.3.4), or from a signed build; loading from source is described above. The latest stable package is GitHub Release [v1.4.0](https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.4.0).

### Supported platforms

| Platform | Page | Notes |
| --- | --- | --- |
| Chrome | `https://codeforces.com/profile/<handle>` | Manifest V3, Chrome 110+ |
| Edge | same | shares the same package as Chrome |
| Firefox | same | Firefox 140+; install from AMO (v1.3.4) or use a signed build for a permanent install |

Not supported: team pages, problem pages, contest pages, and pages that would need additional permissions.

### Checks and development

```bash
node --test tests/*.test.mjs          # unit suite (233 tests today)
node scripts/e2e-gallery.mjs          # browser regression on the offline gallery (Chrome/Edge headless)
node scripts/e2e-firefox.mjs          # Firefox regression via WebDriver BiDi on the offline gallery
node scripts/e2e-profile.mjs          # profile smoke: load the extension and fetch the real public Codeforces API
npx --yes web-ext lint --source-dir . # 0 errors / 0 notices / 19 warnings
```

`scripts/e2e-gallery.mjs` needs a local Chrome/Edge (`CHROME_PATH` if it lives elsewhere, `E2E_CHROME_ARGS=--no-sandbox` in containers, exit code 2 when no browser is installed); `scripts/e2e-firefox.mjs` needs Firefox 162+ (`FIREFOX_PATH` if it lives elsewhere, exit code 2 when Firefox is unavailable); `scripts/e2e-profile.mjs` needs a browser that loads unpacked extensions (Chrome for Testing, Chromium or Edge; branded Chrome 137+ ignores `--load-extension`). It loads `https://codeforces.com/profile/tourist` against a local page shell by default and fetches the real public API; `PROFILE_SMOKE_LIVE=1` requests the real page instead (currently often blocked by Cloudflare). Also run `node --check content.js popup.js src/*.js`. Store screenshots are regenerated by `scripts/store-shots/`; see [store/README.md](store/README.md).

---

## 📁 项目结构 / Project structure

```text
cf-analytics-next/
├── manifest.json          # MV3 清单 / 版本源（唯一）
├── content.js             # 内容脚本：状态源、数据加载、缓存、仪表盘渲染（导出/等高/布局编辑在 src/）
├── src/                   # 加载在 content.js 之前的 UMD 模块（顺序见 manifest）
├── popup.html / popup.js  # 工具栏设置（语言、主题）
├── _locales/ icons/ lib/  # 文案、图标、随包内置的 ECharts 与 html2canvas
├── dev/                   # 离线控件测试页 widget-gallery.html 与商店截图舞台页 store-demo.html
├── tests/                 # node --test 单元测试
├── scripts/               # 发布助手、e2e、商店素材截图（scripts/store-shots/）
├── store/                 # 商店文案（listing-en.md / listing-zh.md）与素材（assets/ 中文界面、en/ 英文界面）
├── docs/                  # 发布指南、设计与计划、踩坑笔记、各版本发布说明
├── EDGE-STORE.md          # Chrome / Edge 提交操作手册
├── SUPPORT.md             # 反馈入口与问题排查说明
└── privacy-policy.md      # 隐私政策（三个商店共用）
```

## 📚 文档

文档索引与「按任务找文档」的入口见 [docs/README.md](docs/README.md)。常用入口：

- [版本与发布流程](docs/versioning.md) — 什么时候开 RC、什么时候动 manifest、tag 怎么打。
- [Chrome Web Store / Edge 提交手册](EDGE-STORE.md) 与 [Firefox AMO 发布指南](docs/amo-release.md)。
- [商店文案与素材](store/README.md) — 中英文 listing 与截图生成脚本。
- [各版本发布说明](docs/releases/) — 由发布流程直接使用。
- [待办与已完成记录](TODO.md)。
- [支持与反馈](SUPPORT.md) — 问题统一提交到 [GitHub Issues](https://github.com/qingzhixing/cf-analytics-next/issues)，模板与排查说明见支持文档。

## 许可

MIT，保留原作者 Wentao Tong 的版权与 qingzhixing 的 fork 版权，见 [LICENSE](LICENSE)。

**Fork 声明**：Codeforces Analytics Next 是 [Codeforces Analytics (Pro Max)](https://github.com/tongwentao/codeforces-analytics-extension)（原作者 Wentao Tong，MIT）的独立 fork，由 [qingzhixing](https://github.com/qingzhixing) 独立维护，与原作者无隶属或背书关系。上游仓库已归档不再维护。Firefox 使用独立扩展 ID `cf-analytics-next@qingzhixing.dev`。

> **Fork note**: Codeforces Analytics Next is an independent fork of [Codeforces Analytics (Pro Max)](https://github.com/tongwentao/codeforces-analytics-extension) by Wentao Tong (MIT), maintained independently by [qingzhixing](https://github.com/qingzhixing) with no affiliation with or endorsement by the original author. The upstream repository is archived. Firefox uses the dedicated extension ID `cf-analytics-next@qingzhixing.dev`.
