# Codeforces Analytics Next 项目约定

给后续 agent / 对话的入口。先读本文件，再按「按任务找文档」跳转具体文档。

## 这是什么

Codeforces Analytics Next 是 Codeforces Analytics (Pro Max)（原作者 Wentao Tong，MIT）的**独立 fork**，由 qingzhixing 维护。它把 Codeforces 个人主页变成一块数据分析面板：单一仪表盘 + 8 项 KPI 顶栏、33 个可配置控件、控件库弹窗、布局编辑（6 列自由网格：拖拽换位 / 任意边缘与四角缩放 / 拖动时吸附 1/3·1/2·2/3·整宽宽度与 160–640px（40px 一档）高度预设 / 隐藏 / 重置 / 顶部自动收拢；各控件有最小尺寸，图表标签列宽随卡片宽度收缩；编辑条只保留拖拽把手与右上角隐藏按钮，标签/弱点横向条形图按整数行滚动并可用滚动条手柄调整可见条数）、四种周期趋势、Rating 与表现时间轴、时间切片与题目抽屉、深色主题、中英双语、高清 PNG 分享与 Markdown 学习数据导出。

技术形态：**纯原生 JavaScript + Manifest V3**，无构建步骤、无 npm 运行时依赖、无后台 service worker；随包内置 ECharts、GridStack 与打过补丁的 html2canvas。Node.js 只用于测试与发布脚本。Firefox 用独立扩展 ID `cf-analytics-next@qingzhixing.dev`。

## 目录约定

- `manifest.json` — MV3 清单，同时是**唯一版本源**；`src/` 下模块的加载顺序也写在这里。
- `content.js` — 内容脚本：唯一状态源、数据加载与缓存、仪表盘与控件渲染；离屏导出编排、GridStack 布局参数/旧布局迁移、布局编辑控件已拆到 `src/export-stage.js`、`src/layout-grid.js`、`src/layout-editor.js`（ctx 注入见契约文档；原 `src/row-heights.js` 已由 GridStack 网格取代）。体量仍大，是渐进拆分的对象。
- `src/` — 自定义 UMD 模块（`globalThis.CF*`），必须在 `content.js` 之前加载；新增或移动模块要同步 `manifest.json` 的 `content_scripts[].js` 顺序，以及 `dev/widget-gallery.html` 的脚本顺序。
- `popup.html` / `popup.js` — 工具栏设置（语言、主题）。
- `_locales/` — `en`、`zh_CN` 清单文案；`icons/`、`lib/` — 图标与随包库。
- `dev/` — `widget-gallery.html`（离线渲染全部 33 个控件，喂合成数据）与 `store-demo.html`（商店截图用的离屏舞台页）。
- `tests/` — `node --test` 套件；`scripts/` — 发布助手、`e2e-gallery.mjs`（Chrome/Edge）与 `e2e-firefox.mjs`（Firefox WebDriver BiDi）浏览器回归、`store-shots/` 商店素材截取。
- `store/` — 商店文案（`listing-en.md`、`listing-zh.md`）与素材（`assets/` 中文界面、`en/` 英文界面）。
- `docs/` — 指南、计划、踩坑笔记与各版本发布说明，索引见 [docs/README.md](docs/README.md)。
- `EDGE-STORE.md` — Chrome / Edge 提交操作手册；`privacy-policy.md` — 三个商店共用的隐私政策。

## 每次改动都要过的门

```bash
node --check content.js popup.js src/*.js dev/*.js scripts/*.mjs
node --test tests/*.test.mjs          # 单元套件
node scripts/e2e-gallery.mjs          # 浏览器回归：无头 Chrome/Edge 打开离线控件页
npx --yes web-ext lint --source-dir . # 期望 0 errors / 0 notices / 少量 warnings
git diff --check
```

- `e2e-gallery.mjs` 找不到浏览器时退出码 2（视为跳过）；容器里加 `E2E_CHROME_ARGS=--no-sandbox`；`CHROME_PATH` 指定浏览器。
- 本机装有 Firefox 162+ 时可加跑 `node scripts/e2e-firefox.mjs`（离线控件页 8 项检查；`FIREFOX_PATH` 指定，未安装时退出码 2）；CI 只跑 Chromium headless。
- 改界面后除单元测试外，务必用 `dev/widget-gallery.html` 或 `scripts/store-shots/` 亲眼确认渲染结果，不要只看断言。
- 提交前同步文档：行为变化进 `TODO.md` 的已完成记录与对应 `docs/` 文档；商店文案变化进 `store/listing-*.md`；界面变化要重新生成 `store/` 素材。

## 版本与发布

- 唯一版本源是 `manifest.json` 的 `version`；稳定 tag `vX.Y.Z` 必须与之完全一致，预发布 tag 为 `vX.Y.Z-rc.N`（manifest 不写 `-rc`）。已推送的 tag 不可移动或复用。
- 详细规则、RC 与稳定版的分界、AMO / 商店提交时机见 [docs/versioning.md](docs/versioning.md)。
- 发布说明放在 `docs/releases/<tag>.md`，工作流会在文件存在时把它作为 GitHub Release 正文；稳定版必须提供。

## 按任务找文档

| 任务 | 先读 |
| --- | --- |
| 改版本号、发 RC / 正式版、打 tag | [docs/versioning.md](docs/versioning.md) |
| 提交 Firefox AMO、改签名或隐私政策同步 | [docs/amo-release.md](docs/amo-release.md) |
| 首次上架 Chrome Web Store / Microsoft Edge | [EDGE-STORE.md](EDGE-STORE.md)、[docs/chrome-edge-release.md](docs/chrome-edge-release.md) |
| 补交已发布的稳定版到 AMO | Actions 手动触发 `.github/workflows/amo-submit.yml`（输入 `tag`，如 `v1.3.4`）；说明见 [docs/amo-release.md](docs/amo-release.md) 第 5 节 |
| 更新已上架的 Edge 版本 | Actions 手动触发 `.github/workflows/edge-upload.yml`；说明见 [docs/chrome-edge-release.md](docs/chrome-edge-release.md) 第 6 节 |
| 改商店文案或重拍素材 | [store/README.md](store/README.md)、`store/listing-*.md` |
| 继续 `content.js` 拆分 | [docs/superpowers/specs/2026-12-21-content-refactor-contract.md](docs/superpowers/specs/2026-12-21-content-refactor-contract.md) |
| Firefox 兼容性细节 | [docs/firefox-adaptation.md](docs/firefox-adaptation.md) |
| 查历史踩坑 | [docs/attempts/](docs/attempts/) |

## 代码约定

- 不改行为就不改存储键：`cf_analytics_settings`（扩展 `storage.local`）与页面 IndexedDB `cf-analytics-next-cache` 是既有契约，迁移逻辑必须保留。
- 新增界面文案必须同时补 `src/i18n.js` 的中英文条目；测试会扫描未翻译键。
- 新增 `src/` 模块时：UMD + `globalThis.CF*` 命名、在 `manifest.json` 与 `dev/widget-gallery.html` 里按顺序加载、补一个 `tests/<module>.test.mjs`，并更新`tests/` 里对加载顺序有断言的用例。
- 图表实例统一走 `src/chart-lifecycle.js` 的 `chartRegistry`（`initChart` / `dispose` / `disposeChartsInScope` / `waitForAnimations`），不要直接 `echarts.getInstanceByDom(...).dispose()`。
- 零圆角、无模糊阴影的扁平视觉是设计约束；KPI 分色与左侧 4px 色条不要回退。
- 扩展不发起任何第三方请求、不调用 AI、不上传数据：新增网络调用前先看隐私政策与商店权限说明。

## 回复语言

面向维护者的文档与提交信息用简体中文；商店文案、README 的英文段与代码注释用英文。
