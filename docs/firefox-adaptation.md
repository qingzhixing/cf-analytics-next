# Firefox 适配知识库

> 状态：已实施并通过自动化测试与双浏览器 smoke 验证（Firefox 162.0.1 / Chrome 158.0.8127.108，2026-12-17）。2026-12-18 的三 Tab 新界面已提升 manifest 至 `1.2.0` 并作为 `v1.2.0-rc.1` 预发布，通过双浏览器 smoke（见 11.11）；随后主分支按反馈整合为周期数据/全局画像两 Tab（两 Tab 记录见 11.12），并继续调整选择记忆、单卡重绘与标签/弱点滚动饼图（两 Tab 交互的 Chrome smoke 见 11.13；单页控件仪表盘与编辑布局的 Chrome strict smoke 见 11.14；周成长拆分见 11.15；同行等高与控件库预览见 11.16；每题尝试次数/参赛类型分布拆分见 11.17；离线控件测试页与饼图尾部合并见 11.18；Rating 与表现时间轴悬浮与饼图 Other 图例明细见 11.19）。2026-12-19 当前单页控件仪表盘与最新交互已作为 `v1.2.0-rc.2` 预发布（仅 GitHub prerelease，不提交任何商店；验证与发布记录见 11.20）；随后 `v1.2.0-rc.3` 打包 content.js 四模块拆分与离线控件测试页状态修复，并已作为 GitHub prerelease 发布（见 11.21、11.22）；2026-12-19 将 Firefox 个人默认布局固化为项目默认布局（见 11.23），并纳入 v1.2.0-rc.4 候选；2026-12-19 已发布 v1.2.0-rc.4 与稳定 v1.2.0（AMO 版本 6888169 已提交待审核，隐私政策同步 HTTP 200，见 11.24）；2026-12-20 发布 v1.3.0-rc.1（学习数据导出）与 v1.3.0-rc.2（9 控件默认布局与默认英文，见 11.25–11.26），并将设置中心迁入工具栏 popup、把高清 PNG 导出改为离屏舞台（见 11.27），随后作为 v1.3.0-rc.3 候选（见 11.28）；rc.3 之后 `main` 上进一步将 popup 精简为仅语言与主题、把修改改为单次立即写入并补齐标题/链接文案，修复切换中文后页面栏目未同步的问题（见 11.29）；随后恢复页头设置按钮（仅语言/主题，popup 保留），并把界面改为零圆角、无模糊阴影的扁平风格、8 项 KPI 分色（见 11.30）；随后把 8 项 KPI 放大为桌面 2×4 网格（窄于 800px 为 2 列 4 行），并在题目难度趋势提供可记忆的平均/最高难度系列开关（见 11.31）；上述改动纳入 v1.3.0-rc.4 候选（见 11.32），并随 2026-12-20 的稳定 `v1.3.0` 发布为正式 GitHub Release（启用 `SKIP_AMO_SUBMIT=true`，跳过 AMO 提交与隐私政策同步，见 11.33）。2026-12-21 发布稳定 `v1.3.1`（散点图横轴自适应单位与轴标题居中，见 11.34、11.35），同样启用 `SKIP_AMO_SUBMIT=true`；`v1.3.1` 之后 `main` 上把散点图横轴改为等距刻度、锁定单一单位并为每个刻度画出虚线竖线（见 11.36），并随 2026-12-21 的稳定 `v1.3.2` 发布（见 11.37）；随后 `main` 完成设置写入串行化与 `content.js` 渐进拆分 Phase 1 契约，（见 11.38），并把坐标轴助手（见 11.39）与设置/数据导出弹窗（见 11.40）抽为独立 UMD 模块，尚未发布。2026-12-22 AMO 上的 `1.2.0` 审核通过并公开上架，`1.3.4` 已通过手动工作流提交并于当日审核通过（AMO 版本 `6906227`）；当前 `manifest.json` 为 `1.4.0`（候选 `v1.4.0-rc.7`，只发 GitHub prerelease），Firefox 离线控件页回归由 `scripts/e2e-firefox.mjs`（WebDriver BiDi，见 11.45）覆盖（12/12），Edge/Chromium 的离线回归由 `scripts/e2e-gallery.mjs` 覆盖（14/14）；真实 `codeforces.com` profile 页面与 `about:addons` 权限面板仍待手工复核（见第 11、12 节）。
> 相关设计：`docs/superpowers/specs/2026-12-17-firefox-adaptation-design.md`
> 实施计划：`docs/superpowers/plans/2026-12-17-firefox-adaptation.md`
> AMO 发布指南：`docs/amo-release.md`

## 1. 结论

本扩展是纯 Manifest V3 的 content script + popup：

- 没有 background / service worker；
- 无 `host_permissions`；`v1.3.0` 起仅申请 `storage` 权限保存界面设置；
- `popup.js` 使用 `browser`/`chrome` 的 i18n 与 storage API，`content.js` 通过 `src/settings.js` 使用同一 `storage.local`；popup、页头设置弹窗与已打开的 profile 页通过 `storage.onChanged` 同步，KPI 布局与难度趋势系列显隐也存于同一 `storage.local` 键；
- 页面数据请求是 `codeforces.com` 同源请求。

Firefox 适配已完成，不是重写：补齐 Gecko manifest 字段、`popup.js` 改用 `browser ?? chrome` 命名空间、把图片导出从 `data:` URL 改为 `canvas.toBlob` + Blob URL（实现抽到 `src/download.js`），并修补 `lib/html2canvas.min.js` 在 Firefox content script 下访问 about:blank iframe 触发的 `SecurityError`（见 3.8）。另外按用户要求完成了零构建重构：统计逻辑、图表目录、下载工具分别在 `src/analytics.js`、`src/chart-catalog.js`、`src/download.js`，测试在 `tests/`（Node 内置测试运行器）。

## 2. 本项目现状核查（2026-12-17，已实施）

| 位置 | 现状 | 处理 / Firefox 影响 |
|---|---|---|
| `manifest.json:8-18` | `browser_specific_settings.gecko`：id、strict_min_version 140.0、data_collection_permissions required none | 已加入（方案 A） |
| `manifest.json` | content script 仅匹配 `*://codeforces.com/profile/*`；js 顺序见 `manifest.json`：`lib/echarts.min.js`、`lib/gridstack-all.min.js`、`lib/html2canvas.min.js`、24 个 `src/*.js` 模块（含 `chart-axis.js`、`growth-rating-series.js`、`settings-modal.js`、`data-export-modal.js`、`library-modal.js`、`chart-lifecycle.js`、`export-stage.js`、`layout-grid.js`、`layout-editor.js`）、`content.js` | 已加入重构模块与 `src/settings.js`；`v1.3.0` 起 permissions 仅 `storage`，无 host_permissions |
| `popup.js` | `const ext = globalThis.browser ?? globalThis.chrome;`，通过 `CFI18n`、`CFTheme`、`CFSettings` 渲染语言/主题设置 | 已兼容 Firefox / Chrome；popup 与页头设置弹窗仅编辑语言与主题，控件布局仍在页头编辑布局 |
| `content.js:927-961` | init：同源 fetch `https://codeforces.com/api/user.status?handle=<profile>`；`status == "OK"` 才 `drawCharts`；`FAILED` 时静默结束；异常时 console.error + alert | 保持不改 |
| `src/settings.js` + `content.js` + `popup.js` | 设置保存到扩展 `storage.local` 键 `cf_analytics_settings`（不使用 `storage.sync`、不发起网络请求）；首次从页面 `localStorage` 迁移并删除旧键；popup 与页头设置弹窗只编辑语言/主题，布局仍在页头编辑布局，难度趋势系列显隐随设置保存，content 订阅变更重绘 | `v1.3.0` 起的实现；Firefox/Chrome 共用 |
| `src/export-stage.js`（`CFExportStage`，由 `content.js` 注入 ctx） | 导出：离屏 `#cf-export-stage`（fixed 左侧 -10000px、1200px 宽）渲染标题与可见控件、等待 ECharts 动画结束、html2canvas、`canvas.toBlob` + `downloadBlob`、finally 清理舞台并恢复按钮/视口 | 已改为 Blob 导出且不重绘/闪动可见页面；不依赖 data URL |
| `src/download.js` | `CFDownload`：`triggerDownload`、`downloadDataUrl`、`downloadBlob`（Blob URL + 挂载 `<a>` 后点击 + 1000ms revoke，支持注入 URL/timer/document 便于测试） | 新增；Firefox 导出走 `downloadBlob` |
| `lib/html2canvas.min.js` | 1.4.1；在 `toIFrame()` 中单处修补 `o.open()` 为 `(o.wrappedJSObject||o).open()` | 已修补，见 3.8；Chrome 回退原行为 |
| `lib/echarts.min.js` | 5.4.2（官方 npm 包，内置 zrender 5.4.3）；压缩包存在 1 处 Function 构造器关键字（lint：`DANGEROUS_EVAL`） | 实机渲染与导出均正常，未观察到 CSP/eval 报错 |
| `_locales/` | `en` + `zh_CN`，`default_locale: en` | 不改；popup 文案由 `src/i18n.js` 字典渲染，语言默认英文并可在 popup 或页头设置选择中文 |
| `content.js`（`initDashboardContainer`） | 容器挂载到 `#pageContent` 内（与上游 / 1.0.0 一致）；`v1.1.0-rc.1` 曾改为 `document.body` 顶层全宽，正式 `1.1.0` 按反馈恢复 | 恢复页面内容列宽度；1.1.0 起图表/占位卡片上下内边距统一为 `2em` |

## 3. Firefox MV3 关键规则（与本扩展相关）

### 3.1 主机权限与 content script

- Firefox MV3 中 content script 只有在扩展获得对应主机权限后才会执行。
- Firefox 127+ 会在安装提示中列出 `host_permissions` 和 `content_scripts` 里的域名，并在安装时授予；用户之后可随时撤销。
- 本扩展的 manifest 没有显式 `host_permissions`；`content_scripts.matches` 已表达需要的站点范围。除非测试发现同源 API 请求被拦，否则不需要额外申请更大的主机权限。

### 3.2 CORS / fetch

- Firefox 101+ 的 MV3 content script 与页面遵循相同 CORS 规则；只有后台脚本具有跨域特权。
- 本项目 fetch 目标与页面同为 `codeforces.com`，属于同源请求，因此无需迁移到 background 代发请求。

### 3.3 background

- Firefox MV3 使用 background event page，而不是 Chrome 的 service worker。
- 本扩展没有 background，不涉及该差异。

### 3.4 i18n

- Firefox 提供 `browser.i18n`；`chrome.i18n` 在 Firefox 中通常也以兼容形式存在，但不应依赖。
- 已采用写法：`const ext = globalThis.browser ?? globalThis.chrome; ext.i18n.getMessage(...)`。

### 3.5 CSP / eval

- MV3 扩展上下文禁止 `eval` / `new Function`（MDN Content scripts 文档明确说明 content script 中不可用）。
- Firefox 162.0.1 实机加载后 ECharts 5.4.2 图表渲染、设置、导出均正常，未出现 CSP/eval 报错；web-ext lint 仍对 `lib/echarts.min.js:45` 报 1 条 `DANGEROUS_EVAL` warning（Function 构造器），属于未触发的 vendor 分支，已在 AMO reviewer notes 说明。
- 若未来升级 ECharts 后出现 CSP 错误，记录完整报错定位到具体 vendor 调用，再决定更换版本或处理 load 策略。

### 3.6 持久化

- `v1.3.0` 起界面设置保存在扩展 `storage.local`（键 `cf_analytics_settings`，含语言、主题、控件布局与难度趋势系列显隐）：popup、页头设置弹窗与 profile 页共享同一份数据，不使用 `storage.sync`，也不发送到网络；需在 `manifest.json` 声明 `storage` 权限。
- 首次运行仍读取页面源下的旧 `localStorage` 键 `cf_analytics_settings`，写入 `storage.local` 后删除旧键；此后以 `storage.local` 为唯一来源。
- `storage.onChanged` 驱动已打开的 profile 页即时重绘；Firefox 的 `browser.storage` 忽略回调、返回 Promise，`src/settings.js` 同时兼容 Promise 与回调风格的 `chrome.storage`。
- 页面源下的 `localStorage` 仍只用于旧设置的一次性迁移，不再是当前设置的存放位置。

### 3.7 图标

- 现有 16/32/48/96/128 图标 Firefox 可接受；16/32/48 使用简化的品牌稿，96/128 使用与商店 `logo-edge-300x300.png` 相同的完整版式（见 11.46）。

### 3.8 html2canvas 在 Firefox content script 中的 SecurityError（本项目特有问题）

- 症状：Firefox 中点击导出后弹出失败提示；catch 捕获到 `SecurityError: The operation is insecure.`，栈顶指向 `lib/html2canvas.min.js` 的 `toIFrame()`。
- 原因：`toIFrame()` 创建 about:blank `<iframe>` 后调用 `o.open(); o.write(...)`；在 Firefox content script 的 Xray/sandbox 环境中，访问该 iframe 的 document 被视为跨源，`o.open()` 抛 SecurityError。参见 Mozilla bug 1613779 与 html2canvas issue #1184。
- 修复：把压缩包内唯一一处 `return o.open(),o.write(` 替换为 `return (o.wrappedJSObject||o).open(),o.write(`。Chrome 中 `wrappedJSObject` 为 `undefined`，回退到原来的 `o.open()`；不影响 Chrome 行为。文件从 198,689 B 变为 198,710 B。
- 回归保护：`tests/firefox-port.test.mjs` 断言 `(o.wrappedJSObject||o).open()` 存在且旧的 `return o.open(),o.write(` 不存在。
- 维护提示：升级 html2canvas 时需重新检查并应用该补丁，并在 `docs/amo-release.md` 的 reviewer notes 说明本地修改。
- 参考：https://bugzilla.mozilla.org/show_bug.cgi?id=1613779 ；https://github.com/niklasvh/html2canvas/issues/1184

## 4. manifest 目标字段（已采用）

```json
"browser_specific_settings": {
  "gecko": {
    "id": "cf-analytics-next@qingzhixing.dev",
    "strict_min_version": "140.0",
    "data_collection_permissions": {
      "required": ["none"]
    }
  }
}
```

说明：

- `gecko.id`：MV3 签名必需，AMO 不会自动分配；现已确定采用 `cf-analytics-next@qingzhixing.dev`（Codeforces Analytics Next 的独立 AMO ID），首次提交前如需更换应尽快决定，发布后保持稳定。
- `strict_min_version: "140.0"`：`data_collection_permissions` 从 Firefox 140 起支持；同时避开 Firefox 109–126 的 MV3 主机权限授予行为。本机 Firefox 为 162.0.1。
- `data_collection_permissions.required: ["none"]`：2025-11-03 起，新扩展提交 AMO 必须声明数据收集；本扩展不向开发者或分析服务发送个人数据。向 `codeforces.com` 发起的同源 API 请求是页面公开数据，不构成对开发者的数据收集。若审核有不同理解，再按 AMO 反馈调整。
- `permissions: ["storage"]`（`v1.3.0` 起）：仅用于 `storage.local` 保存界面设置；不申请 `storage.sync`、不申请额外主机权限；popup 设置中心与内容脚本共享同一设置。
- Chrome 会忽略/警告不认识的 `browser_specific_settings` 键；Chrome 158 加载、渲染、导出和 popup 回归均已通过（未单独核对 chrome://extensions 是否显示未知键提示）。若要求 Chrome 完全无警告，改用双 manifest 构建方案。

## 5. 本地加载与调试

### 临时安装（不需要签名）

1. Firefox 地址栏打开 `about:debugging#/runtime/this-firefox`。
2. 点击 "Load Temporary Add-on…"。
3. 选择仓库根目录的 `manifest.json`。
4. 打开 `https://codeforces.com/profile/<handle>`，用 DevTools Console 查看输出。
5. 修改文件后，在 `about:debugging` 里点击 Reload。

### 使用 web-ext（可选）

本机 Node 25.8.2 / npm 11.21.0 / Python 3.13.7；Firefox 162.0.1 位于 `C:/Program Files/Mozilla Firefox/firefox.exe`；`web-ext` 未全局安装，可用 `npx`（首次会下载 web-ext 10.x）：

```bash
node --test tests/*.test.mjs
node --check content.js && node --check popup.js
npx --yes web-ext lint --source-dir . --output json > "$TEMP/cf-lint.json"
npx --yes web-ext run --source-dir . --firefox "/c/Program Files/Mozilla Firefox/firefox.exe"
npx --yes web-ext build --source-dir . --artifacts-dir web-ext-artifacts --overwrite-dest --ignore-files "docs" "docs/**" "tests" "tests/**" "assets" "assets/**" "README.md" "LICENSE" "privacy-policy.md" ".git" ".git/**" "web-ext-artifacts" "web-ext-artifacts/**"
```

注意：`node --test tests` 在 Node 25 下可能报 MODULE_NOT_FOUND，请使用通配 `tests/*.test.mjs`。`web-ext build` 默认打包仓库内所有文件，必须用 `--ignore-files` 排除 `docs`/`docs/**`、`tests`/`tests/**`、`assets`/`assets/**`、`README.md`、`LICENSE`、`privacy-policy.md`、`.git`/`.git/**`、`web-ext-artifacts`/`web-ext-artifacts/**`（只写 `docs/**` 会残留空目录条目；建议按 `docs/amo-release.md` 的 staging 目录方案构建，当前 staging 由 `manifest.json`、`content.js`、`popup.html`、`popup.js`、`src/`、`lib/`、`icons/`、`_locales/` 组成，其中 `src/` 含新增 `settings.js`）。不要在仓库内生成 lint 报告或构建产物（产物放 `web-ext-artifacts/` 且不要提交，lint 输出放临时目录）。

## 6. 验证清单

- [x] `npx web-ext lint` 0 error / 0 notice / 19 warnings（当前基线：1 条 Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`，逐条记录见 11.1/11.15，均可解释）
- [x] Firefox 临时加载成功（Marionette `Addon:Install` 临时安装仓库目录，无 manifest 错误）
- [x] 图表渲染：本地 mock profile 页面 + 真实 `user.status` 数据下 15 个 canvas、17 个 dashboard 节点、宽度/布局与标题正确（真实 codeforces.com 页面被本机网络 Cloudflare 拦，列入手动待办）
- [x] 加载方式：全屏加载遮罩已移除；无缓存首载显示各栏目占位卡与顶部进度行，渲染完成后占位与进度行消失；不存在的 handle（API FAILED）显示非阻塞错误卡与 Retry 按钮，无未捕获错误
- [x] API 异常（网络/限流）：Chrome mock 500 刷新失败保留缓存图表并在进度行显示红色提示；Firefox 真实 API FAILED 显示非阻塞错误卡与 Retry；不弹 alert
- [x] 工具栏 popup 与页头设置弹窗（`v1.3.0` 起，仅语言/主题）：切换语言（English/简体中文）与主题（自动/浅色/深色）会保存到 `storage.local` 并使已打开 profile 页即时重绘；控件布局仍在页头编辑布局中调整（拖拽换位、拖动任意边缘或四角缩放（拖动时吸附宽度 1/3·1/2·2/3·整宽与 160–640px（40px 一档）高度）、隐藏为右上角 × 且编辑条只留拖拽把手、从控件库添加、恢复默认）；标签/弱点横向条形图按整数行滚动，拖滑块手柄可调整可见条数；首次打开从旧 `localStorage` 迁移设置并删除旧键（rc.3 的 Chrome strict smoke 44/44 覆盖；rc.3 之后 popup 精简与即时保存的 Chrome strict smoke 33/33 见 11.29；页面设置弹窗、扁平化与 KPI 分色在离线 gallery 验证，见 11.30；KPI 2×4 放大与难度趋势系列开关在离线 gallery 验证，见 11.31，Firefox/Edge 离线 gallery 回归见 11.45）
- [x] 中英文切换：默认语言为英文且不跟随浏览器语言；在 popup 或页头设置选择中文后标题、统计摘要、未解决题列表、按钮与 chart 标题即时切换，立即关闭弹窗也不丢失修改，刷新后保持中文，再切回英文正常（Chrome strict smoke 33/33 见 11.29；页头设置见 11.30）
- [x] 导出图片成功下载（当前文件名 `Codeforces_Analytics_Next_<handle>.png`），离屏 1200px 舞台输出 2400px 宽 PNG，内容完整、PNG 签名正确；导出过程中可见页面不重绘/不滚动，结束后按钮、`aria-busy` 与舞台清理恢复正常（Chrome strict smoke 44/44 覆盖）
- [x] Popup：`v1.3.0` 起为语言/主题设置，页头设置弹窗提供相同两项；保留底部 `Go to Codeforces` / `前往 Codeforces` 链接；标题与链接中英文案、语言/主题持久化、单次立即保存与页面实时同步在 Chrome mock 中验证（见 11.29），Firefox 离线 gallery 弹窗保存由 `scripts/e2e-firefox.mjs` 覆盖（见 11.45）
- [x] Chrome 加载同一份 manifest 与代码，渲染/中文/设置/导出/popup/未知 handle 全部回归通过，`ERROR_EVENTS(0)`
- [x] 渲染/导出过程中未观察到 CSP/eval 报错（lint 仍有 ECharts `DANGEROUS_EVAL` warning）
- [ ] 在真实 `https://codeforces.com/profile/<handle>` 页面（通过 about:debugging 或已签名包）完成手工烟雾测试
- [ ] 在 `about:addons` 手工核对权限列表（`codeforces.com` 与 `v1.3.0` 起的 `storage`）并测试撤销主机权限后页面行为
- [x] Firefox 离线 gallery 回归（`scripts/e2e-firefox.mjs`，8/8）与 Edge headless 回归（`CHROME_PATH` 指向 `msedge.exe`，10/10），见 11.45
- [ ] Microsoft Edge 在真实 Codeforces 页面上的人工回归（离线 gallery 已通过，见 11.45；商店 1.3.4 已上架）

## 7. AMO 发布与签名

永久安装（普通 Release Firefox）需要 Mozilla 签名；`about:debugging` 临时加载不需要签名。发布资料与步骤（一次性 Secrets 配置、推送 tag 触发的自动发布工作流、手工兜底、reviewer notes、发布后检查与回滚）见 `docs/amo-release.md`；Chrome Web Store 与 Microsoft Edge Add-ons 的首次上架见 `docs/chrome-edge-release.md`。要点：

1. **扩展 ID**：已采用 `cf-analytics-next@qingzhixing.dev`（MV3 必需，首次提交后保持稳定）。
2. **数据声明**：`data_collection_permissions.required` 为 `["none"]`（或按审核意见调整）；与 `privacy-policy.md` 保持一致。
3. **签名渠道**：AMO 网站 listed 上架，或 `web-ext sign --channel listed/unlisted`（API 密钥由维护者生成，不写入仓库）。
4. **压缩/第三方库**：`lib/echarts.min.js`（5.4.2，Apache-2.0，官方 npm 包内置 zrender 5.4.3，未修改）、`lib/html2canvas.min.js`（1.4.1，MIT，带 3.8 的本地补丁）；reviewer notes 与补丁说明维护在 `amo/metadata.json`（`version.approval_notes`）与 `docs/vendor/html2canvas-1.4.1-firefox.patch`，校验方式见发布指南第 3、6 节。
5. **版本号**：`manifest.json` 是唯一版本源；当前 `1.4.0`。稳定 tag `v1.4.0` 于 2026-12-27 发布，并随 tag 自动提交 AMO listed（版本 `6930346`，待审核）；AMO 当前公开上架仍为 `1.3.4`（版本 6906227，2026-12-22 审核通过，[商店页](https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/)，待 1.4.0 审核通过后更新）；`1.2.0`（版本 6888169）亦已公开。`v1.3.0`–`v1.3.4` 均通过 `SKIP_AMO_SUBMIT=true` 发布为正式 GitHub Release、未随 tag 提交 AMO，其中 `1.3.4` 已于 2026-12-22 通过 `.github/workflows/amo-submit.yml` 补交并审核通过。RC tag 只创建 GitHub prerelease，不提交任何商店。每次重新签名/提交需递增版本号，AMO 上已提交的 `v1.0.0`（6876686）、`v1.1.0`（6877813）、`v1.2.0`（6888169）与 `v1.3.4` 不可覆盖。
6. **隐私政策**：`privacy-policy.md` 声明不收集个人数据、仅在本地处理；AMO 表单中的隐私政策是文本而不是公开 URL，已由发布流程的 `scripts/amo-sync-policy.mjs` 同步到 `privacy_policy`（`en-US`），联系邮箱已补全为 `qzsqqmail@qq.com`。
7. **README**：已补 Firefox 安装方式、版本、AMO 商店链接（当前上架 `1.3.4`）与发布文档链接。

## 8. 常见问题

- **Content script 完全不执行**：确认 URL 匹配 `*://codeforces.com/profile/*`；检查 Firefox 版本 ≥ 140；在 `about:addons` 中检查该扩展的主机权限是否被允许。
- **Popup 文案为空/报错**：检查 `browser`/`chrome` 命名空间访问；`popup.js` 已使用 `globalThis.browser ?? globalThis.chrome`。
- **导出失败**：若 console 报 `SecurityError: The operation is insecure.`，确认 `lib/html2canvas.min.js` 中含有 `(o.wrappedJSObject||o).open()`（见 3.8）；若为 Blob 下载问题，检查 `src/download.js` 的 `URL.createObjectURL/revokeObjectURL` 与 `<a>` 是否挂载后点击。
- **web-ext 未安装**：使用 `npx --yes web-ext ...`，首次运行需要网络下载。
- **ECharts 报 CSP 错误**：记录完整报错定位到具体 vendor 调用，再决定更换 ECharts 构建或调整加载策略。

## 9. Tampermonkey / Violentmonkey 油猴脚本可行性

结论：**可以**，而且 `content.js` 几乎可以直接复用。

- `content.js` 本身是 IIFE，不直接调用 `chrome.*` / `browser.*`、没有 `import/export`；但 `v1.3.0` 起依赖 `src/settings.js` 提供的 `CFSettings`（优先扩展 `storage.local`，不可用时回退页面 `localStorage`）。
- 数据请求是同源 `fetch`；在油猴脚本 `@grant none` 下 `CFSettings` 使用页面 `localStorage`，与普通页面脚本行为一致。
- `v1.3.0` 起语言与主题还可在页头设置弹窗编辑（属于 content.js，油猴脚本若复用 content.js 即可使用）；油猴脚本没有工具栏 popup；若做油猴版，需要自带语言/主题 UI 或复用页头设置并回退页面 `localStorage`（`CFSettings` 在无扩展存储时回退 `localStorage`）。控件布局仍在页头编辑布局中调整，不依赖 popup。此部分属于独立交付物，本次不实现。
- 需要额外准备的内容只有：
  1. UserScript 元数据头（`@match https://codeforces.com/profile/*`、`@run-at document-end`、`@grant none`）；
  2. 前置加载 ECharts、html2canvas 与 `src/*.js`：用固定版本的 `@require`（需要联网）或直接拼接进 `.user.js`（离线可用；当前两个库 + content.js + src 约 1.28 MB）。注意 `src/*.js` 依赖 `globalThis.CFAnalytics/CFChartCatalog/CFTheme/CFDownload/CFCache/CFSettings` 等全局模块。
- 建议后续用一个独立打包脚本从同一份源码生成 `.user.js`，避免维护两份逻辑；它属于独立交付物，不混入本次 Firefox manifest 适配。
- 注意事项：Tampermonkey/Violentmonkey 的执行环境与扩展 content script 不完全相同，仍需实机验证图表渲染、图片导出和 Codeforces 页面 CSP；油猴脚本不需要 AMO 签名。

## 10. 参考资料

- MDN：browser_specific_settings（含 `gecko.id`、`strict_min_version`、`data_collection_permissions`）：https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings
- MDN：Content scripts（主机权限、MV3 CORS、eval 限制）：https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts
- Extension Workshop：Manifest V3 migration guide（Firefox 127+ 主机权限授予行为）：https://extensionworkshop.com/documentation/develop/manifest-v3-migration-guide/
- Extension Workshop：Firefox built-in consent for data collection and transmission（Firefox 140+）：https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/
- Mozilla Add-ons Blog：data collection consent changes（2025-11-03 起新提交要求）：https://blog.mozilla.org/addons/2025/10/23/data-collection-consent-changes-for-new-firefox-extensions/
- Mozilla Bugzilla 1613779（content script iframe document access）：https://bugzilla.mozilla.org/show_bug.cgi?id=1613779
- html2canvas issue #1184（Firefox content script SecurityError / wrappedJSObject 修复）：https://github.com/niklasvh/html2canvas/issues/1184

## 11. 验证记录（2026-12-17）

环境：Windows，Node 25.8.2，npm 11.21.0，Python 3.13.7；Firefox 162.0.1（`C:/Program Files/Mozilla Firefox/firefox.exe`）；Chrome 158.0.8127.108；web-ext 通过 `npx --yes` 运行。

说明：11.2 与 11.3 是最初 Firefox 适配验收的 smoke 记录（当时的设置含 liteMode，导出尺寸、旧品牌名与旧导出文件名也是当时结果）；当前品牌为 **Codeforces Analytics Next**，导出文件名为 `Codeforces_Analytics_Next_<handle>.png`。后续平面主题、暗色模式、饼图右侧 HTML 图例、整行图表与饼图渐进取色的最新验证见 `docs/superpowers/specs/2026-12-17-flat-theme-dark-mode-design.md` 的 Follow-up 记录。11.1 的自动化基线已更新到 2026-12-17 的 1.1.0 改动（43 tests）；品牌改名后的浏览器回归与 popup 检查见 11.5，缓存/增量/占位/进度条/语言图/圆角改动后的回归见 11.6，`v1.1.0-rc.1` 的整页全宽布局与 RC 发布回归见 11.7；按反馈恢复 `#pageContent` 布局与卡片留白后的回归见 11.8；评测中提交与薄弱点分析重做后的回归见 11.9；`v1.1.0-rc.2` 与正式 `v1.1.0` 的发布及最终验证见 11.10；`v1.2.0-rc.1` 的三 Tab/周期成长/赛时竞技回归见 11.11；两 Tab 布局与图表交互调整（未发布）的 Chrome 回归见 11.12；最新交互调整（未发布）的 Chrome 回归见 11.13；单页控件仪表盘、控件库与编辑布局的 Chrome strict smoke 见 11.14；周期成长拆分、同行等高与控件库预览、尝试/参赛类型拆分、离线测试页与饼图尾部合并、Rating 与表现悬浮及 Other 图例明细见 11.15–11.19；`v1.2.0-rc.2` 候选的基线与发布结果见 11.20；content.js 模块拆分见 11.21，离线控件测试页状态文案修复见 11.22，Firefox 个人默认布局固化为项目默认布局见 11.23，`v1.2.0-rc.4` 与稳定 `v1.2.0` 的发布结果见 11.24；2026-12-20 的 9 控件默认布局与默认英文见 11.25，`v1.3.0-rc.2` 发布见 11.26，popup 设置中心、离屏导出与旧设置迁移的 Chrome strict smoke 见 11.27，`v1.3.0-rc.3` 候选与发布见 11.28，rc.3 之后的 popup 精简与中文同步修复见 11.29，页面设置/扁平化 UI 与 KPI 2×4/难度趋势系列开关见 11.30–11.31，`v1.3.0-rc.4` 候选与发布见 11.32，稳定 `v1.3.0` 发布见 11.33。

### 11.1 自动化

- `node --test tests/*.test.mjs`：43/43 通过（tests/analytics.test.mjs 6、tests/cache.test.mjs 7、tests/chart-catalog.test.mjs 5、tests/download.test.mjs 3、tests/firefox-port.test.mjs 4、tests/release.test.mjs 10、tests/theme.test.mjs 8）。
- `node --check content.js && node --check popup.js` 及 `node --check src/*.js scripts/*.mjs`：通过。
- `manifest.json` JSON 解析通过。
- `npx --yes web-ext lint --source-dir . --output json > <temp>/cf-lint.json`：0 errors / 0 notices / 17 warnings（当前基线；初始适配时为 19 warnings；`--output-file`/`--output-dir` 不是 web-ext 10 的 lint 参数，JSON 走 stdout）。warning 原文摘要：
  - 1 条 `KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION`（manifest.json）：`data_collection_permissions` 需要 Firefox for Android 142，而 `strict_min_version` 为 140；仅影响 Android，桌面 Firefox 不受影响。
  - 15 条 `UNSAFE_VAR_ASSIGNMENT`：content.js 235:9、261:9、289:13、315:17、541:9、1090:9（`innerHTML` / `insertAdjacentHTML` 组装静态模板与已由本地数据生成的 HTML）；lib/html2canvas.min.js 20:132666；lib/echarts.min.js 45:200928、751679（document.write）、756219、757810、758873、758890、774616、774812。
  - 1 条 `DANGEROUS_EVAL`：lib/echarts.min.js 45:441553，"The Function constructor is eval."。运行时未触发（Firefox 与 Chrome 图表均正常渲染）。
- `git diff --check`：通过（最终收尾时执行）。

### 11.2 Firefox 162.0.1（headless Marionette + 本地 mock）

本机直接访问真实 `https://codeforces.com/profile/...` 会返回 Cloudflare 验证页（title "请稍候…"），content script 不会执行。因此用本地测试夹具：

- 本地 HTTP 代理监听 `127.0.0.1:8888`，Firefox 设置 `network.proxy.type=1`；`http://codeforces.com/profile/tourist` 返回含 `#pageContent` 的 mock 页面；HTTPS `CONNECT codeforces.com:443` 原样隧道到真实 Codeforces，API 走真实网络并使用真实 `user.status` fixture（缓存于临时目录 `tourist.json`）。
- 通过 Marionette `Addon:Install` 临时安装仓库根目录；页面 URL 为 `http://codeforces.com/profile/tourist`（`*://` 匹配、同源 API fetch）。
- 结果：15 个 canvas、17 个 dashboard 节点（15 图表 + 统计摘要 + 未解决题）；1440 视口下 100% 图表宽 1160px、49% 图表宽 568px；统计摘要 Total Submissions 5529 / Solved 3068 / Max Streak 97 / Points 3438420 / AC Rate 61.3% / Highest Rating 3500；未解决题 Total 107；标题与中文切换（h2 "CF 解题数据可视化"、统计摘要/总提交数/未解决题目）正常；设置弹窗 17 个 checkbox（初始适配时；liteMode 后已移除），关闭 tagsChart 后 14 canvas，恢复 15；导出 `CF_Stats_tourist.png` 3,089,664 B、2400×9902、PNG 签名正确，导出后按钮/标题/宽度/头部恢复、15 canvas；全页截图（1440×5103）与导出图人工查看布局完整。
- 未知 handle（`nouser_cf_smoke_xyz`，API 返回 FAILED）：wrapper=false、mask=false、canvases=0、页面正常显示 mock profile 标题。
- Popup：headless 下用 `MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1` 启动 Firefox，Marionette `Marionette:SetContext` 切到 chrome 上下文，`gBrowser.addTab(moz-extension://<uuid>/popup.html, {triggeringPrincipal: systemPrincipal})` 打开并读取：title "CF Analytics"，h3 "CF 分析助手 Pro Max"（系统中文 locale），中文 desc，两个链接正确，body 310×226；截图保存在临时目录。
- html2canvas 首次导出失败：catch 捕获 `SecurityError: The operation is insecure.`，按 3.8 修补后 clean 与 after-settings 两次导出均成功；`tests/firefox-port.test.mjs` 增加断言。

### 11.3 Chrome 158.0.8127.108（headless + 本地 HTTPS mock）

- 本地 HTTPS server 监听 `127.0.0.1:443`（自签证书 CN=codeforces.com），Chrome 参数 `--headless=new --ignore-certificate-errors --host-resolver-rules=MAP codeforces.com 127.0.0.1 --enable-unsafe-extension-debugging --remote-debugging-port=...`；真实 `user.status` fixture；通过 CDP `Extensions.loadUnpacked` 加载仓库目录（返回扩展 id，无加载错误）。
- 结果：`https://codeforces.com/profile/tourist` 下 wrapper、15 canvas、17 节点、100%=1160px / 49%=568px、统计摘要数值同上、未解决 107；中文切换完整渲染（15 canvas + 中文统计摘要）；设置 17 checkbox（初始适配时）、关 tagsChart→14 canvas（localStorage 写入）、恢复→15；导出 `CF_Stats_tourist.png` 3,944,142 B、2400×9884、PNG 签名正确，导出后全部状态恢复；Popup 中文标题/描述/链接正确（310×218）；未知 handle API FAILED 时 wrapper=false、mask=false、0 canvas；`ERROR_EVENTS(0)`。
- 初次尝试用 HTTP 代理时 Chrome 因 HSTS 将请求升级为 HTTPS 并命中 Cloudflare 挑战，改用上述 HTTPS mock 后通过；这不是扩展缺陷。

### 11.4 验证局限与未完成项

- 真实 `codeforces.com/profile/*` 页面（Cloudflare 挑战）未能在本机自动化中直接验证；恢复 `#pageContent` 布局后由 Chrome 158 在仅有 `#pageContent` 的本地 mock 页面（见 11.8）与 Firefox 162 在旧 mock 页面（见 11.8）验证，真实 CF 页面的 DOM 结构、段落顺序、滚动表现与侧边栏/页脚关系需在正式发布前/后人工复核。`v1.1.0-rc.1` 曾用带 `#body / #pageContent / #sidebar / #footer` 的 mock 验证 `document.body` 顶层全宽挂载（见 11.7）；正式 `1.1.0` 已恢复 `#pageContent` 布局。
- 真实网络中断/限流未单独人工验证；错误展示由 Chrome mock 500（刷新失败保留缓存 + 红色提示行）与 Firefox 真实 API FAILED（首次加载非阻塞错误卡 + Retry）覆盖；增量合并与缓存命中由 Chrome mock（新增提交）和 Firefox 真实 API（二次加载仅请求 `from=1&count=100`）覆盖。
- Microsoft Edge 的离线 gallery 回归已由 `scripts/e2e-gallery.mjs`（`CHROME_PATH` 指向 `msedge.exe`，10/10）覆盖，Edge Add-ons 1.3.4 已上架；真实 `codeforces.com` 页面的人工回归仍未做。
- `about:addons` 权限面板、拒绝/撤销主机权限后的表现未手工测试；Firefox 安装临时扩展不弹权限面板，需正式签名包或 about:addons 查看。
- Chrome 对 `browser_specific_settings` 未知键的界面提示未单独检查（功能回归通过）。
- AMO 账号登录、API 密钥与 GitHub Secrets 已由维护者配置；v1.0.0 首次签名提交已完成（AMO 版本 6876686，审核状态以 AMO Developer Hub 为准，见 `docs/amo-release.md` 第 2、4 节）。浏览器自动下载落盘、临时扩展安装均属测试环境行为，正式上架后按发布指南第 7 节复测。当前 `manifest.json` 为 `1.4.0`（稳定版 v1.4.0 已发布；AMO 与 Edge 的公开上架版本暂仍为 `1.3.4`，见 11.45）；`v1.3.0-rc.1`（学习数据导出）、`v1.3.0-rc.2`（9 控件默认布局与默认英文）、`v1.3.0-rc.3`（popup 设置中心与离屏导出）与 `v1.3.0-rc.4`（popup 精简/中文同步、页头设置、扁平化 UI、KPI 2×4 与难度趋势系列开关）只创建 GitHub prerelease（不提交任何商店）；`v1.3.0` 稳定版已通过 `SKIP_AMO_SUBMIT=true` 发布为正式 GitHub Release（AMO 跳过，见 11.33）；历史 `v1.2.0-rc.1`、`v1.2.0-rc.2`、`v1.2.0-rc.3`、`v1.2.0-rc.4` 与稳定 `v1.2.0`（AMO 版本 6888169，已审核通过）保持不变，标签不移动；历史 `v1.1.0-rc.1`、`v1.1.0-rc.2` 与稳定 `v1.1.0`（AMO 版本 6877813，发布结果见 11.10）同样保持不变；若需再次发布，使用新的 tag 并按需提升 manifest 版本。

### 11.5 品牌改名与发布准备回归（2026-12-17）

- 自动化：`node --test tests/*.test.mjs` 31/31 通过；`node --check` 全部通过；`web-ext lint` 0 errors / 0 notices / 17 warnings（同上）；`node scripts/amo-sync-policy.mjs --dry-run` 目标为 `https://addons.mozilla.org/api/v5/addons/addon/cf-analytics-next%40qingzhixing.dev/eula_policy/`、JWT 3 段、不发送请求；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库目录）：页面标题 `Codeforces Analytics Next`、15 canvas、17 dashboard 节点；1440 视口 timeline/rating/tags 卡片宽 1158px、半宽图表 567px，900/420 视口无横向溢出；设置 16 个图表 checkbox + 主题选择（auto/light/dark）；亮/暗主题 wrapper/card 背景分别为 `rgb(255,255,255)`/`rgb(255,255,255)` 与 `rgb(30,30,30)`/`rgb(37,37,37)`；亮/暗导出文件均为 `Codeforces_Analytics_Next_tourist.png`，尺寸 2400×10736，字节 2,515,402 / 2,662,588，导出后状态恢复。
- Chrome popup（headless，直接打开 `chrome-extension://<id>/popup.html`）：en-US 与 zh-CN 两种 UI locale 下标题与 heading 均为 `Codeforces Analytics Next`，说明文案分别本地化，唯一链接为 `Go to Codeforces` / `前往 Codeforces`，`btnViewDemo` 无文案。Firefox popup 未在改名后重跑，使用同一 `popup.html`/`popup.js`，品牌与 locale 由 31 项测试覆盖；历史记录见 11.2。
- Firefox 162.0.1（headless，proxy 8888 + Marionette 2828，真实 Codeforces API）：`Addon:Install` 临时安装仓库，扩展 ID `cf-analytics-next@qingzhixing.dev`；标题、15 canvas / 17 节点、设置 16 项与 1440 视口布局一致；亮/暗主题 wrapper/card 为 `rgb(255,255,255)` 与 `rgb(30,30,30)`/`rgb(37,37,37)`；导出文件 `Codeforces_Analytics_Next_tourist.png`，尺寸 2400×10754，亮/暗字节 2,049,125 / 2,189,059，导出后状态恢复。
- 图片素材：`store/assets/screenshot-1-dashboard-1280x800.png` 等 4 张 1280×800 截图、`store/assets/promo-large-1400x560.png`、`store/assets/promo-small-440x280.png` 440×280、`store/assets/logo-edge-300x300.png` 300×300；均由 `scripts/store-shots/` 在当前版本界面上截取，旧品牌素材已替换。

### 11.6 本地缓存、增量更新与界面调整回归（2026-12-17）

前置说明：本次改动位于 `v1.0.0` tag 之后，当时尚未发版（后续已纳入 `v1.1.0`，见 11.7）；已公开的 `v1.0.0` tag 与 AMO 版本 6876686 保持不变。

- 自动化：`node --test tests/*.test.mjs` 39/39 通过（明细见 11.1）；`node --check content.js popup.js src/*.js scripts/*.mjs` 通过；`web-ext lint` 0 errors / 0 notices / 17 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture 5529 条，CDP 加载仓库目录）：
  - 无缓存首载：17 个占位卡与进度行，`Fetching submissions from Codeforces API...` 5%，三个头部按钮禁用，无 `#cf-loading-mask`；完成 15 canvas / 17 cards / 0 占位 / 进度行隐藏，首载只有 1 个完整 API 请求（无 `from`/`count`）。
  - IndexedDB `cf-analytics-next-cache` 的 `profiles` 记录 `tourist`：5529 条提交、`latestId=401152398`、`schemaVersion=1`；独立按本地日历日计算的最长连续为 6，与 `stats.maxStreak` 及 UI `Max Streak 6 days` 一致；语言图 ECharts option 为 `rotate: 0`、`interval: 0`、标签保持原始顺序；`lang` 与 `langDiff` 相邻同行等宽；摘要 6 卡 `border-radius: 4px`，streak/points 卡带 tooltip 标题。
  - 二次加载：立即渲染缓存图表（15 canvas / 17 cards / 0 占位），进度行 `Loaded from local cache · Checking for new submissions...` 0%，仅请求 `from=1&count=100`；无变化时显示 `Already up to date` 100%，1.5 秒后隐藏，不重绘。
  - 新增提交（mock id=401152399）：仅请求 `from=1&count=100`，增量合并后恢复 15 canvas / 17 cards；IDB 变为 5530 条、`latestId=401152399`、已解决 3069；UI 同步更新。
  - 刷新失败（mock 500）：保留缓存图表 15/17、0 占位，进度行显示红色 `Failed to refresh; showing cached data.`、percent `!`，4 秒后自动隐藏；控制台仅 2 条预期错误。
  - 主题与设置：auto 暗色下 wrapper/card 为 `rgb(30,30,30)`/`rgb(37,37,37)`；16 个图表 checkbox + 主题选择；关闭 `tagsChart` 后 16 cards / 14 canvas，恢复后 17/15；暗色导出 `Codeforces_Analytics_Next_tourist.png` 2,657,232 B、2400×10736、PNG，导出后头部、按钮、15 canvas 与进度行状态恢复。
  - 中文切换：摘要显示总提交数/已解决题目/最长连续 6 天/获得分数/AC率 61.3%/最高难度；语言图标题为 `编程语言与解决难度`。
- Firefox 162.0.1（headless，本地 proxy 8888 + Marionette 2828，真实 Codeforces API）：
  - 亮/暗首载均通过：扩展 ID `cf-analytics-next@qingzhixing.dev`；17 占位与 `Fetching submissions from Codeforces API...` 5%，完成后 15 canvas / 17 cards / 0 占位；IDB `tourist` 5529 条、`latestId=401152398`、`maxStreak=6`（与独立日历日计算一致）、`points=3438420`、`highestRating=3500`；首载 API 仅请求 `handle=tourist`。
  - 亮/暗导出分别为 1,978,175 / 2,121,030 B，均为 2400×10754 PNG；语言图并排（lang 567 / langDiff 567，同一行 top 1455，整行 1158）；摘要 4px 圆角与 tooltip 一致；导出后状态恢复。
  - 二次加载：立即显示缓存图表（15/17、0 占位），进度行 `Loaded from local cache · Checking for new submissions...`；最终 `Already up to date`；reload 阶段仅请求 `from=1&count=100`；IDB `latestId` 保持 401152398。
  - 未知 handle `nouser_cf_smoke_xyz`：非阻塞错误卡 `Failed to load data, possibly rate-limited by CF. Please try again later.` 与 `Retry` 按钮，无 alert。
- 隐私说明：`privacy-policy.md` 第 3 节已补充本地 IndexedDB 缓存 `cf-analytics-next-cache`（`profiles` store，最多保留 5 个 handle；仅本机、不上传/不同步；可通过清除站点/扩展数据或旧记录淘汰删除）。

### 11.7 整页全宽布局与 1.1.0/RC 发布回归（2026-12-17，`v1.1.0-rc.1` 历史记录）

- 自动化：`node --test tests/*.test.mjs` 41/41 通过（tests/analytics.test.mjs 5、tests/cache.test.mjs 7、tests/chart-catalog.test.mjs 5、tests/download.test.mjs 3、tests/firefox-port.test.mjs 4、tests/release.test.mjs 10、tests/theme.test.mjs 7）；`node --check content.js popup.js src/*.js scripts/*.mjs` 通过；`web-ext@10.10.0 lint` 0 errors / 0 notices / 17 warnings（行号见 11.1）；`npx --yes js-yaml .github/workflows/release.yml` 通过；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库目录；mock 页面 `document.body` 下有 `#body`（`#pageContent` + 300px `#sidebar`）与 `#footer`）：
  - 挂载：仪表盘在 `document.body` 顶层、`#footer` 之前（前一个兄弟节点为 `#body`）；1440 视口下 wrapper 宽 1401px（等于 `clientWidth`，`scrollTop` 无横向溢出），未被 `#pageContent`（1060px）和 `#sidebar` 挤压；900 视口下 wrapper 宽 885px（`#pageContent` 545px），无横向溢出。
  - 首次加载：17 个占位卡、进度行显示 `Drawing: Activity Timeline (Monthly) 16%`（早期一次为 `Fetching submissions from Codeforces API... 5%`），三个头部按钮禁用；完成后 15 canvas / 17 cards / 0 占位、进度行隐藏、按钮启用；首载仅请求一次 `GET /api/user.status?handle=tourist`，控制台无错误。
  - 布局细节：摘要 6 张卡片均为 4px 圆角；`langChart` 与 `langDiffChart` 同行（top 1536）、各宽 666px（left 21 / 714）；卡片无横向溢出。截图为临时目录 `cf-fullwidth-light-1440.png`（1416×1001，人工查看确认整页宽与 mock 顶部 sidebar 并存）。
  - 范围说明：本次全宽冒烟聚焦挂载位置、全宽布局、占位/进度行、摘要圆角与语言图配对；缓存命中、增量更新、刷新失败、主题、语言、设置与导出回归见 11.6（在缓存功能合入后、全宽挂载改动前验证）。
- Firefox 162.0.1（headless，proxy 8888 + Marionette 2828，真实 Codeforces API；沿用无 sidebar/footer 的旧 mock DOM，新增 `src/cache.js` 后重跑）：wrapper 1 个并挂载到 body；15 canvas / 17 cards；h2 为 `Codeforces Analytics Next`；1438 内容宽下整行卡片 1398px、半宽卡片 685px，`lang`/`langDiff` 同行（lang left 21、langDiff left 734、top 1455）；`tags` 图例 39 行 0 折行，`lang` 26 行 1 折行；设置 16 个图表 checkbox + 主题选择；导出 `Codeforces_Analytics_Next_tourist.png` 1,977,697 B、2400×10754 PNG，导出后 header/按钮/wrapper 样式与 15 canvas 恢复；页面无横向溢出（`scrollWidth=1440`）；真实 API 请求走 `https://codeforces.com/api/user.status?handle=tourist`。带 sidebar/footer 的 `document.body` 顶层挂载仅在 Chrome mock 验证，Firefox 此次验证的是无 sidebar/footer 时回退追加到 body 的全宽样式。
- 发布流程：`v1.1.0-rc.1` 为 RC tag，按 workflow 只运行 build 与 publish（submit-amo 跳过，不读取 AMO secrets、不同步隐私政策、不上传任何商店），GitHub Release 标记 prerelease；稳定 `v1.1.0` 才提交 AMO 并创建正式 Release。RC 实际运行以 GitHub Actions 记录为准；`v1.0.0` tag 与 AMO 版本 6876686 不变。

### 11.8 恢复页面布局与卡片上下留白回归（2026-12-17）

- 背景：`v1.1.0-rc.1` 发布后按反馈撤回整页全宽挂载，恢复为 `initDashboardContainer` 把容器追加到 `#pageContent`；图表与占位卡片 padding 由 `2em 1em 0 1em` 统一为 `2em 1em`，上下均留出 2em。`v1.1.0-rc.1` tag、Actions run 与 GitHub prerelease 保留为历史，不移动、不覆盖。
- 自动化：`node --test tests/*.test.mjs` 41/41 通过（明细同 11.1）；`node --check content.js popup.js src/*.js scripts/*.mjs` 通过；`web-ext lint` 0 errors / 0 notices / 17 warnings（行号见 11.1）；`git diff --check` 通过。tests/theme.test.mjs 断言挂载为 `pageContent.appendChild(container)`、容器样式恢复且 3 处卡片/占位 padding 均为 `2em 1em`；tests/release.test.mjs 与 README、`amo/metadata.json` 同步恢复布局与留白说明。
- Chrome 158（headless，HTTPS mock 443 + 真实 fixture，复用 11.6/11.7 的完整流程脚本，mock 页面仅 `#pageContent`，max-width 1200）：亮色 1440 视口 15 canvas / 17 节点、0 占位；整行卡片 1158px、半宽 567px，`lang`/`langDiff` 同行；`tags` 卡片 400px、图例列 334px 高、39 行不折行；`tags` 卡片截图人工查看，图例底部距卡片底边与标题到顶部留白协调，不再贴底裁切；900 视口整行 823px、420 视口 343px 且无横向溢出；暗色主题、设置 16 项、亮/暗导出（2400×10736 PNG，2,393,065 / 2,534,026 B）与导出后状态恢复均通过；首载请求 `handle=tourist`，后续 reload 均只请求 `from=1&count=100`（缓存与增量行为保持）。
- Firefox 162.0.1（headless，proxy 8888 + Marionette 2828，真实 Codeforces API，旧 mock DOM 仅 `#pageContent`）：恢复后重跑 light 回归，15 canvas / 17 节点、整行卡片 1158px / 半宽 567px、`lang`/`langDiff` 同行（lang left 141、langDiff left 732、top 1455）、设置 16 项与主题选择、导出 `Codeforces_Analytics_Next_tourist.png` 1,860,106 B、2400×10754 PNG、导出后标题/按钮/15 canvas 恢复；`tags` 图例 39 行 0 折行、`lang` 26 行 3 折行；页面 `scrollWidth=1440` 无横向溢出；深色主题与缓存/增量/错误卡见 11.6 与 11.7。
- 结论：正式 `1.1.0` 恢复 `#pageContent` 页面宽度布局并修正卡片底部留白；`v1.1.0-rc.1` 保持历史 prerelease；后续已发布最终候选 `v1.1.0-rc.2` 与稳定 `v1.1.0`（见 11.10）。

### 11.9 评测中提交与薄弱点分析回归（2026-12-17）

- 评测中提交：`src/analytics.js` 在累计尝试次数与未解题目之前跳过 verdict 为空、`TESTING` 或 `IN_QUEUE` 的提交，因此评测中的题目不再被计为错题或错误尝试；判定分布仍保留 `TESTING` / `IN_QUEUE` 计数。`tests/analytics.test.mjs` 新增 `processSubmissions does not treat pending submissions as wrong`（8 条提交：3 条 pending-only、pending→OK、WA→TESTING→OK），断言 total 8 / solved 2 / acRate 25 / unsolved {} / attempts try1:1 try2:1 / verdicts TESTING 3、IN_QUEUE 1、AC 2、WA 1。
- 薄弱点分析：改为“最弱标签 Top N”水平条形（1.0 基线、动态 minSolved、桌面 Top 15 / 窄屏 Top 10、右侧 solved 样本量、tooltip 显示平均尝试/已解决/总尝试/额外尝试、整体平均参考线、卡片高 480px、去掉 dataZoom）；`src/analytics.js` 输出 `tagStats`（`{ solved, tries, avg }`），`src/chart-catalog.js` 的 weakness 改用 `tagStats`；旧缓存缺少 `tagStats` 时在 `loadInitial` 中重算并写回，`tagAttemptsAvg` 保留兼容。
- Firefox 旧缓存空白修复：旧缓存缺少 `tagStats` 时，`loadInitial` 原先会执行 `cached.analytics = cachedAnalytics`；在 Firefox content script 中来自 IndexedDB 的缓存对象是 XrayWrapper，给其定义属性会抛出 `Error: Not allowed to define cross-origin object as property on [Object] or [Array] XrayWrapper`（当时 content.js 第 1320 行），`loadInitial` 因此拒绝且整个仪表盘不渲染。现改为构造本地 `cacheEntry = { handle, submissions, analytics, latestId }` 传给 `checkForUpdates`，不修改读取到的缓存对象；tests/theme.test.mjs 增加“不得出现 `cached.analytics = cachedAnalytics`”与 `cacheEntry` 断言。
- 自动化：`node --test tests/*.test.mjs` 43/43 通过（tests/analytics.test.mjs 6、tests/cache.test.mjs 7、tests/chart-catalog.test.mjs 5、tests/download.test.mjs 3、tests/firefox-port.test.mjs 4、tests/release.test.mjs 10、tests/theme.test.mjs 8；更新 analytics 的 `tagStats` 断言、chart-catalog 的 weakness `dataKey` 断言与 theme 的 weakness 图表结构/缓存迁移断言）；`node --check content.js popup.js src/*.js scripts/*.mjs` 通过；`web-ext lint` 0 errors / 0 notices / 17 warnings（行号见 11.1）；`git diff --check` 通过。
- Chrome 158 无头（HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库）：15 canvas / 17 cards；weakness 卡片 1158×480；在隔离世界读取 ECharts option 确认 title subtext 为 `Top 15 of 37 tags · ≥3 solved · 1.0 = first-try AC · Overall avg 1.29×`、xAxis min 1 / max 1.8、yAxis inverse true、Top 15 标签顺序（`string suffix structures` 1.778× · 27 solved 起，`bitmasks` 1.40× · 226 solved 止）、`dataZoom` 为空；亮/暗卡片截图人工复核：条形差异清晰、样本量与整体平均可读、无竖向文字遮挡与裁切。
- Firefox 162.0.1（headless，proxy 8888 + Marionette 2828，真实 Codeforces API）：首次加载 15 canvas / 17 cards、weakness 480px、`lang`/`langDiff` 同行 567px；首次加载写入缓存后，用页面脚本删除缓存记录中的 `analytics.tagStats` 再重载：修复前 `wrapper=false`、0 canvas，Firefox 控制台输出上述 XrayWrapper JavaScript error；修复后重载恢复 15 canvas / 17 cards，进度行 `Loaded from local cache · Checking for new submissions...` 0%，缓存写回 `tagStats`（39 个标签）、`latestId` 401152398、total 5529，控制台不再出现该错误。
- 结论：`v1.1.0-rc.1` 为历史 prerelease；后续已发布 `v1.1.0-rc.2` 最终候选与稳定 `v1.1.0`（见 11.10）；`v1.0.0` tag 与 AMO 版本 6876686 未动。

### 11.10 v1.1.0-rc.2 与 v1.1.0 发布记录（2026-12-17）

- 发布提交：`e2599d2ca89a4d734057e206d137ce795d8809d6`（`docs: 准备 v1.1.0-rc.2 与 v1.1.0 发布说明`）同时承载 `v1.1.0-rc.2` 与稳定 `v1.1.0`（manifest `1.1.0`）。`v1.1.0-rc.1` 仍指向 `700007b`（tag 对象 `f1abd45…`），`v1.0.0` 仍指向 `b441a97`（tag 对象 `ec54bea…`），均未移动。
- `v1.1.0-rc.2`：tag 对象 `eacf653485fa7ef87a1cf217988ccf35e5e18fcc`；Actions run `50080550994` 成功（build 20s、publish 9s、submit-amo skipped；无 AMO sign 或 privacy PATCH）；GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.1.0-rc.2，资产 `cf-analytics-next-1.1.0-rc.2.zip`（414,388 B）、`cf-analytics-next-1.1.0-rc.2-source.zip`（749,366 B）、`SHA256SUMS.txt`（205 B）。
- 正式 `v1.1.0`：tag 对象 `18b3455a0e64b57d094488bf52c322372f4c8f02`；Actions run `50080803247` 成功（build 18s、submit-amo 27s、publish 23s）；`web-ext sign` 提交 listed 版本与源码归档，AMO 版本 `6877813`（https://addons.mozilla.org/en-US/developers/addon/codeforces-analytics-next/versions/6877813 ，审批超时 0，不等待审核）；隐私政策同步 HTTP 200；GitHub Release https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.1.0 （非 prerelease），资产 `cf-analytics-next-1.1.0.zip`（414,388 B）、`cf-analytics-next-1.1.0-source.zip`（748,696 B）、`SHA256SUMS.txt`（195 B）。
- `v1.0.0` tag 与 AMO 版本 `6876686` 未改动；Chrome/Edge 未上传。发布后主分支补充本记录与发布说明链接，不涉及运行时代码；`v1.1.0` tag 仍指发布提交。

### 11.11 三 Tab / 周期成长 / 赛时竞技界面回归（2026-12-18，`v1.2.0-rc.1` 预发布）

前置说明：本次改动基于 `v1.1.0` tag 之后的升级，已提升 `manifest.json` 至 `1.2.0` 并作为 `v1.2.0-rc.1` 预发布（只创建 GitHub prerelease，不提交 AMO 或任何商店）；已公开的 `v1.1.0` tag、GitHub Release 与 AMO 版本 6877813 保持不变。完整功能清单见 `docs/releases/v1.2.0.md` 与 `docs/releases/v1.2.0-rc.1.md`。

- 自动化：`node --test tests/*.test.mjs` 65/65 通过（新增 `tests/periods.test.mjs`、`tests/mle.test.mjs`、`tests/contest.test.mjs`，并更新 `cache`、`chart-catalog`、`theme`、`release` 测试）；`node --check content.js popup.js src/*.js scripts/*.mjs` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings（1 条 Firefox Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`）；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库目录）：
  - 初始 1440px 亮色：8 项 KPI（Total Submissions 5536 / Solved 3073 / Contests 475 / Highest Rating 3500 / Avg Rating 1971 / AC Rate 61.3% / Max Streak 6 days / Points 3438420）、成长默认 2 卡 2 canvas、8 个指标胶囊（默认 Monthly / Avg Rating / Max Rating / Solved）；首载只请求 `user.status` 与 `user.rating`。
  - 成长：默认复合图 3 series / 2 yAxis / 187 个月桶；打开 AC Rate 后 4 series / 3 yAxis（第三轴 0–100%），再打开 Contests 后 5 series（第二组柱 `#ffb74d`）；切 14d 为 313 桶并显示 `//` 断层；点击 2010-02 打开 `#cf-growth-drawer`（`Period Details · 2010-02`，2 行）并进入时间切片（11 条提交）；框选 2010-03–2010-05 进入多期切片（49 条提交），切 Profile 保持切片，重置后恢复。
  - Profile：过滤后未解决 1、KPI 保持；全集 14 卡 / 11 canvas / 2 个分段条 / 未解决 107，卡片宽 1158px、半宽 567px；设置弹窗 18 个图表 checkbox 与 auto/light/dark；关闭 `tagsChart` 后 13 卡 / 10 canvas 且写入 localStorage，恢复后 14 / 11；暗色 wrapper `rgb(30, 30, 30)`、卡片 `rgb(37, 37, 37)`，切回亮色正常。
  - 赛时竞技：首次仅新增 `problemset.problems` 与 `contest.list?gym=false`，2 卡 2 canvas、2 行控制胶囊（3+7）；轨迹图 5 series（Official `#2da44e` 30 点、Simulated 虚线 475、Perf(Contest) `#8e99f3` 27、Perf(VP) 透明填充/`#ff867c` 菱形 6、Unrated 410）；点击 VP 点打开 `#cf-session-drawer`（`Session Replay · Smoke Virtual 9002`，Live 4 / Upsolved 1 / Unsolved 0，5 行）；VP / Contest-only / All 模式与四类能力切换通过。
  - 导出：Profile 下导出 `Codeforces_Analytics_Next_tourist.png`（2,400×12,414，3,139,017 B），导出后恢复 Profile、15 canvas / 18 卡、无占位，按钮/标题/宽度/头部/进度行恢复。
  - 缓存与响应式：900px 重载仅请求 `user.status?handle=tourist&from=1&count=100` 与 `user.rating`，进入赛时 Tab 不重复请求 catalog；420px 模拟视口成长/画像无横向溢出，卡片全宽。
- Firefox 162.0.1（headless，Marionette 2829 + 本地 HTTP 代理 18888 + 真实 Codeforces HTTPS API；Mock 页面 `http://codeforces.com/profile/tourist` 仅含 `#pageContent`）：
  - 初始 1440×1000：8 项 KPI（Total Submissions 5529 / Solved 3068 / Contests 472 / Highest Rating 3500 / Avg Rating 1972 / AC Rate 61.3% / Max Streak 6 days / Points 3438420）、成长默认 2 卡 2 canvas，首载只请求 `user.status` 与 `user.rating`；headless 环境下 auto 主题按系统偏好解析为暗色（wrapper `rgb(30, 30, 30)` / card `rgb(37, 37, 37)`），随后显式切 dark / light 正常。
  - 设置弹窗 18 项与 3 个主题选项；`tagsChart` 关闭后 13 卡 / 10 canvas、恢复后 14 卡 / 11 canvas，localStorage 持久化；Profile 全集 14 卡 / 11 canvas / 2 分段条 / 无横向溢出；成长 AC Rate 开关正常（2 卡 2 canvas）。
  - 赛时竞技：首次新增 `contest.list?gym=false` 与 `problemset.problems`，2 卡 2 canvas、2 行控制胶囊（3+7）；四类能力动态切换均 2 卡 / ≥2 canvas / 无占位。
  - 导出：`Codeforces_Analytics_Next_tourist.png` 2,400×12,430、2,737,708 B；导出后恢复 Profile、15 canvas / 18 卡（成长 2、赛时 2、画像 14）、无占位，标题/头部/宽度/按钮/进度行恢复。
  - 缓存：IndexedDB `cf-analytics-next-cache` v2，stores `datasets` 与 `profiles`；`tourist` 记录 schemaVersion 2、5,529 条提交、311 条 rating 及全部 analytics 键；`datasets` 含 `problemset` 与 `contestList`（2,185 场）；900px 重载仅请求 `user.status?handle=tourist&from=1&count=100` 与 `user.rating`，进入赛时 Tab 复用 datasets 不再请求 catalog。
  - 小窗口：Windows 上 Firefox 窗口最小宽度为 500px（`SetWindowRect(420)` 被钳制为 innerWidth 500），成长 2 卡 / 画像 14 卡（11 canvas / 2 分段条）卡片宽 438px、wrapper 480px、无横向溢出（`scrollWidth - innerWidth = 0`）。
  - 临时截图已用于本地目视核对（成长、暗色成长、画像、赛时、能力、导出后、小窗口成长/画像），未纳入仓库。
- 验证局限：真实 `https://codeforces.com/profile/*` 页面在本机仍被 Cloudflare 挑战拦截，双浏览器均通过本地 mock 页面验证真实 Codeforces API 与扩展渲染；真实 CF 页面的 DOM 结构、侧边栏/页脚关系仍需正式发布前/后人工复核。Firefox 内容脚本运行在隔离世界，页面脚本无法读取 ECharts option，图表 option、点击周期/VP 点、brush 框选等交互由 Chrome 冒烟覆盖；Firefox 覆盖 DOM/canvas/导出/缓存/响应式。
- 发布记录（2026-12-18）：提交 `40f5ce4ddea92918921a2562a3b0725d9ba6c8d3` 已打 `v1.2.0-rc.1`（tag 对象 `a8849b9167948e1368f7b0b3f8299ada0ee5a143`，未移动历史 tag）；Actions run `50209334695` 成功（build 28s、publish 7s、`submit-amo` skipped、隐私政策 PATCH skipped，AMO 与 Chrome/Edge 均未收到上传）；GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0-rc.1 ，资产 `cf-analytics-next-1.2.0-rc.1.zip`（441,246 B，SHA-256 `c70fa9353c0c56d151a619aba997de0a89f3f0247530223957df21ed320417d6`）、`cf-analytics-next-1.2.0-rc.1-source.zip`（804,017 B，SHA-256 `192a778fdda7377fd59e1873a07bf485fc68e5e1ae42b6dead611bd50480dc02`）、`SHA256SUMS.txt`（205 B），下载后 `sha256sum -c` 通过；AMO 版本 6877813 与历史 tag 未动，稳定 `v1.2.0` 尚未发布。

### 11.12 两 Tab 布局与图表交互调整（2026-12-18，未发布）

前置说明：在 `v1.2.0-rc.1` 之后按用户反馈将仪表盘从三 Tab 整合为两 Tab（周期数据 / 全局画像），共 16 张可配置图表；这些改动尚未创建 `v1.2.0-rc.2` 或稳定版 tag，历史 `v1.2.0-rc.1`、`v1.1.0` 与 `v1.0.0` tag 未移动。

- 自动化：`node --test tests/*.test.mjs` 65/65 通过；`node --check content.js popup.js src/*.js scripts/*.mjs` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库目录）：60/60 项冒烟检查通过，控制台无错误、无 dialog。
  - 仅 `Periodic Data` / `Profile` 两 Tab；8 项 KPI；周期数据 3 卡（周期成长/赛时能力/累计解题），控件全部内嵌对应卡片（周期卡 1 行 8 胶囊，能力卡 2 行 6+4，轨迹卡 1 行 3），无顶部全局控件。
  - 全局画像 13 卡：轨迹、Rating、标签、弱点、语言题量与平均难度、判定、速度、尝试与参赛类型、错误诊断、时间/内存散点、时段、未解决题；弱点与标签相邻；语言图双轴（26 项题量 bar + 22 项平均难度 line）；尝试次数与参赛类型合并为双列分段条。
  - 标签图 39 个标签全显示，柱状图 `dataZoom` 为垂直方向，滚轮平移 range（slider + inside，inside `zoomLock: false`、`zoomOnMouseWheel: false`、`moveOnMouseWheel: true`）；可切饼图（39 行滚动图例）并切回柱状图。能力模式/粒度/指标与轨迹模式互不影响。
  - 导出 `Codeforces_Analytics_Next_tourist.png`（2,400×12,714，2,965,731 B）后恢复 Profile、14 canvas（周期 3 + 画像 11）、标题/按钮/宽度/进度行并移除导出样式；设置 16 项；900px 重载仅请求 `user.status?handle=tourist&from=1&count=100` 与 `user.rating` 并复用 catalog；420px 无横向溢出（卡片 347px）。
- 验证局限：本轮仅执行 Chrome 冒烟；Firefox 162.0.1 的 11.11 记录针对三 Tab 的 `v1.2.0-rc.1` 构建，不能代表当前两 Tab 实现。正式发布前需用当前代码补齐 Firefox 回归（至少覆盖两 Tab、标签滚动/柱饼切换、合并图卡、导出、900px 增量与 500px 最小窗口）。

### 11.13 选择记忆、单卡重绘与标签/弱点滚动饼图调整（2026-12-18，未发布）

前置说明：在 11.12 的两 Tab 构建之上继续按反馈调整交互；仍未创建 `v1.2.0-rc.2` 或稳定版 tag，历史 `v1.2.0-rc.1`、`v1.1.0` 与 `v1.0.0` tag 未移动。11.12 的 60/60 记录对应当前这些交互调整之前的构建。

- 自动化：`node --test tests/*.test.mjs` 65/65 通过；`node --check content.js popup.js src/*.js scripts/*.mjs` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库目录）：当前交互冒烟 46/46 通过，控制台无错误、无 warning、无 dialog。
  - 仅 `Periodic Data` / `Profile` 两 Tab；8 项 KPI；周期数据 2 卡（周期成长/赛时能力，累计解题已移入全局画像），控件内嵌对应卡片（周期卡 1 行 8 胶囊，能力卡 2 行 6+4），无顶层全局控件。
  - 全局画像 14 卡，顺序为轨迹、累计解题、Rating、标签、弱点、语言题量与平均难度、判定、速度、尝试与参赛类型、错误诊断、时间/内存散点、时段、未解决题；弱点紧邻标签（索引 3/4）。
  - 单卡重绘：周期粒度、能力模式/粒度/指标与轨迹模式切换只重绘目标卡，其余卡保留、页面滚动位置不变（能力 626→626，轨迹 234→234）；标签/弱点视图切换同样保持页面位置。
  - 选择记忆：重载后 `activeTab=profile`、标签与弱点均为饼图、`trajectoryMode=VP`、`growthGranularity=Quarterly`、能力 mode=Contest + metric=speed 均保留；重载只请求 `user.status?handle=tourist&from=1&count=100` 与 `user.rating`，复用 IndexedDB `datasets`（`contestList` schemaVersion 2、`problemset` schemaVersion 2），未再请求 catalog。
  - 标签图 39 个标签全显示，柱状图 X 轴固定 0..962；弱点图 37 个 eligible 标签全显示，柱状图 X 轴固定 1..1.8；两图滚动时滚轮平移 `dataZoom`（标签 range [0,38.4615]→[1.9231,40.3846]，弱点 [0,40.5405]→[2.0270,42.5676]），X 轴刻度不变；均可切换为全量滚动图例饼图（标签 39 行、弱点 37 行，弱点图例显示平均尝试倍数如 “string suffix structures : 1.78×”）；切片与图例色块为 2px 边框 #b0b0b0，判定/错误诊断饼图同样 2px。
- 验证局限：本轮仅执行 Chrome 当前交互冒烟（46 项）；Firefox 回归待补。11.12 已覆盖的设置 16 项、导出（2,400×12,714）、900px 重载与 420px 响应式未在当前交互调整上重跑，下一候选发布前需连同 Firefox 一并回归。

### 11.14 单页控件仪表盘、控件库与编辑布局（2026-12-18，纳入 v1.2.0-rc.2）

前置说明：在 11.13 的两 Tab 构建之上改为单页控件仪表盘；仍未创建新 tag，历史 `v1.2.0-rc.1`、`v1.1.0`、`v1.0.0` 未移动。

- 自动化：`node --test tests/*.test.mjs` 74/74 通过；`node --check` 覆盖 `content.js`、`popup.js`、`src/*.js`、`scripts/*.mjs`；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库目录）：strict smoke 50/50 通过，无控制台错误/warning、无异常、无 dialog。
  - 移除标签页与顶层 Tab 栏；默认仅渲染 7 个控件（周期成长趋势、难度条形、标签条形、累计解题、提交时段分布、解题用时与难度、内存消耗与难度），设置弹窗仅保留主题、语言与保存/取消，控件库只列出隐藏控件并支持拆分视图添加（如难度饼图、标签饼图独立于条形图）。
  - `Edit layout` 模式：显示工具栏与拖动把手；拖动排序、上移/下移；宽度胶囊 1/3、1/2、2/3、100%；隐藏控件；`Reset layout` 恢复 7 控件默认布局；重载后顺序、宽度与可见性保留。
  - 编辑栏插入后卡片高度按 `data-cf-base-height + edit bar + 8` 增长，图表宿主改为独立 `.cf-card-chart` flex 容器并通过 `initChartOn` 自动包裹，编辑前后图表高度与画布一致。
  - 横向柱状图（标签、弱点、判定/速度/尝试/错误诊断及双分布子图）grid 底部固定 `36px`，X 轴刻度可见；标签/弱点条形图保留 Show all/Collapse（展开高度 `Math.max(480, 96 + rows*26)`、关闭 dataZoom；饼图无展开按钮）；弱点 Other 仍按合并标签的尝试/通过加权。
  - 周期成长图默认显示 4 条线/柱系列，提交数 `submissions` 为灰色折线（yAxisIndex 1，`#90a4ae`，宽 1.5，symbol none），悬停提示与抽屉包含提交数、参赛/VP 变化；历史周期点击抽屉仍正常。
  - 窄视口（600px）所有控件整宽；有效视口跨 800px 时 150ms 防抖重绘；导出在有效视口 1200px 下重绘当前布局（PNG 宽 2400px），隐藏编辑控件并在结束后恢复布局与编辑模式。
- 验证局限：本轮仅执行 Chrome strict smoke（50 项）与 Node 自动化；Firefox 及真实 Edge 回归仍待补，下一候选发布前需重新回归。

### 11.15 周成长控件拆分（2026-12-18，纳入 v1.2.0-rc.2）

前置说明：在 11.14 的单页控件仪表盘上继续拆分周成长图；仍未创建新 tag，历史 `v1.2.0-rc.1`、`v1.1.0`、`v1.0.0` 未移动。

- 自动化：`node --test tests/*.test.mjs` 74/74 通过；`node --check` 覆盖 `content.js`、`popup.js`、`src/*.js`、`scripts/*.mjs`；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库目录）：strict smoke 54/54 通过，无控制台错误/warning、无异常、无 dialog。
  - `src/chart-catalog.js` 由 27 项扩展为 30 项：`growthVolumeChart`（solved/submissions）、`growthRatingChart`（avg/max）、`growthAcRateChart`（acRate）、`growthContestsChart`（contests）；默认布局仍为 7 项且首项为 `growthVolumeChart`，其余三个成长控件在控件库中。`normalizeWidgetLayout` 将旧布局里的 `growthChart` 迁移为 `growthVolumeChart`。
  - 每个成长控件的 Y 轴按自身指标动态构建：解题与提交趋势为单计数轴（提交数仍为 `#90a4ae` 折线，yAxisIndex 0，宽 1.5，symbol none）；难度趋势为单难度轴（平均/最大难度两条线）；AC 率趋势为右侧 0–100% 轴；参赛趋势为单计数轴柱状。tooltip 只列出该控件声明的指标。
  - 周期粒度胶囊仍为全局状态，切换后通过 `redrawGrowthWidgets` 重绘所有 growth/cumulative 控件；原卡片内指标开关已移除。
- 验证局限：本轮仅执行 Chrome strict smoke（54 项）与 Node 自动化；Firefox 及真实 Edge 回归仍待补，下一候选发布前需重新回归。

### 11.16 同行控件等高与控件库例图预览（2026-12-18，纳入 v1.2.0-rc.2）

前置说明：在 11.15 的 30 控件单页仪表盘上调整卡片等高与控件库窗口；仍未创建新 tag，历史 `v1.2.0-rc.1`、`v1.1.0`、`v1.0.0` 未移动。

- 自动化：`node --test tests/*.test.mjs` 76/76 通过；`node --check` 覆盖 `content.js`、`popup.js`、`src/*.js`、`scripts/*.mjs`；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108（headless，HTTPS mock 443 + 真实 `user.status` fixture，CDP 加载仓库目录）：strict smoke 59/59 通过，无控制台错误/warning、无异常、无 dialog。
  - 占位与成品卡片写入 `data-cf-intrinsic-height`；`getWidgetIntrinsicHeight` 读取固有高度，缺失（如未解决题自动高度）时临时设 `height:auto` 测量并扣减编辑栏高度；`equalizeWidgetRowHeights` 将卡片重置为固有高度，按顶部距离 2px 内分行，取本行最大值写回 `data-cf-base-height` 与行内高度，并在编辑态叠加编辑栏高度、调用 `chart.resize()`。
  - 等高已接入占位渲染、`renderDashboard` 完成、`redrawChartCard` 单卡重绘及视口/宽度防抖重绘；初始默认 7 控件两行等高、编辑态等高且图表宿主高度不变、Show all 后与添加控件后仍保持等高。
  - 控件库弹窗扩大为 `width: min(1120px, 100%)`、`height: min(840px, calc(100vh - 40px))`，内容为 `repeat(auto-fill, minmax(240px, 1fr))` 网格与独立滚动列表，展示全部 30 个控件。
  - 每个控件有 140px 预览：普通控件使用 `buildWidgetPreviewOption` 的静态 ECharts 小图（`animation:false`），未解决题为 DOM 题号标签，尝试/参赛类型双分布为两个并排子图，共 32 个预览图表实例；已在面板的控件显示“已在仪表盘”徽标，其余显示“添加”，添加后弹窗重建并刷新状态；关闭/重开/重建前通过 `disposeLibraryPreviews` 释放实例。
  - 人工查看 1440×901 截图：弹窗居中、4 列网格、预览与名称/按钮清晰，弹窗高度适配视口且内部滚动正常；新弹窗保持零圆角与平面主题。
- 验证局限：本轮仅执行 Chrome strict smoke（59 项）与 Node 自动化；Firefox 及真实 Edge 回归仍待补，下一候选发布前需重新回归。

### 11.17 拆开每题尝试次数与参赛类型分布（2026-12-18，纳入 v1.2.0-rc.2）

前置说明：在 11.16 的 30 控件单页仪表盘上，将原先 3 个合并的 `attemptsParticipantChart{Pie,HBar,VBar}` 拆为 6 个独立控件；总计 33 个控件（默认仍 7 个），未创建新 tag。

- 目录：`attemptsChart{Pie,HBar,VBar}`（`attempts`）与 `participantChart{Pie,HBar,VBar}`（`participantType`）均为普通 `categorical` 控件；移除 `categoricalPair` 类型及其并排子图绘制/预览/占位分支与 i18n `attemptsParticipant` 键。
- 迁移：`normalizeWidgetLayout` 通过 `legacyWidgetIds` 把旧合并 id 按原视图映射为两个独立 id（pie→pie、hBar→hBar、vBar→vBar），保留原宽度；重复 id 自动去重；`growthChart`→`growthVolumeChart` 旧迁移保留。
- 自动化：`node --test tests/*.test.mjs` 76/76 通过；`node --check` 覆盖 `content.js`、`popup.js`、`src/*.js`、`scripts/*.mjs`；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108 strict smoke（HTTPS mock + `tourist` fixture，CDP 加载仓库）60/60 通过，无控制台错误/warning、无异常、无 dialog：
  - 控件库初始 26 个待添加控件，共 33 张预览卡/33 个预览宿主/32 个 ECharts 预览实例（未解决题为 DOM 题号标签），无任何合并控件 id。
  - 分别添加尝试次数饼图与参赛类型饼图：各为独立单图卡片、单 canvas、标题分别为 `Attempts per Solved Problem · Pie` 与 `Participant Type · Pie`，添加后库内待添加数 18。
  - 旧布局 `attemptsParticipantChartPie(half)` + `attemptsParticipantChartHBar(full)` + `participantChartHBar(full)` 迁移为 `attemptsChartPie`、`participantChartPie`、`attemptsChartHBar`、`participantChartHBar`（保留 half/full 宽度并去重），横向两个控件标题分别为 `Attempts per Solved Problem · Horizontal` 与 `Participant Type · Horizontal`，各只有一个图表实例；旧 `growthChart`→`growthVolumeChart` 同时验证。
- 验证局限：本轮仅执行 Chrome strict smoke（60 项）与 Node 自动化；Firefox 及真实 Edge 回归仍待补，下一候选发布前需重新回归。

### 11.18 离线控件测试页与饼图尾部合并（2026-12-18，纳入 v1.2.0-rc.2）

需求（m02356）：提供测试页面一次性验收所有控件；饼图合并后的余项过大，要求只合并最稀疏的尾部，让余项只占很小比例。

- 新增 `dev/widget-gallery.html`（配套 `dev/gallery-flag.js`、`gallery-data.js`、`gallery.js`）：直接打开即可离线加载真实 `content.js`、主题与交互代码，不访问 Codeforces API、不读写 IndexedDB；合成数据含 9 场比赛、8 条 rating、919 条提交/410 道已解、16 个难度桶、14 个标签，覆盖全部 33 种控件及 4 类参赛类型、4 档尝试次数、6 档解题耗时和 4 档错误测试分布；页面顶部可一键显示全部控件或恢复默认 7 控件布局。
- `content.js` 在脚本尾部检测 `__CF_WIDGET_GALLERY__` 后暴露 `CFWidgetGallery.mount/showAll/resetLayout` 并跳过真实初始化；`gallery.js` 负责挂载、状态统计与按钮控制。
- 新增 `src/pie-merge.js`（UMD，全局 `CFPieMerge`），`content.js` 的 `mergePieEntries` 调用 `CFPieMerge.mergeEntries(entries, { otherLabel: t('otherSlices') })`；`manifest.json` 脚本顺序在 `src/contest.js` 与 `content.js` 之间插入 `src/pie-merge.js`。
- 合并规则：按值降序保留前 8 个切片；仅在尾部从最小切片开始累计，若合并后 Other 占总值不超过 5% 则接受，达到上限后停止；可行合并数少于 2 时不生成 Other，直接保留排序后的全部切片。弱点饼图仍以尾部合并标签的 tries/solved 加权计算 Other。
- 自动化：`node --test tests/*.test.mjs` 83/83 通过（新增 `tests/pie-merge.test.mjs`、`tests/gallery.test.mjs`）；`node --check` 覆盖 `content.js`、`popup.js`、`src/*.js`、`scripts/*.mjs`、`dev/*.js`；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108 strict smoke（CDP 直接打开本地测试页）22/22 通过，无控制台错误/warning、无异常、无 dialog：
  - 测试页初始 33 张控件卡、32 个 ECharts canvas 与 14 个未解决题 DOM 标签，状态为“已渲染 33 / 33 个控件 · 410 道已解题目 · 919 条提交”；“恢复默认布局”回到 7 个默认控件，“显示全部控件”恢复 33 个。
  - 控件库为 1120×840 大窗口，33 张预览卡/33 个预览宿主/32 个 canvas，全部控件显示“已在仪表盘”。
  - 难度饼图输入 16 个桶，输出 14 片（保留前 8，尾部最小 3 桶并入 Other，其余尾部桶保持独立，Other 最后），Other=13/410=3.17%，图例最后一行 `Other : 13`；标签饼图输入 14 个标签且尾部最小项合并即超 5%，因此不生成 Other（符合规则）。
  - 截图人工检查：测试页顶部、饼图区域与控件库弹窗均正常；难度饼图图例 14 行由 `.cf-pie-legend` 内部滚动承载（400px 卡片高度下约显示 12 行，其余可滚动查看）。
- 验证局限：本轮仅执行 Chrome strict smoke（22 项）与 Node 自动化；Firefox 及真实 Edge 回归仍待补，下一候选发布前需重新回归。未创建新 tag 或发布。

### 11.19 Rating 与表现时间轴悬浮与饼图 Other 图例明细（2026-12-18，纳入 v1.2.0-rc.2）

需求（m02682）：需要为 Rating 与表现分增加悬浮信息；合并成 Other 的项应在右侧图例中 Other 之后展开显示。

- `drawContestTrajectoryChart` 的 tooltip 改为 `trigger: 'axis'`，轴指示线使用 `tokens.axisPointer`；formatter 读取 `Number(list[0].axisValue)`，对每个参数用 `data.value[0]` 与轴值距离选出最近场次，通过 `sessionById.get(data.sessionId)` 展示既有场次详情。仅模拟 Rating 的虚拟赛点（折线 `symbol:'none'`）因此在时间轴任意位置可悬停显示。
- `src/pie-merge.js` 的 Other 增加按值降序的 `mergedEntries`（加权模式保留 `solved`/`tries`）。`content.js` 的 `renderPieBody` 在 Other 图例行后追加 `cf-pie-legend-children` 子列表（`data-cf-pie-other-items`）：每项 `data-cf-pie-other-item`、`–` 前缀、0.76em 弱化文字、左缩进 19px；文本使用 `options.legendFormatter`（弱点按 tries/solved 加权格式）或默认 `label : value`；无 Other 或无 `mergedEntries` 时不显示。
- 自动化：`node --test tests/*.test.mjs` 84/84 通过（更新 `tests/pie-merge.test.mjs`、`tests/theme.test.mjs`）；`node --check` 覆盖 `content.js`、`popup.js`、`src/*.js`、`scripts/*.mjs`、`dev/*.js`；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108 strict smoke（直接打开离线测试页）18/18 通过，无控制台错误/warning、无异常、无 dialog：
  - 难度饼图 `Other : 13`，其后 3 个子项 `800 : 6`、`2200 : 5`、`2400 : 2`（合计 13），子项字号 12.16px 小于主行 13.12px；仅有一个 Other 明细容器；图例滚动到底后子项可见。判定饼图同样展开 Other 的 3 个子项（首项 `PARTIAL : 1`）。
  - `Rating 与单场表现` tooltip 为 `axis` 触发；真实鼠标悬停在仅模拟 Rating 的 Virtual 场次显示“Gallery Virtual Round / 2026/11/25 · Virtual / Official Rating: Unrated / Simulated Rating: 1538 / Session Replay”；悬停官方场次显示 `1530 → 1538`、`Estimated Performance: 2549`、`Simulated Rating: 1538`、`Rank: 909`；沿时间轴移动时切换场次。
  - 人工查看 1576×901 截图：Other 行后子项缩进、弱化并显示 `–` 前缀，布局正常；图例滚动到底时 Other 与子项完整可见。
- 验证局限：本轮仅执行 Chrome strict smoke（18 项）与 Node 自动化；Firefox 及真实 Edge 回归仍待补，下一候选发布前需重新回归。未创建新 tag 或发布。

### 11.20 v1.2.0-rc.2 发布候选与验证（2026-12-19）

- 本候选（manifest 保持 `1.2.0`，tag `v1.2.0-rc.2`）打包 11.14–11.19 的单页控件仪表盘功能：默认 7 个/共 33 个控件、带实时例图的 1120×840 控件库、布局编辑与同行等高、四个周期成长控件、拆分后的尝试次数/参赛类型控件、离线测试页、饼图 Other 尾部合并与图例明细、Rating 与表现时间轴悬浮；`v1.2.0-rc.1` 的初始三 Tab 构建保留为历史候选。
- 自动化：`node --test tests/*.test.mjs` 84/84 通过（补充 v1.2.0-rc.2 发布说明断言）；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- 浏览器：沿用 11.14–11.19 在当前代码上的 Chrome 158 strict smoke 记录（50/50、54/54、59/59、60/60、22/22、18/18，均无控制台错误/warning/异常/dialog）；离线测试页 33 个控件、32 个 ECharts canvas、14 个未解决题 DOM 标签，难度饼图 16 桶输出 14 片、Other=13/410=3.17% 并在图例展开 3 项，标签饼图不生成 Other。
- 发布结果：2026-12-19 tag `v1.2.0-rc.2`（annotated tag 对象 `012ece96908b4d4e81508d4663599d2866a68de9`，指向提交 `39e8b3c7d88250f9700333bb923d12d653143c14`）已推送；Actions run `50348964386` 成功（build 23s、publish 13s、`submit-amo` skipped、AMO 隐私政策步骤 skipped，无 AMO/商店上传），GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0-rc.2 （2026-12-18T17:25:14Z 发布）；资产 `cf-analytics-next-1.2.0-rc.2.zip`（454,796 B）、`cf-analytics-next-1.2.0-rc.2-source.zip`（896,065 B）、`SHA256SUMS.txt`（205 B），下载后 `sha256sum -c` 通过；manifest 保持 `1.2.0`，历史 tag 未移动。
- 验证局限：Firefox 162.0.1 的 11.11 记录针对 `v1.2.0-rc.1` 三 Tab 构建；当前单页控件界面的 Firefox 与真实 Edge 回归仍待补，稳定 `v1.2.0` 发布前需完成 Firefox 回归。本候选只发布 GitHub prerelease，不提交 AMO、Chrome Web Store 或 Microsoft Edge Add-ons。

### 11.21 content.js 模块拆分重构（2026-12-19）

按批准的 refactor plan 将 `content.js` 中与 DOM/ECharts 无关的通用逻辑拆分为四个 UMD 模块，均在 `src/pie-merge.js` 之后、`content.js` 之前加载（`manifest.json` 与 `dev/widget-gallery.html` 同步更新），行为、样式、文案与存储键保持不变：

- `src/i18n.js`（`CFI18n`）：中英文字典与 `translate` / `escapeHtml` / `typeLabel` / `granularityLabel`。
- `src/format.js`（`CFText`）：`createText` 注入 `escapeHtml` / `translate`，提供日期、时钟、相对时间、题目与比赛链接、Rating 颜色与徽章、题目行及周期变化 HTML、`validRelativeSeconds`。
- `src/chart-entries.js`（`CFChartEntries`）：速度/尝试/参赛常量、条目排序与构建、分类条形标签与 tooltip。
- `src/widget-previews.js`（`CFWidgetPreviews`）：`createPreviewOptions` 构建 33 个控件库例图配置。
- `content.js` 保留状态、DOM 与 ECharts 渲染逻辑，并保留同名薄包装保持调用点不变。
- 自动化：`node --test tests/*.test.mjs` 114/114 通过（新增 `tests/i18n.test.mjs`、`tests/format.test.mjs`、`tests/chart-entries.test.mjs`、`tests/widget-previews.test.mjs`）；`node --check` 覆盖 `content.js`、`popup.js`、`src/*.js`、`scripts/*.mjs`、`dev/*.js`；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108 strict smoke（离线测试页 CDP）19/19 通过，无控制台错误/warning、无异常：初始 33 张控件卡/32 个 canvas/状态“410 道已解题目 · 919 条提交”；恢复默认布局 7 张卡、显示全部恢复 33 张卡/32 个 canvas；控件库弹窗 1120×840、33 张预览卡/33 个预览宿主/32 个 canvas。
- 验证局限：本轮仅执行 Chrome strict smoke 与 Node 自动化；Firefox 与真实 Edge 回归仍待补。未创建 tag、未发布、未改变版本号。

### 11.22 离线控件测试页恢复默认布局状态修复（2026-12-19）

- 现象：`dev/gallery.js` 的 `runLayoutAction(action, prefix)` 通过 `action === globalThis.CFWidgetGallery.resetLayout` 判断动作类型，但点击处理器传入匿名包装函数，身份比较永不成立，恢复默认布局后状态栏仍显示“全部控件”。
- 修复：`runLayoutAction` 改为显式接收状态前缀参数；`showAll` 传“全部控件”，`resetLayout` 传“默认布局”，不再比较函数身份。
- 回归：`tests/gallery.test.mjs` 新增源码断言，覆盖两个按钮传入的前缀及不再使用函数身份比较；Chrome 158.0.8127.108 headless CDP strict smoke 7/7 通过（恢复默认布局后状态为“默认布局 · 已渲染 7 / 33 个控件 · 410 道已解题目 · 919 条提交”，7 卡片/7 canvas；显示全部恢复 33/33，无控制台错误/warning）。
- 自动化：`node --test tests/*.test.mjs` 114/114；`node --check` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- 验证局限：本轮仅 Chrome strict smoke 与 Node 自动化；Firefox/Edge 回归仍待补。
- 发布结果：2026-12-19 tag `v1.2.0-rc.3`（annotated tag 对象 `7b9712a790cfbf117e49d4e9d4744a58597329fd`，指向提交 `6e0f323c450054dea24e611ad548fa25901d43ba`）已推送；Actions run `50475719304` 成功（build 21s、publish 14s、`submit-amo` skipped、AMO 隐私政策步骤 skipped，无 AMO/商店上传），GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0-rc.3 （2026-12-19T10:22:29Z 发布）；资产 `cf-analytics-next-1.2.0-rc.3.zip`（457,777 B）、`cf-analytics-next-1.2.0-rc.3-source.zip`（913,344 B）、`SHA256SUMS.txt`（205 B），下载后 `sha256sum -c` 通过，扩展 zip 含 `manifest.json` 版本 `1.2.0` 与四个新模块；manifest 保持 `1.2.0`，历史 tag 未移动。

### 11.23 Firefox 个人默认布局固化为项目默认布局（2026-12-19）

- 需求来源：用户要求将其 Firefox 中使用的默认控件布局作为项目默认布局。通过读取当前默认 Firefox profile 的 `storage/default/https+++codeforces.com/ls/data.sqlite`（`cf_analytics_settings`，Snappy 压缩）获取实际布局。
- 默认布局更新为 8 个控件，顺序与宽度：
  - `ratingChartBar` / full
  - `tagsChartBar` / full
  - `growthVolumeChart` / full
  - `cumulativeChart` / full
  - `performanceChart` / half
  - `memoryChart` / half
  - `timeOfDayChart` / full
  - `unsolvedChart` / full
- `src/chart-catalog.js` 的 `defaultWidgetLayout` 与 `tests/chart-catalog.test.mjs` 的 `expectedDefaults` 同步更新；已有用户设置不受影响（首次使用与“重置布局”采用新默认）。
- 自动化：`node --test tests/*.test.mjs` 114/114；`node --check src/chart-catalog.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108 headless CDP strict smoke 11/11 通过：离线测试页初始 33/33，点击“恢复默认布局”后状态为“默认布局 · 已渲染 8 / 33 个控件 · 410 道已解题目 · 919 条提交”，控件顺序与宽度完全匹配，7 个 ECharts canvas + 未解决题 14 个链接，显示全部恢复 33/33，无控制台错误/warning。
- 验证局限：本轮仅 Chrome strict smoke 与 Node 自动化；Firefox/Edge 回归仍待补。未创建 tag、未发布、未改变版本号。

### 11.24 v1.2.0-rc.4 与稳定 v1.2.0 发布结果（2026-12-19）

- `v1.2.0-rc.4`：tag 对象 `b7c7d84f43464ace715c82954ddc9041b6e533c0`，指向提交 `a79a7249db686f8b81311af2d35499e6e077588a`；Actions run `50480464455` 成功（build 23s、publish 12s、`submit-amo` skipped、AMO 隐私政策步骤 skipped，无 AMO/商店上传），GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0-rc.4 ；资产 `cf-analytics-next-1.2.0-rc.4.zip`（457,789 B，SHA-256 `ed77f2afab407467c6314264850aaa22fa404eb4eb7bec0e1d2c61e405cc7e2f`）、`cf-analytics-next-1.2.0-rc.4-source.zip`（917,790 B，SHA-256 `0415cbdafe56d7b60bfb55e2e5fae45c934260a1688ca2e18870ac9b8bc05bf1`）、`SHA256SUMS.txt`（205 B），下载后 `sha256sum -c` 通过；扩展 zip 含 `manifest.json` 版本 `1.2.0` 与四个新模块，源码 zip 含本发布说明。
- 稳定 `v1.2.0`：tag 对象 `c551dfd4ba7c596930a888abd2dd9131b9b1ff45`，指向提交 `630280398413fd585efe42d76ac297c9ebb66e1e`（在 `v1.2.0-rc.4` 的 `a79a7249db686f8b81311af2d35499e6e077588a` 之后仅调整发布说明措辞）；Actions run `50480745644` 成功（build 24s、submit-amo 29s、publish 15s）；AMO listed 版本 `6888169` 已提交待审核（https://addons.mozilla.org/en-US/developers/addon/codeforces-analytics-next/versions/6888169 ），隐私政策同步 HTTP 200，GitHub Release https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0 已创建；资产 `cf-analytics-next-1.2.0.zip`（457,789 B，SHA-256 `07669d693a7b94bb80a3f7423c963407698947bf41b78c54210634c0b60c2ce0`）、`cf-analytics-next-1.2.0-source.zip`（916,794 B，SHA-256 `04365c01a9143f323af06a2a9abdc84019b5923577be0ddc29dfb8c2a4f7b52a`）、`SHA256SUMS.txt`（195 B，SHA-256 `f1351f2beb3db609b89d1ccbba0b1ed10bc3c2cfc24aba84ca7052ad760106fb`），下载后 `sha256sum -c` 通过；扩展 zip 含 `manifest.json` 版本 `1.2.0` 与四个新模块，源码 zip 含 `docs/releases/v1.2.0.md` 与测试。
- manifest 保持 `1.2.0`；历史 `v1.2.0-rc.1`、`v1.2.0-rc.2`、`v1.2.0-rc.3`、`v1.1.0`、`v1.0.0` tag 与 AMO 版本 6877813 未移动；Chrome Web Store / Microsoft Edge Add-ons 未收到上传。Firefox 当前单页界面的真实回归仍待补。

### 11.25 Firefox 个人默认布局再次固化与默认语言保持英文（2026-12-20）

- 需求来源：用户要求“把我的firefox布局设置为默认布局。不过默认语言要是英文。”通过读取默认 Firefox profile 的 `storage/default/https+++codeforces.com/ls/data.sqlite`（`cf_analytics_settings`，Snappy 压缩、UTF-8 JSON）确认其当前 `widgetLayout` 为 9 个控件；同一设置中的 `language` 为 `zh`，本次不将其带入项目默认。
- 默认布局更新为 9 个控件，顺序与宽度：
  - `ratingChartBar` / full
  - `tagsChartBar` / full
  - `growthVolumeChart` / half
  - `growthRatingChart` / half
  - `performanceChart` / half
  - `memoryChart` / half
  - `weaknessChartBar` / twoThirds
  - `unsolvedChart` / third
  - `cumulativeChart` / full
- `src/chart-catalog.js` 的 `defaultWidgetLayout` 与 `tests/chart-catalog.test.mjs` 的 `expectedDefaults` 同步更新；`timeOfDayChart` 不再属于默认布局但仍在控件库中。已有用户保存的布局与其他设置不受影响（首次使用与“重置布局”采用新默认）。
- 默认界面语言保持英文：`content.js` 的 `currentLang` 初始为 `'en'`，`normalizeLanguage` 仅将 `'zh'` 识别为中文，其余（包括尚未保存语言设置）均为英文，且不读取浏览器语言；`tests/theme.test.mjs` 新增对应源码断言。报告语言默认同样为英文。
- 自动化：`node --test tests/*.test.mjs` 148/148；`node --check src/chart-catalog.js content.js` 通过；Chrome 158.0.8127.108 headless CDP strict smoke 通过：离线测试页初始 33/33，点击“恢复默认布局”后状态为“默认布局 · 已渲染 9 / 33 个控件 · 410 道已解题目 · 919 条提交”，9 个控件的顺序与宽度完全匹配，新建无设置配置下页头导出按钮显示英文“Export data”，无控制台错误/warning。
- 验证局限：本轮仅 Chrome strict smoke 与 Node 自动化；Firefox/Edge 真实页面回归仍待补。未创建 tag、未发布、未改变版本号。

### 11.26 v1.3.0-rc.2 发布候选（2026-12-20）

- 内容：在 `v1.3.0-rc.1` 基础上加入 11.25 的 9 控件默认布局与默认英文界面，manifest 保持 `1.3.0`；RC 只创建 GitHub prerelease，不提交 AMO/Chrome/Edge。
- 校验：`node --test tests/*.test.mjs` 148/148；`node --check` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158 headless smoke 验证默认布局与英文界面对应 11.25。
- 发布结果：tag 对象 `4046a0d0533414f8a190222034e210f41b94a132` 指向提交 `18c3f232cb9fbe2e97e91f85fdedf1c6366f07a4`；Actions run `50603485466` 成功（build 与 publish 通过、`submit-amo` skipped，无 AMO/商店上传）；GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.0-rc.2 资产 `cf-analytics-next-1.3.0-rc.2.zip`（484,227 B，SHA-256 `19af0cb24b8db1aa4b43538469383d8b80b4290e1d4bc6306ccfea1cefda34a9`）、`cf-analytics-next-1.3.0-rc.2-source.zip`（996,087 B，SHA-256 `9af186c09773d96e838053ba3ba5933219dd901ee809bf7559c230928f1a8cc4`）、`SHA256SUMS.txt`（205 B，SHA-256 `8746a809aa8e0f83714e1cb97070d6f7c32aaa000b197ec6baa317eaa8358b68`）。

### 11.27 Popup 设置中心与离屏导出（2026-12-20，随后纳入 v1.3.0-rc.3）

- 需求来源：TODO.md 两项（A 截图/导出逻辑改善，B 插件设置迁移到 popup）：导出不再重绘可见仪表盘并等待动画；设置中心（语言、主题、控件排序/宽度/隐藏/添加/恢复默认）迁移到工具栏 popup，保存到扩展 `storage.local`，已打开的 profile 页即时重绘，首次从旧 `localStorage` 迁移。
- 实现：新增 `src/settings.js`（`CFSettings`：扩展 `storage.local` 键 `cf_analytics_settings`，兼容 Firefox Promise 与 Chrome callback，无扩展存储时回退页面 `localStorage`）；`manifest.json` 仅新增 `storage` 权限；popup 重写为设置中心（`popup.html`/`popup.js`，脚本顺序含 `src/i18n.js`、`src/chart-catalog.js`、`src/theme.js`、`src/settings.js`）；`content.js` 移除页内设置弹窗、齿轮与语言按钮，订阅 storage 变更；导出改为离屏 `#cf-export-stage`（fixed 左侧 -10000px、1200px 宽）渲染并等待 ECharts 动画，使用唯一子元素 ID `cf-export-kpi-row`/`cf-export-filter-banner`/`cf-export-dashboard`，finally 清理舞台、恢复按钮/`aria-busy`/视口。
- 自动化：`node --test tests/*.test.mjs` 152/152（新增 `tests/settings.test.mjs`，重写 `tests/firefox-port.test.mjs` popup 测试，更新 `chart-catalog`、`gallery`、`data-export`、`theme`、`release`）；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- Chrome 158.0.8127.108 headless CDP strict smoke（`.smoke/settings-export-smoke.cjs` 临时脚本，未入库；44/44 通过，无 console error/uncaught exception/log error/dialog）：默认 9 控件与英文界面；离屏舞台 fixed 左侧 -10000px、1200px 宽；导出 2400px 宽 PNG 且滚动位置保持；popup 设置持久化、页面实时同步、隐藏/添加/重置布局；旧 `localStorage` 迁移并删除旧键，迁移后重置布局实时生效；按钮 `aria-busy` 与禁用恢复。
- 文档同步：`README.md`、`privacy-policy.md`、`amo/metadata.json`、`docs/amo-release.md`、`docs/chrome-edge-release.md`、`docs/releases/v1.3.0.md`、`TODO.md`（已完成条目）；`docs/firefox-adaptation.md` 更新当前状态与手动验收步骤。验证局限：Firefox 162 实机对 1.3.0 设置中心/离屏导出的回归与 Edge 回归仍待补；当时未创建新 tag、未发布，manifest 保持 `1.3.0`；后续候选与发布见 11.28。

### 11.28 v1.3.0-rc.3 发布候选（2026-12-20）

- 内容：在 `v1.3.0-rc.2` 基础上纳入 11.27 的 toolbar popup 设置中心（扩展 `storage.local` 与旧 `localStorage` 迁移）和离屏 1200px 高清导出，页头移除齿轮与语言按钮；manifest 保持 `1.3.0`；RC 只创建 GitHub prerelease，不提交 AMO/Chrome/Edge。
- 校验：`node --test tests/*.test.mjs` 152/152；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158.0.8127.108 headless CDP strict smoke 44/44（设置持久化、实时同步、旧设置迁移、离屏导出）；`git diff --check` 通过。
- 发布结果：tag 对象 `04dc3d22725dfd17f80ff7e03d890eb7b149b23d` 指向提交 `f6899d4099f98c1bea3936b2062f10de0a715dae`；Actions run `50608066257` 成功（build 与 publish 通过、`submit-amo` skipped，无 AMO/商店上传）；GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.0-rc.3 资产 `cf-analytics-next-1.3.0-rc.3.zip`（490,060 B，SHA-256 `bb9d648e69c71197832eb8a89b4be2e695f6d0fe4b20163de2aa127c5317ccda`）、`cf-analytics-next-1.3.0-rc.3-source.zip`（1,011,513 B，SHA-256 `a417652bf70a8f2783b8cf504dcd119143a46c8b90e7de625d0b68621878b932`）、`SHA256SUMS.txt`（205 B，SHA-256 `86f58a3d193b92c711946a75dbda7013285b4c7b1b7c385673988e709d12da14`）。

### 11.29 Popup 精简为语言/主题与中文同步修复（2026-12-20，随后纳入 `v1.3.0-rc.4`）

- 需求来源：用户反馈设置里不要放布局设置，只保留语言和主题；切换到中文后 Codeforces 页面栏目仍未变中文。
- 实现：`popup.html`/`popup.js` 移除控件库/布局面板与 `CFChartCatalog` 依赖，仅保留语言（English/简体中文）、主题（自动/浅色/深色）与底部链接；`normalizeSettings` 保留 `widgetLayout` 等其余字段；popup 修改改为 `settingsApi.save` 单次完整写入（旧 `update` 需先 `load` 再写，弹窗立即关闭时存在丢失修改的竞态）；`src/i18n.js` 补齐 `popupTitle` 与 `btnGoToCF` 中英文案，删除已不用的 popup 布局键。
- 验证：`node --test tests/*.test.mjs` 152/152；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158.0.8127.108 headless CDP strict smoke 33/33（popup 仅语言/主题、无布局控件、单次保存保留旧 8 控件布局、切换中文后立即关闭 popup 仍保存并即时重绘页面、刷新后保持中文、主题切换保持布局、页头编辑布局仍可用，无 console error）。
- 验证局限：Firefox 162 实机与 Edge 回归仍待补；上述改动随后纳入 `v1.3.0-rc.4`（见 11.32），manifest 保持 `1.3.0`；商店稳定版仍为 `v1.2.0`。

### 11.30 页面内设置与扁平化 UI（2026-12-20，随后纳入 `v1.3.0-rc.4`）

- 需求来源：用户要求设置回到页面内（语言与主题），保留工具栏 popup 的两项设置；界面改为扁平化尖角设计；KPI 数据按原插件样式着色。
- 实现：页头在编辑布局之后新增 `Settings` 按钮，打开 `#cf-settings-modal`（仅语言 English/简体中文与主题 自动/浅色/深色），保存后即时重绘并保留 `widgetLayout`；popup 仍只保留语言/主题；`content.js` 与 `popup.html` 改用零圆角、无模糊阴影的扁平面板/按钮；`src/theme.js` 为 8 项 KPI 提供逐项颜色（浅色与深色主题），`renderKpiRow` 输出 `data-cf-kpi` 与左侧 4px 色条/同色数值；导出按钮、设置按钮与分享按钮在导出期间一并禁用。
- 验证：`node --test tests/*.test.mjs` 153/153（`tests/theme.test.mjs` 新增 KPI 分色与扁平化断言，`tests/data-export.test.mjs` 更新禁用按钮列表）；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；Chrome 158.0.8127.108 headless 打开离线 `dev/widget-gallery.html`，验证页头 Settings 弹窗仅语言/主题、选择深色+中文保存后页面即时重绘、8 项 KPI 颜色与左侧 4px 色条、弹窗/按钮/容器零圆角；未跑扩展后台真实 Codeforces 页面与 Firefox/Edge 实机回归。
- 状态：manifest 保持 `1.3.0`，随后纳入 `v1.3.0-rc.4`（见 11.32）；Firefox 162/Edge 实机回归仍待补。

### 11.31 KPI 2×4 与难度趋势系列开关（2026-12-20，随后纳入 `v1.3.0-rc.4`）

- 需求来源：用户要求 8 项 KPI 放大并改为 2×4，同时可在题目难度趋势中关闭最高难度/平均难度。
- 实现：`content.js` 的 `.cf-kpi-row` 在视口不小于 800px 时为 4 列 2 行，小于 800px 时加 `.cf-kpi-row-compact` 为 2 列 4 行；卡片加高（`min-height: 92px`、`padding: 14px 16px`）并放大标签（0.88em）与数值（1.9em）；离屏导出视口 1200px 仍为 4 列。题目难度趋势新增 Series/系列 chips（平均难度、最高难度）与可点击图例，新增设置字段 `growthRatingSeries: { avg, max }` 存入 `cf_analytics_settings`；切换粒度、刷新或 popup 保存后保持，隐藏系列从 tooltip 移除，重绘时 chips 与图例同步。
- 验证：`node --test tests/*.test.mjs` 153/153（`tests/theme.test.mjs` 覆盖 KPI 4 列/紧凑 2 列/字号与难度趋势 normalize/state/chips/图例/tooltip/持久化）；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；Chrome 158.0.8127.108 headless 打开离线 `dev/widget-gallery.html` 共 23 项冒烟全部通过（KPI 4 列 2 行、卡片 311.75×92、标签 14.08px、数值 30.4px；700px 视口 2 列 4 行；Series/图例切换与刷新保持、tooltip 同步、切季度保持隐藏）；`web-ext lint` 0 errors / 0 notices / 19 warnings；未跑扩展后台真实 Codeforces 页面与 Firefox/Edge 实机回归。
- 状态：manifest 保持 `1.3.0`，随后纳入 `v1.3.0-rc.4`（见 11.32）；Firefox 162/Edge 实机回归仍待补。

### 11.32 v1.3.0-rc.4 候选与发布（2026-12-20）

- 内容：在 `v1.3.0-rc.3` 基础上纳入 11.29–11.31 的 popup 精简/中文同步修复、页头设置与扁平化 UI/KPI 分色、KPI 2×4 放大网格与题目难度趋势系列开关；manifest 保持 `1.3.0`；RC 只创建 GitHub prerelease，不提交 AMO/Chrome/Edge。
- 校验：`node --test tests/*.test.mjs` 153/153；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158.0.8127.108 headless CDP strict smoke 33/33（popup 精简、单次保存、中文同步、旧 8 控件布局保留），离线 gallery 验证页面设置（深色+中文即时重绘）、扁平零圆角与 KPI 分色，KPI 2×4 与难度趋势系列开关 23 项冒烟全部通过；`git diff --check` 通过。
- 发布结果：`v1.3.0-rc.4` 为 annotated tag（tag 对象 `3d5ff817d21058ff9be31539f1cb90c3ef93964e`），指向提交 `392f26fd1d64a8caec07b3660660c7561ee61783`；Release run `50619049260` 成功（`build` 20s、`publish` 10s、`submit-amo` 与 AMO 隐私政策步骤 skipped，无商店上传），GitHub prerelease 于 2026-12-20 11:27:20 UTC 发布（<https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.0-rc.4>）；资产 `cf-analytics-next-1.3.0-rc.4.zip`（490,072 字节）、`cf-analytics-next-1.3.0-rc.4-source.zip`（1,022,686 字节）、`SHA256SUMS.txt`（205 字节）。

### 11.33 v1.3.0 稳定版发布（2026-12-20，跳过 AMO）

- 内容：稳定版 `v1.3.0` 沿用 `v1.3.0-rc.4` 的运行时代码（popup 精简/中文同步、页头设置、扁平零圆角 UI/KPI 分色、KPI 2×4 与难度趋势系列开关），manifest 保持 `1.3.0`；发布前将仓库变量 `SKIP_AMO_SUBMIT` 设为 `true`，Release workflow 的 `submit-amo` 与 AMO 隐私政策同步步骤跳过，仅创建正式 GitHub Release；AMO 仍保持 1.2.0（版本 6888169）待审核，1.3.0 待其通过后按 `docs/amo-release.md` 第 5 节手工补交。
- 校验：`node --test tests/*.test.mjs` 153/153；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；`git diff --check` 通过。
- 发布结果：`v1.3.0` 为 annotated tag（tag 对象 `eabccb409f1b90ec20b2374516699abadee6fe8f`），指向提交 `56c43c95d3e074099db69c69957d3fcb833c682c`；Release run `50627004464` 成功（`build` 22s、`publish` 7s、`submit-amo` skipped、AMO 隐私政策步骤 skipped，无商店上传），正式 GitHub Release 于 2026-12-20 12:47:05 UTC 发布（<https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.0>）；资产 `cf-analytics-next-1.3.0.zip`（490,072 字节）、`cf-analytics-next-1.3.0-source.zip`（1,024,657 字节）、`SHA256SUMS.txt`（195 字节）。

### 11.34 散点图横轴自适应单位（2026-12-21，main 未发布）

- 问题：`v1.3.0` 的运行时/内存散点图（`performanceChart`、`memoryChart`）横坐标直接使用毫秒与 KB 原值，刻度可达 `0 / 1000 / 2000 / …` 与 `0 / 100,000 / … / 600,000`，右端刻度与轴名被容器裁切。
- 实现：`src/format.js` 新增 `formatAxisMillis`（超过 10 秒改用整秒 `1000 s`，否则 `0 ms`）、`formatAxisBytes`（`B`/`KB`/`MiB`，一位小数）与 `formatConsumedMillis`（`<1s` 整数毫秒、`1–59.9s` 一位小数秒、更长 `m:ss`/`h:mm:ss`）；`content.js` 的 `drawScatterChart` 用 `formatX` 格式化刻度（加 `hideOverlap`）、`formatTip` 格式化 tooltip，并把横轴标题改为 `nameLocation: 'middle'`、`nameGap: 28` 居中放在轴下方，`grid` 底部内边距固定 28px 以保证轴名完整；`src/i18n.js` 轴名改为 `Solve Time`/`用时`、`Memory`/`内存`；`src/analytics.js` 的内存点改为保存原始字节，`src/widget-previews.js` 与 `dev/gallery-data.js` 同步改为字节/毫秒。
- 校验：`node --test tests/*.test.mjs` 155/155；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158 headless 离线 gallery 截图与 CDP 检查确认用时轴 `0 ms`/`1000 s`…`6000 s`、内存轴 `0 B`/`195.3 KB`/`390.6 KB`/`585.9 KB`/`781.3 KB`，`Solve Time` 与 `Memory` 轴名居中完整显示，tooltip 为 `Solve Time: 14:28`/`Memory: 592 KB`，切换中文后轴名变“用时”“内存”、tooltip 为“用时: 14:28 / 难度: 900”。
- 未做：真实扩展页面（Codeforces 个人页）与 Firefox/Edge 实机回归。
- 结果：该调整已纳入 2026-12-21 的稳定 `v1.3.1`（见 11.35）；随后的等距刻度与每刻度竖线见 11.36。

### 11.35 v1.3.1 稳定版发布（2026-12-21，继续跳过 AMO）

- 内容：manifest 由 `1.3.0` 升至 `1.3.1`，仅包含 11.34 的散点图修复（横轴自适应单位、轴标题居中、tooltip 同单位、内存点存原始字节），其余界面与行为沿用 `v1.3.0`；发布前仓库变量 `SKIP_AMO_SUBMIT` 仍为 `true`，`submit-amo` 与 AMO 隐私政策同步步骤跳过，只创建正式 GitHub Release；AMO listed 版本仍为待审核的 `v1.2.0`（版本 6888169）。
- 校验：`node --test tests/*.test.mjs` 155/155；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158 headless 离线 gallery 验证两张散点图刻度、轴名与中英文 tooltip。
- 未做：真实扩展页面与 Firefox/Edge 实机回归。
- 发布结果：2026-12-21T02:16:05Z 发布成功，run [50712990101](https://github.com/qingzhixing/cf-analytics-next/actions/runs/50712990101) 的 `build`/`publish` 均 success、`submit-amo` skipped，正式 GitHub Release <https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.1>；tag 对象 `28cde9f0` → `76f5ee0`；`cf-analytics-next-1.3.1.zip` 490,604 B（SHA-256 `543b4219…9abb520`）、source zip 1,032,137 B（`bd1b721e…454a50a`）；首次 tag 因 `manifest.json` 未入提交而失败（run `50712787243`），补交后重打 tag 成功。

### 11.36 散点图横轴等距刻度与每刻度竖线（2026-12-21，随 v1.3.2 发布）

- 问题：`v1.3.1` 的散点图横轴由 ECharts 自动等分，刻度无规律（`0 ms / 200 ms / 400 ms / 600 ms / 800 ms / 1200 ms`），标签拥挤重叠，且 `splitLine` 关闭、没有可参照的竖直网格线。
- 实现：`content.js` 新增 `buildScatterTicks(dataArr, unit, chartWidth)`（按 1/2/5 友好步长取等距刻度，字节轴按 1024 对齐，返回 `{ min, max, interval, unit, count, width }`）与 `xTicksAxisFormatter(unit)`；`drawScatterChart` 的 `xAxis` 固定 `min/max/interval`，`axisLabel` 设 `interval: 0`、`hideOverlap: false`、`width: xTicks.width`，`splitLine` 打开并使用 `tokens.split` 颜色的虚线；整条轴锁定单一单位。
- 窄卡片适配：刻度密度按卡片真实像素宽度计算（`getChartInnerWidth(width)` 先按面板宽度与控件宽度比例估算，容器创建后用 `chartDom.clientWidth` 精确取值），每格至少约 64px、最多 7 格，所以 1/3 宽卡片下会自动减少刻度（`0 s / 2000 s / 4000 s / 6000 s`），标签不再重叠也不再被 `hideOverlap` 丢弃。
- 格式化：`src/format.js` 新增 `formatAxisSeconds`、`formatAxisKibibytes`、`formatAxisMebibytes`，并把 `formatAxisBytes` 的 MiB 阈值降到 512 KiB；`content.js` 顶部补上三个 `textHelpers` 包装（缺包装会导致 `ReferenceError` 与“Failed to load Codeforces data”）。
- 校验：`node --test tests/*.test.mjs` 156/156；`node --check` 通过；Chrome 158 headless 离线 gallery 实测：1400px 视口（卡片 602px）用时轴 `0 s / 1000 s / … / 6000 s`、内存轴 `0 KB / 98 KB / … / 784 KB`；980px 视口用时轴 `0 s / 2000 s / 4000 s / 6000 s`；把两张卡片强制为 32% 宽度（242px）后用时轴 `0 s / 2000 s / 4000 s / 6000 s`、内存轴 `0 KB / 195 KB / 390 KB / 585 KB / 780 KB`，标签均不重叠。每个刻度一条虚线。
- 未做：真实扩展页面与 Firefox/Edge 实机回归。

### 11.37 v1.3.2 稳定版发布（2026-12-21，继续跳过 AMO）

- 内容：manifest 由 `1.3.1` 升至 `1.3.2`，包含 11.36 的散点图横轴等距刻度、每刻度虚线竖线、刻度密度按卡片真实宽度自适应与整轴单一单位；其余界面与行为沿用 `v1.3.1`/`v1.3.0`。发布前仓库变量 `SKIP_AMO_SUBMIT` 仍为 `true`，`submit-amo` 与 AMO 隐私政策同步步骤跳过，只创建正式 GitHub Release；AMO listed 版本仍为待审核的 `v1.2.0`（版本 6888169）。
- 校验：`node --test tests/*.test.mjs` 156/156；`node --check` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158 离线 gallery 三种卡片宽度（602/392/242px）刻度与标签验证见 11.36。
- 发布结果：2026-12-21T04:43:16Z 发布成功，run [50729946877](https://github.com/qingzhixing/cf-analytics-next/actions/runs/50729946877) 的 `build`/`publish` 均 success、`submit-amo` skipped，正式 GitHub Release <https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.2>；tag 对象 `68173f4e` → `4db3fa7`；`cf-analytics-next-1.3.2.zip` 491,905 B（SHA-256 `d1cbed69…baef915e`）、source zip 1,040,478 B（`46dadff2…9c6b45be7`），下载后 `sha256sum -c` 全部 OK。提交前用 `git hash-object` + `git update-index --cacheinfo` 强制刷新 `manifest.json` 索引，避免 11.35 的 stat 缓存问题，本次一次发布成功。

### 11.38 content.js 渐进拆分 Phase 1 后续：设置写入串行化（2026-12-21，main 未发布）

- 问题：`src/settings.js` 的 `update(patch)` 原先是无队列的 async 读-合并-写；扩展存储存在延迟时，极快速连续调用可能都读取同一旧值，后写入者覆盖先写入者的 patch。
- 实现：新增模块级 Promise 队列，`update()` 将 `applyUpdate(patch)` 排到队尾；用于续接队列的 Promise 吞掉上一棒 rejection，但每个调用方拿到的 Promise 仍保留自身成功/失败结果。legacy `localStorage` 分支、返回值、存储键 `cf_analytics_settings` 与数据 schema 均不变。
- 回归测试：`tests/settings.test.mjs` 新增 5ms 延迟存储，并发提交 `{a:1}`、`{b:2}`、`{c:3}`，断言最终保存与最后一次返回值都包含 `base/a/b/c`。独立对照脚本移除队列后复现最终仅剩 `{"base":1,"c":3}`，当前实现得到 `{"base":1,"a":1,"b":2,"c":3}`。
- 拆分契约：Phase 1 仅在 `docs/superpowers/specs/2026-12-21-content-refactor-contract.md` 约定状态由 `content.js` 单一持有、纯助手不接收 ctx、DOM 模块采用 `createX(ctx)`；本阶段没有移动 `content.js` 代码，没有改变 `CFWidgetGallery`、ECharts、离屏导出或布局行为。
- 校验：`node --test tests/*.test.mjs` 157/157；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；未跑真实扩展页面与 Firefox/Edge 实机回归。

### 11.39 content.js 渐进拆分 Phase 2：坐标轴助手试点（2026-12-21，main 未发布）

- 抽取：新建 `src/chart-axis.js`（UMD，`globalThis.CFChartAxis`），移入 `getTooltipStyle`、`getTitleStyle`、`categoryAxis`、`valueAxis`、`buildScatterTicks`、`xTicksAxisFormatter`；manifest.json 与 dev/widget-gallery.html 在 content.js 之前加载。
- content.js 保留同名薄包装委托 `chartAxis.*`；`xTicksAxisFormatter(unit, formatters)` 改为注入 seconds/mib/kib/bytes/millis 格式化器，不再闭包依赖 `formatAxis*` 包装。
- 测试：新增 `tests/chart-axis.test.mjs`（7 个行为断言测试）；`tests/theme.test.mjs` 散点断言改为委托与包装存在；manifest/gallery/release 文件清单同步。
- 验证：`node --test` 164/164；`node --check` 通过；Chrome 158 headless 离线 gallery 冒烟：33 控件渲染、performanceChart/memoryChart 刻度（`0 s…6000 s`、`0 KB…780 KB`）、虚线竖线、tooltip（`Solve Time: 14:28`、`Memory: 0.6 MiB`）与抽取前一致、无 console error。
- 未跑真实扩展页面与 Firefox/Edge 实机回归。

### 11.40 content.js 渐进拆分 Phase 3：设置与数据导出弹窗抽离（2026-12-21，main 未发布）

- 抽取：新建 `src/settings-modal.js`（UMD，`globalThis.CFSettingsModal`）与 `src/data-export-modal.js`（UMD，`globalThis.CFDataExportModal`），把页面内设置弹窗与学习数据导出弹窗的 DOM 构建整体移出 content.js（content.js 由 4506 行降到约 3883 行）；manifest.json 与 dev/widget-gallery.html 在 content.js 之前加载两个新模块。
- 契约：状态仍由 content.js 单一持有，模块通过 `createX(ctx)` 拿只读访问器与写入钩子（`setCurrentLang`、`saveUserSettings`、`applySettings`、`downloadBlob`、`dataExport.*`）；content.js 保留四个 `open`/`close` 薄委托。
- 抽取中发现并修掉的问题：模块内仍绑定 content.js 的 `closeSettingsModal`/`closeDataExportModal`（点击取消、保存后关闭按钮抛 ReferenceError）、订阅回调里的 `settingsModalCleanup` 判断，以及把 ctx 读取器当变量赋值导致的 `Assignment to constant variable`。
- 测试：新增 `tests/modals.test.mjs`；`tests/data-export.test.mjs`、`tests/theme.test.mjs`、`tests/gallery.test.mjs`、`tests/release.test.mjs` 的源码断言改读新模块；全量 169/169。
- 验证：`node --check` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158 headless 离线 gallery 冒烟 16/16（设置弹窗打开/保存/主题与语言写入本地存储/`widgetLayout` 保留、导出弹窗 role+aria、Escape 关闭、无 console error）。
- 未跑真实扩展页面与 Firefox/Edge 实机回归。

### 11.41 content.js 渐进拆分 Phase 4：难度趋势系列开关与控件库弹窗（2026-12-21，main 未发布）

- 抽取：新建 `src/growth-rating-series.js`（纯逻辑：图例与 chip 状态推导）与 `src/library-modal.js`（控件库弹窗与预览图），manifest.json 与 dev/widget-gallery.html 均在 content.js 之前加载；content.js 由约 3883 行降到约 3781 行。
- 契约：控件库模块持有自己的预览 ECharts 实例数组，`close()` 先 dispose 再移除遮罩；仪表盘布局状态仍只在 content.js，模块通过 `isOnDashboard`/`addWidget` 间接读写。
- 测试：新增 `tests/growth-rating-series.test.mjs` 与 `tests/modals.test.mjs` 三个控件库测试；`tests/theme.test.mjs`、`tests/data-export.test.mjs`、`tests/chart-catalog.test.mjs`、`tests/gallery.test.mjs`、`tests/release.test.mjs` 的脚本顺序与源码断言同步；全量 178/178。
- 验证：`node --check` 通过；`web-ext lint` 0 errors / 0 notices / 19 warnings；Chrome 158 headless 离线 gallery 控件库冒烟 14/14、系列开关冒烟 9/9。
- 未跑真实扩展页面与 Firefox/Edge 实机回归。

### 11.42 浏览器回归 e2e 与导出弹窗 i18n 修复（2026-12-21，main 未发布）

- 新增 `scripts/e2e-gallery.mjs`：零 npm 依赖，spawn headless Chrome/Edge 后用 CDP 打开离线 `dev/widget-gallery.html`，真实跑 9 项检查（33 控件与 canvas、设置弹窗外观与保存、控件库、系列 chips、导出预览与 Escape、真实 `.md` 下载、无 console/运行时错误）；`CHROME_PATH` 覆盖浏览器位置，`E2E_CHROME_ARGS` 传容器参数，无浏览器时退出码 2。
- e2e 抓到真实缺陷：`src/data-export-modal.js` 的 `reportTranslate` 引用未定义的 `i18n`（抽离漏接），导出预览恒显示“生成报告失败/Unable to generate the report.”且下载、复制按钮被禁用；改为从 `ctx.i18n` 取翻译，content.js 注入 `i18n: { translate: ... }`，并加 `tests/modals.test.mjs` 回归断言。
- 环境修正：主题只能比对面板 computed 背景色（`applyWrapperTheme` 不写 `data-*`）；下载事件必须用 `Browser.setDownloadBehavior` 并开 `eventsEnabled`（`Page.setDownloadBehavior` 在无头模式不派发事件）。
- CI：新增 `.github/workflows/tests.yml`（push main / PR：单元测试 + 语法检查 + 浏览器 e2e 两个 job），`release.yml` 的 build 在打包前也跑一遍 e2e。
- 验证：`node --test` 180/180；`node scripts/e2e-gallery.mjs` 9/9；`web-ext lint` 0 errors / 0 notices / 19 warnings。Firefox/Edge 实机仍未跑。

### 11.43 Codeforces API 限流退避与本地缓存 TTL（2026-12-21，main 未发布）

- 新增 `fetchApiJson(url, { onRetry, fetchImpl, sleep })`：HTTP 429/502/503/504、JSON `status: FAILED` 里的短窗口限流文案（`Call limit exceeded…Try again in N minutes`）以及网络层错误按 1.2s → 3s 退避重试两次；`per hour`/`per day` 的长窗口配额不重试，直接让上层用旧缓存并把失败抛出去。
- 四个调用点（`problemset.problems`、`contest.list?gym=false`、`user.status`（全量与分页）、`user.rating`）全部改走该助手，解析逻辑不变。
- 用户可见：退避时 `flashStatus` 显示具体原因（新增 `apiBusy`/`apiRateLimited` 中英文案），最终失败时错误卡片与 toast 带 HTTP 状态，403/429 单独提示限流。
- 本地档案新增 2 分钟 TTL（`PROFILE_TTL_MS`）：2 分钟内重复打开同一 handle 直接用缓存并显示“已是最新数据”，不再多打 `user.status` + `user.rating`；目录缓存仍是 7 天（`CATALOG_TTL_MS`）。
- 测试：新增 `tests/api-retry.test.mjs`（7 项），用 vm 载入全部依赖与 content.js，通过只读探针 `globalThis.__CF_INTERNALS__` 验证重试次数、放弃条件、TTL 与失败文案；全量 187/187，e2e 9/9。
- 未在真实 Codeforces 上触发过限流（需要人为超配额），只验证了本地的重试逻辑与 UI 文案。

### 11.44 控件库弹窗无障碍（2026-12-21，main 未发布）

- `src/library-modal.js`：弹窗容器 `role="dialog"` + `aria-modal="true"` + `aria-labelledby="cf-library-title"` + `tabindex="-1"`；控件网格 `role="list"`、每张卡 `role="listitem"`；关闭按钮带 `data-cf-library-close`。
- 键盘行为：打开时焦点落到第一个“添加”按钮（全部已在仪表盘时落到关闭按钮），Tab/Shift+Tab 在弹窗内循环，Escape 关闭，关闭后焦点还原到打开前的元素。
- 测试：`tests/library-modal-a11y.test.mjs`（4 项源码契约）与 e2e 的 dialog 语义、焦点准入、Tab 环绕、Escape 关闭、焦点还原断言；全量 191/191，e2e 9/9。
- 未做屏幕阅读器实机朗读验证。

### 11.45 Firefox / Edge 离线 gallery 回归与布局编辑 e2e（2026-12-23，main 未发布）

- `scripts/e2e-gallery.mjs` 增加第 10 项检查（layout editing reorders, resizes, hides, and resets widgets）：进入编辑、7 个按钮、首卡上移禁用/末卡下移禁用、下移交换并写入 `settings.widgetLayout`、宽度预设持久化、隐藏卡片、重置恢复 `defaultWidgetLayout`、退出后清除编辑条并恢复 33 张卡。Chrome headless 10/10，Edge（`CHROME_PATH` 指向 `msedge.exe`）10/10。
- 新增 `scripts/e2e-firefox.mjs`：零 npm 依赖，headless Firefox 162 通过 WebDriver BiDi 直连（`session.new`、`script.addPreloadScript` 收集页面错误、`browsingContext.navigate`），跑 8 项检查：33 控件与 canvas、设置弹窗保存、布局编辑、控件库焦点陷阱与 Escape、系列 chips、导出预览与 Escape、无 console/运行时错误。下载类检查不做（Firefox 不支持 `browsingContext.setDownloadBehavior`）。结果 8/8 PASS（约 11 秒），支持 `--json`、`FIREFOX_PATH`，未安装 Firefox 时退出码 2。
- 其余：Firefox 本次为 headless 离线 gallery，真实 `codeforces.com` profile 页面与 `about:addons` 权限面板仍待手工复核；Edge 离线 gallery 通过且 1.3.4 已上架，真实页面仍待人工回归。

### 11.46 统一为 Edge 品牌图标（2026-12-25，main 未发布）

- 问题：扩展运行时图标（`icons/`）从初始 fork 起一直是旧彩色柱状图；商店 listing 的蓝色 `CF Analytics Next` logo（`store/assets/logo-edge-300x300.png`）没有同步进扩展，Firefox/Edge 工具栏与 `about:addons` 仍显示旧图标。
- 统一为蓝色渐变品牌（与 Edge logo 同源）：`icons/icon_96.png`、`icons/icon.png`（128）用完整版式缩小（CF / Analytics Next / 四根白色柱）；`icons/icon_32.png`、`icons/icon_48.png` 简化为 `CF` + 四根白色柱；`icons/icon_16.png` 只保留四根白色柱。
- `manifest.json` 的 `icons` 与 `action.default_icon` 补 32/96 两档；README 与 EDGE-STORE 中失效的 `icons/icon128.png` 引用改为 `icons/icon.png`。
- 验证：`tests/release.test.mjs` 新增 manifest 图标检查（每个尺寸都有独立 PNG 且宽高匹配），全量 212/212；Chrome/Edge gallery 10/10、Firefox gallery 8/8；`web-ext lint` 0 errors / 0 notices / 19 warnings。
- 注意：已安装的 1.3.4 与商店现有 listing 需要随下一个版本重新打包提交后才会显示新图标。

### 11.47 任意边缘缩放、响应式标签、拖动尺寸吸附、加载/趋势与条形图滚动修复（2026-12-26，main 未发布）

- 编辑条移除宽度预设后，又把稍早加入的 320/480/640px 高度预设按钮也移除，编辑条只保留拖拽把手与隐藏。尺寸预设改为拖动时隐藏吸附：`WIDTH_PRESETS = [2, 3, 4, 6]`（1/3·1/2·2/3·整宽）与 `HEIGHT_PRESETS`（160–640px 每 40px 一档共 13 档，`rowsForHeight` 换算为 9/11/…/33 行），由 `snapWidthColumns()` / `snapHeightRows()` 取最近档、平局取较小且不低于 `minSizeFor(spec)`。GridStack 的 `resize` 事件里 `handleGridResize()` 实时 `grid.update()` 吸附，西/北侧用本次拖拽的 `_orig` 保持对侧边缘；`getLayoutSpecs()` 在读取保存的 `entry.h` 时先吸附到最近预设（标签/弱点 Show All 的临时展开高度除外），`getPlaceholderHeight()` 把 growth/contestTrajectory 调到 520px、cumulative 360px、contestAbility 560px，使初始高度与档位一致；`materialize()` 保留显式 `x/y/w/h` 不吸附。GridStack `resizable.handles` 改为 `all`，八个方向手柄可见；新增 `layoutGrid.minSizeFor(spec)` 为各控件提供最小宽高，拖拽/缩放后 `resizestop` 先持久化再延迟重绘该卡。
- 标签/弱点/分类图标签列宽改为按图表实测宽度收缩（`getLabelColumnWidth(kind, compact, chartWidth)`，`LABEL_COLUMN_RULES`：tagsBar 84–180/0.24、weakness 76–200/0.26、categorical 64–140/0.20）；窄卡（视口 <800px 或图表宽 <520px）减少可见条数、右侧留白并省略弱点已解题数，数值轴刻度 `hideOverlap`。
- 修复 `resizestop` 同步重绘删除节点导致的 GridStack `classList` 异常，以及从左侧缩放后 `compact()` 使持久化 `x` 滞后的问题：`handleGridResizeStop` 用 `setTimeout(0)` 延迟重绘，`redrawChartCard` 在 `compact()` 后调用 `persistLayoutFromGrid(grid)`。
- 按后续用户反馈：加载占位由旋转边框圆点改为 SVG 圆环（32px 轨道环 + 强调色弧段，保持零圆角、无渐变）；未解决题目删除 `queueWidgetHeight()` 自动撑高，标题下方改为 `flex: 1 1 0; min-height: 0; overflow-y: auto` 滚动容器，卡片显式高度不再被内容撑大；缩放中每次有效 `resize` 事件通过 rAF 调新增的 `chartRegistry.resizeScope(el)`，只重排当前卡片里的图表，`resizestop` 取消待执行帧后再按原流程延迟整卡重绘；难度趋势图的 `grid.right` 从 `hasAcRate ? 58 : 16` 改为 `hasAcRate ? 64 : 32`，为日期轴末标签预留半个标签宽度。
- 按后续用户反馈：标签/弱点横向条形图的 `dataZoom` 由百分比窗口改为闭区间整数 `startValue` / `endValue`（初始 `0..rowLimit - 1`、`zoomLock: false`），滚轮由新增的 `src/bar-zoom.js`（`bindBarZoomWheel()`，`WHEEL_STEP_PX = 120`）按整行步进并保持当前窗口跨度，修复滚轮平移时可见条数在 x 与 x+1 之间跳动；拖滑块手柄由 ECharts 原生缩放改变可见条数，inside 关闭滚轮平移、保留拖拽平移。编辑条去掉共用的外框，隐藏改为右上角 `×`（`.cf-card-hide-btn`，`widgetHide` 为 `title` / `aria-label`），拖拽把手独立保留在左上。
- 验证：单测 225/225（含拖动吸附最近预设、平局取小与最小尺寸下限、`bar-zoom` 的滚轮步进与整数窗口平移、`resizeScope` 作用域与异常隔离、加载环/未解决滚动/实时预览/趋势留白接线）；Chrome e2e 10/10、Firefox e2e 8/8（真实鼠标拖动 w/n/e/s 手柄依次吸附到 2/3/4/6 列与 17/25/33 行并校验节点与持久化一致、响应式标签列宽、八向手柄与退出隐藏，编辑条仅 `×` 与拖拽把手且无外框、无任何预设按钮）；`web-ext lint` 0 errors / 0 notices / 19 warnings。真实 Chrome 探针：store-demo 默认 9 卡高度 21/25/27/27/21/21/25/25/19 全在 13 档内且 entry 同步；弱点图拖 w 手柄时卡内图表宽 841→717（松手 620），拖 w/n/e/s 到达 3 列/17 行/4 列/33 行；未解决卡固定高度内滚动（h9 时 scrollHeight 100 > clientHeight 12）；growthRatingChart 注入 187 个月数据后，旧 `right: 16` 在 620px 宽有刻度右缘 623 被裁，新 `right: 32` 在 460/620/914px 宽全部未裁切。条形图探针（离线控件页注入 39 个标签）：tags 初始 11 条、上下滚轮各 14 步始终 11 条、拖底端手柄 11→18 后滚轮保持 18；weakness 初始 12 条、滚轮始终 12 条、拖手柄 12→19 后滚轮保持 19；编辑条只有 `×` 与拖拽把手，无运行时报错。

### 11.48 横向条形图固定卡片滚动与布局编辑事务化（2026-12-26，main 未发布）

- 按 rc.1 用户反馈：标签/弱点横向条形图删除“全部展开/收起”与自动撑高，分类横向条形图也不再按条目数设置高度；标签/弱点条形图固定 480px、分类横向条形图固定 400px，三者统一用 `buildBarRowDataZoom()` 生成纵向 slider + inside 整数窗口（`zoomLock: false`，拖手柄改变可见条数、滚轮保持窗口行数）；分类 hBar 右侧留白改为窄卡 44px / 宽卡 78px；tags/weakness 条形最小高度从 16 行降为 12 行。
- 布局编辑改为事务式：进入编辑保存 `widgetLayout` 快照；拖动/缩放/隐藏/重置/添加/移除只改内存布局，`persistWidgetLayout()` 在编辑态返回，`applySettings()` 不覆盖编辑中的布局；工具栏新增 `#cf-layout-cancel`（`layoutCancel`）恢复快照并重绘，点击 `完成编辑` 才 `persistWidgetLayout(true)` 落盘；未确认/取消前保持编辑态。
- 验证：单测 225/225；Chrome e2e 10/10、Firefox e2e 8/8（确认前 settings 不变、取消恢复基线、完成才持久化）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过；Chrome headless 打开 `dev/widget-gallery.html` 目视确认 tags/weakness 固定 480px（13 行）与 verdict hBar 固定 400px（10 行）均带右侧滑条，编辑态工具栏有 Cancel editing。

### 11.49 关闭自动补齐与共享分隔条联动缩放（2026-12-26，v1.4.0-rc.3）

- 按 rc.2 用户反馈：GridStack 选项由 `mode: 'top'` 改为 `mode: 'float'`（移除 `float: false`），并删除 `redrawChartCard()` 与 `renderDashboard()` 的 `grid.compact()`；缩小或移走控件后其他卡片保持原位，只有实际重叠时 GridStack 才推开重叠卡片。
- 编辑态为相邻卡片新增共享分隔条：`layoutSplitterPairs()` 收集左右共同边界（垂直像素重叠 ≥24px）或上下共同边界（水平像素重叠 ≥24px）且 `snapSplitWidth()` / `snapSplitHeight()` 有解的一对；`.cf-split-layer` 上的 `.cf-splitter-x` / `.cf-splitter-y` 约 10px、`--cf-accent` 线，仅编辑态显示（加载进度与导出隐藏）。拖动时按列宽/行高预设吸附，两侧总尺寸不变且各自不低于 `minSizeFor()`，先缩小后扩大避免中间碰撞；松手走事务式布局（确认前不落盘，取消恢复），并延迟重绘两侧卡片与重算分隔条。
- 验证：单测 227/227（新增 `snapSplitWidth` / `snapSplitHeight`、`mode: 'float'`、无 `compact()` 与分隔条断言）；Chrome e2e 11/11、Firefox e2e 9/9（新增缩小不自动补齐、横向/纵向共享分隔条两侧互补缩放与取消恢复）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。

### 11.51 共享边界分组联动缩放（2026-12-26，v1.4.0-rc.5）

- 按 rc.4 用户反馈：共享分隔条由逐对调整为同一共享边界成组调整。`layoutSplitterGroups()` 按轴向与边界坐标归集相邻边（左右/上下相邻且重叠 ≥24px），用邻接表求连通分量；同组左侧/上侧卡片与右侧/下侧卡片共享一条边界，分隔条 `data-cf-split-first` / `data-cf-split-second` 以空格分隔多个 id（单卡仍与旧值一致）。
- `src/layout-grid.js` 新增并导出 `snapSplitWidthOffset()` / `snapSplitHeightOffset()`：按组内所有卡片的最小尺寸计算允许偏移范围，在范围内吸附最近的宽度/高度预设（平局取较小档），无预设时钳制取整；`beginLayoutSplitterDrag()` 保存整组原始几何，`handleLayoutSplitterMove()` 同步更新组内所有卡片（先缩小再扩大），松手 `commitGridLayout(ids)` 固定整组后执行保序重力、延迟重绘组内卡片并重算分隔条。
- 验证：单测 232/232（新增组偏移吸附用例与分组接线断言）；Chrome e2e 13/13、Firefox e2e 11/11（新增上二下一布局拖动共享纵向边界，上方两张同步增高、下方整宽缩小、其他卡片不变、取消恢复、确认前不落盘）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过；Chrome headless 打开 `dev/widget-gallery.html` 目视确认分组纵向分隔条横跨上方两张卡片与下方整宽卡片之间。

### 11.52 拖动时保持布局紧凑（2026-12-26，v1.4.0-rc.6）

- 按 rc.5 用户反馈修复编辑布局中向下拖动卡片会在原位置留下并逐渐扩大的空白：GridStack 仍以 `mode: 'float'` 与 `settleOrderedNodes()` 保序重力为最终状态，但 `content.js` 新增 `setGridPackingMode()`，`dragstart` 临时把运行时切到 `mode: 'list'`（同步 `grid.engine._mode` 与 `grid.opts.mode`），由 GridStack 在拖动过程中重新打包其余卡片；`dragstop` 在 `handleGridCommit()` 开头切回 `float` 后固定被操作卡片并执行保序重力。不恢复 `mode: 'top'`，不调用 `grid.batchUpdate()` / `grid.compact()`。
- 验证：单测 232/232（`theme` 接线断言）；Chrome e2e 14/14、Firefox e2e 12/12（新增三张整宽卡片中慢速下拖 450px 后网格高度不增加、无节点重叠、编辑中设置不变、取消恢复）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。
- 说明：rc.7 随后把拖动期间改为保持 `float` 并暂停碰撞检测、在原位置显示占位快照，松手后一次性 list 打包；本节的列表模式拖动行为已被取代。

### 11.53 拖动时保持卡片静止并显示原位占位快照（2026-12-26，v1.4.0-rc.7）

- 按 rc.6 用户反馈修复编辑布局拖动时卡片重叠、占位块跳动与闪烁：GridStack 最终仍为 `mode: 'float'` 并由 `settleOrderedNodes()` 执行保序重力；`handleGridDragStart()` 在 `dragstart` 调用 `suspendGridCollisions(grid)` 临时覆盖 `engine.collideAll` 返回空数组，拖动期间只有被拖卡片移动、其余卡片保持静止，不再触发列表模式的实时全量重排。
- `createDragOriginGhost(grid, item)` 在拖动开始时克隆原槽位卡片为半透明 `.cf-drag-origin` 占位快照（复制 canvas 画布、移除 `id` / `data-cf-widget-id`、隐藏编辑条与缩放手柄），避免原位置留下与卡片等高的空白；`dragstop` 在 `handleGridCommit()` 中先 `clearDragOriginGhost()` 并 `restoreGridCollisions()`，再执行 `grid.mode('list'); grid.mode('float');` 一次性打包、切回 `float` 并固定被拖卡片执行保序重力。不恢复 `mode: 'top'`，不调用 `grid.batchUpdate()` 或 `grid.compact()`。
- 验证：单测 232/232（`theme` 新增碰撞暂停/恢复、占位快照与 CSS 接线断言）；Chrome e2e 14/14、Firefox e2e 12/12（拖动中其他卡片几何不变、`.cf-drag-origin` 存在且宽高>0/不接收指针事件/含 canvas，松手后清除；网格高度不增加、无重叠、编辑中设置不变、取消恢复）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。

### 11.50 保序重力（2026-12-26，main 未发布）

- 按 rc.3 用户反馈：保留缩小后的向上补齐，但禁止较小卡片越过原本位于上方的大卡片。`src/layout-grid.js` 导出 `settleOrderedNodes()`（按原 `y/x` 顺序；固定节点不移动；非固定节点只能上移到不超过所有“原本完全在它上方”的已放置节点的新底边）；`content.js` 在 `dragstop` / `resizestop` 固定被操作卡片、共享分隔条固定两侧后在提交时执行重力，`removeWidget()` 同步整理内存布局；不恢复 `mode: 'top'` 或 `grid.compact()`。
- 验证：单测 231/231（`layout-grid` 4 个重力场景、`theme` 接线断言）；Chrome e2e 12/12、Firefox e2e 10/10（新增缩小整宽 `speedChartHBar` 后下方卡片按原顺序上移、取消恢复与确认前不写设置）；`web-ext lint` 0 errors / 0 notices / 19 warnings；`node --check` 与 `git diff --check` 通过。

## 12. 后续手动验收步骤（建议）

1. Firefox 打开 `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → 选择仓库根目录 `manifest.json`。
2. 打开真实 Codeforces 个人主页（普通 handle 与 `tourist` 各一次），确认仪表盘出现、顶部 8 项 KPI（桌面 4 列 2 行；窗口窄于 800px 为 2 列 4 行）与默认 9 个控件（首项为难度条形，包含未解决题，顺序与宽度见 11.25）；从控件库添加难度趋势、AC 率趋势与参赛趋势并确认各自轴与系列正确；点击 `Edit layout` 验证拖动换位、拖动任意边缘或四角缩放（宽度吸附 1/3·1/2·2/3·整宽，高度吸附 160–640px（40px 一档），编辑条无预设按钮、只留左上拖拽把手与右上角 ×）、最小尺寸、隐藏/添加与重置，刷新后布局仍在；控件库为多列大窗口并给所有 33 个控件展示例图，已添加控件显示“已在仪表盘”；标签/弱点/分类横向条形图按整数行滚动（滚轮时可见条数稳定）、拖滑块手柄改变可见条数、无“全部展开”撑高按钮与横向 X 轴刻度正常；拖动任意卡片时其余卡片保持静止、原位置显示半透明卡片快照，松手后重新打包、不留下持续增大的空白；缩小控件按保序重力向上补齐且不越过原本在上的卡片，拖动共享边界分隔条可让同一侧所有接触的卡片成组联动缩放；布局编辑中确认前不写设置，取消编辑恢复原布局；可先直接打开仓库的 `dev/widget-gallery.html` 用离线合成数据验收全部 33 个控件与控件库，再在真实页复核；在测试页悬停 `Rating 与单场表现` 时间轴（含虚拟赛点）确认显示最近场次详情，并检查难度/判定饼图 Other 图例后缩进列出的合并项；在题目难度趋势中分别用 Series 按钮与图例关闭/恢复平均、最高难度，确认 tooltip 与图例同步并刷新后保持；DevTools Console 无错误。
3. 打开工具栏 popup 或点击页头 `Settings` 切换主题与中英文（独立于浏览器语言，默认英文），立即关闭弹窗后确认已打开页面即时更新并刷新保持；确认设置弹窗只有语言与主题两项；在页头 `Edit layout` 调整控件顺序/大小/隐藏/添加，点击完成编辑后确认已打开 profile 页即时更新，拖动任意卡片时其余卡片保持静止、原位置显示半透明卡片快照，松手后重新打包、不留下持续增大的空白，缩小控件按保序重力向上补齐且不越过上方卡片、共享边界分隔条让同一侧所有接触的卡片成组联动缩放，取消编辑恢复原布局；点击页头分享按钮导出，确认页面不闪动/不滚动，并用看图工具检查 2400px 宽 PNG 包含当前可见控件，结束后按钮与页面恢复正常。
4. 点击工具栏 popup，确认设置仅含语言（English/简体中文）与主题（自动/浅色/深色）控件、标题/简介与底部 `Go to Codeforces` / `前往 Codeforces` 链接中英文案正确，无控件布局面板；页头 `Settings` 弹窗同样只有语言与主题且保存后即时重绘；刷新 popup 与页面确认设置仍保留；从旧 `localStorage` 状态首次升级时确认设置迁移并删除旧键。
5. 在 `about:addons` 查看扩展权限条目（codeforces.com 与 `v1.3.0` 起的 storage）；如条件允许测试撤销 codeforces.com 主机权限后页面不再注入、重新授权后恢复。
6. 真实 `https://codeforces.com/profile/tourist` 上用 Chrome/Edge 再回归一次；Edge 离线 gallery 回归已通过（见 11.45），真实页仍待人工确认。
7. 当前 manifest 版本为 `1.4.0`，稳定版 `v1.4.0` 于 2026-12-27 发布并随 tag 自动提交 AMO listed（版本 `6930346`，待审核；AMO 公开页暂仍为 `1.3.4`（6906227），Edge 已于 2026-12-27 通过 `edge-upload` 提交 1.4.0 待认证、公开页暂仍为 `1.3.4`，见 11.45）；历史：`v1.3.4` 于 2026-12-22 发布（修复商店 `short_name` 长度），`v1.3.1` 于 2026-12-21 发布（散点图横轴自适应单位，见 11.34、11.35）；下列候选背景属 `1.3.0` 线）：`v1.3.0-rc.1` 是学习数据导出首个候选，`v1.3.0-rc.2` 增加 9 控件默认布局与默认英文，`v1.3.0-rc.3` 增加 popup 设置中心与离屏导出，`v1.3.0-rc.4` 将 popup 精简为仅语言/主题并修复中文同步（见 11.29），恢复页头设置、改为扁平零圆角与 KPI 分色（见 11.30），把 KPI 改为桌面 2×4 放大网格并新增题目难度趋势系列开关（见 11.31）；`v1.3.0` 之后 `main` 上把运行时/内存散点图横轴改为自适应单位并居中轴标题（见 11.34）；这些候选均只作为 GitHub prerelease，不提交任何商店（见 11.27–11.28、11.32）。`v1.3.0` 稳定版已于 2026-12-20 通过 `SKIP_AMO_SUBMIT=true` 发布为正式 GitHub Release，跳过 AMO 提交与隐私政策同步（见 11.33）；历史 AMO 稳定版为 `1.2.0`：`v1.2.0-rc.1` 是初始三 Tab 候选，`v1.2.0-rc.2`、`v1.2.0-rc.3` 与 `v1.2.0-rc.4` 是单页控件仪表盘候选（rc.3 为模块拆分与离线测试页状态修复，rc.4 为维护者 Firefox 8 控件默认布局），均仅作为 GitHub prerelease 发布，不提交任何商店；稳定 `v1.2.0` 已于 2026-12-19 发布并提交 AMO（版本 6888169，2026-12-22 审核通过，发布结果见 11.24）。历史 `v1.1.0-rc.1`、`v1.1.0-rc.2` 与稳定 `v1.1.0`（AMO 版本 `6877813`，详见 11.10）以及 `v1.0.0` tag 与 AMO 版本 6876686 均保持不变；`v1.2.0` tag 与 AMO 版本 6888169 已提交，同样不可覆盖。
