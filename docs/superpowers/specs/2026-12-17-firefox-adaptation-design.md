# Firefox 适配设计

> 历史文档注记（2026-12-17 改名后补充）：本文件保留 Firefox 适配阶段的设计与验证快照；其中旧扩展 ID `cf-analytics-pro-max@qingzhixing.dev`、旧导出文件名与 15/29 测试数量为历史内容。当前品牌为 Codeforces Analytics Next，AMO ID 为 `cf-analytics-next@qingzhixing.dev`，导出文件名为 `Codeforces_Analytics_Next_<handle>.png`，当前测试基线为 31 项；详见 README 与 `docs/releases/v1.0.0.md`。

- 日期：2026-12-17
- 状态：已实施并通过自动化与双浏览器 mock smoke 验证（2026-12-17）；范围包含 AMO 公开发布准备；发布操作见 `docs/amo-release.md`
- 知识库：`docs/firefox-adaptation.md`
- 实施计划：`docs/superpowers/plans/2026-12-17-firefox-adaptation.md`

## 背景

项目目前是 Chrome/Edge 上的 Manifest V3 扩展：在 Codeforces 个人主页注入图表，包含 16 个 ECharts 图表、设置面板、中英文切换和 html2canvas 长图导出。目标是在不重写、不破坏 Chrome 现有行为的前提下，让同一套代码在 Firefox 上可用，并为后续 AMO 发布储备条件。

## 目标

1. Firefox 能通过 `about:debugging` 临时加载并完整使用现有功能。
2. 同一份代码继续在 Chrome/Edge 上工作。
3. manifest 满足 Firefox MV3 签名/AMO 新提交的硬性要求。
4. 把适配知识、验证步骤和发布要求沉淀到项目文档。
5. 为 AMO 公开上架准备可提交的 manifest、发布清单和验证记录；实际账号提交/审核由用户完成。

## 非目标

- 不重写 ECharts / html2canvas / 仪表盘 UI。
- 不迁移到 background 脚本，不改数据请求模型。
- 不在本次引入扩展构建链（除非后续选择方案 B）；测试仅使用 Node 内置测试运行器。
- 不做 Firefox for Android 适配。
- 不代替用户执行 AMO 账号登录、签名密钥管理、提交审核和商店发布。
- 本次不交付 Tampermonkey 油猴脚本；可行性见知识库第 9 节，作为后续独立计划。

## 反目标

- 不引入远程代码、新权限或新的第三方依赖。
- 不破坏 Chrome 上现有的设置持久化、图表渲染和导出。
- 不为“看起来跨浏览器”而引入不必要的 polyfill/抽象层。

## 现状与影响面

| 位置 | 现状 | 计划 |
|---|---|---|
| `manifest.json:8-18` | 已增加 `browser_specific_settings.gecko`（id、strict_min_version 140.0、data_collection_permissions none） | 完成 |
| `manifest.json:33-48` | content_scripts 按序加载 lib/*、src/analytics.js、src/chart-catalog.js、src/download.js、content.js | 完成 |
| `popup.js:5-6` | 已改为 `globalThis.browser ?? globalThis.chrome` 的 i18n 访问 | 完成 |
| `content.js:265-357` | 导出改为 `canvas.toBlob` + `downloadBlob`（Blob URL，挂载 `<a>` 后点击，1000ms revoke）；导出流程与 finally 恢复保留 | 完成（实现位于 `src/download.js`） |
| `src/analytics.js` / `src/chart-catalog.js` / `src/download.js` | 零构建重构抽出的统计数据、图表目录与下载工具；通过 `globalThis.CFAnalytics/CFChartCatalog/CFDownload` 暴露，Node 测试可加载 | 已完成 |
| `content.js:927-961` | 同源 `fetch` `user.status`；`OK` 才渲染，`FAILED` 静默结束，异常 alert | 不改 |
| `content.js:191-262` | `localStorage` 设置（键 `cf_analytics_settings`） | 不改 |
| `lib/html2canvas.min.js` | 1.4.1；修补 `toIFrame()` 中 `o.open()` → `(o.wrappedJSObject||o).open()`，修复 Firefox content script `SecurityError` | 完成（见下节补丁说明） |
| `lib/echarts.min.js` | 5.4.2（官方 npm 包，内置 zrender 5.4.3）；含 `DANGEROUS_EVAL` lint 警告 | 实机渲染正常，保留并在 reviewer notes 说明 |
| `_locales/` | en + zh_CN | 不改 |
| `icons/` | 16/48/128 图标 | 不改（可选补 96） |

## 方案对比

### 方案 A：单一 manifest 共享（推荐）

在现有 `manifest.json` 中增加 `browser_specific_settings`，并修两处轻量兼容点；Chrome 和 Firefox 加载同一目录。

- 优点：零构建步骤，符合项目“纯 vanilla JS、无 Node 构建”的现状；改动面最小，单一事实来源。
- 缺点：Chrome 会对不认识的 `browser_specific_settings` 键给出警告（不影响加载）；无法为两个浏览器分别声明不同的权限/文件集合。
- 适合：当前没有 background、没有浏览器差异化逻辑的扩展。

### 方案 B：双 manifest + Node 构建脚本

保留 `manifest.base.json`，生成 `manifest.chrome.json` / `manifest.firefox.json`，输出 `dist/chrome` 与 `dist/firefox`；Firefox 侧用 `web-ext lint/build`。

- 优点：商店提交干净、无未知键警告；未来可分别裁剪资源/权限。
- 缺点：给零构建项目引入 Node 构建链、同步维护两份清单；当前收益较低。
- 适合：后续要做正式双商店发布、或出现更多浏览器差异时再切换。

### 方案 C：仅做 manifest 最小适配

只加 `browser_specific_settings`，不改 `popup.js` / `content.js`，先用 `about:debugging` 验证。

- 优点：最快验证是否能跑。
- 缺点：导出和 popup 的已知兼容风险被保留；不能作为最终形态。可作为方案 A 的第一步验证。
- 不推荐作为最终方案。

**决策：推荐方案 A**，因为本扩展没有后台脚本和 Chrome 专属 API，方案 B 的构建成本目前不划算；若用户明确要求 Chrome 包完全无未知键警告或需要分别上架，再升级为方案 B。

## 设计细节（方案 A）

### 1. manifest.json

追加：

```json
"browser_specific_settings": {
  "gecko": {
    "id": "cf-analytics-pro-max@qingzhixing.dev",
    "strict_min_version": "140.0",
    "data_collection_permissions": {
      "required": ["none"]
    }
  }
}
```

- `id` 需在签名前确定最终值；示例为占位，可换成 UUID 或作者自有域名邮箱格式。选定后不再更改。
- `strict_min_version` 设为 `140.0`：从 Firefox 140 起原生支持 `data_collection_permissions`，且规避 Firefox 109–126 的 MV3 主机权限行为；本机 Firefox 为 162.0.1。
- `data_collection_permissions.required` 为 `["none"]`：扩展不向开发者/分析服务收集或传输个人数据；符合 2025-11-03 起 AMO 对新扩展的要求。
- 不新增 `host_permissions`：`content_scripts.matches` 的 `codeforces.com/profile/*` 在 Firefox 127+ 安装时会提示并授予；同源 fetch 不需要额外主机权限。若实机发现权限不足，再最小化补充。
- 保留现有 `content_scripts`、`action`、`icons`、`_locales` 不变。

### 2. popup.js

将 `chrome.i18n.getMessage` 改为兼容访问：

```js
const ext = globalThis.browser ?? globalThis.chrome;
const message = ext.i18n.getMessage(messageName);
```

不引入 polyfill，不改文案和页面结构。

### 3. content.js 图片导出

导出在 `content.js:265-357`：完成标题追加 `@handle`、wrapper 临时 1200px、隐藏头部按钮、调整饼图图例、等待 800ms 后调用 `html2canvas(wrapper, { scale: 2, useCORS: true, backgroundColor: '#ffffff', width: 1200 })`。截图完成后把 PNG Blob 交给 `src/download.js` 的 `downloadBlob`：

```js
const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
if (!blob) throw new Error('Failed to generate PNG blob');
downloadBlob(blob, 'CF_Stats_' + handle + '.png');
```

`downloadBlob` 使用 `URL.createObjectURL`，创建隐藏 `<a>` 并挂到 `document.body` 后 `click()`，随后 remove，并在 1000ms 后 `revokeObjectURL`（URL/计时器可注入以便单测）。`src/download.js` 同时导出 `triggerDownload` 与 `downloadDataUrl`。这样避免超大 `data:` URL 在 Firefox 中的长度/内存限制，也避免 detached anchor 在部分浏览器中的下载问题。其余导出流程（宽度调整、图表恢复、按钮状态恢复）保持不变。

### 4. 不改动但需要验证的部分

- `content.js:1248` 同源 `fetch`。
- `localStorage` 设置读写。
- ECharts/html2canvas 在 Firefox content script 中执行，关注 CSP/eval 报错。
- 中英文 i18n 与 `_locales` 加载。
- Popup 的宽度、样式与链接。

### 5. html2canvas 兼容补丁（实施中发现）

Firefox 中首次导出失败，catch 捕获 `SecurityError: The operation is insecure.`，栈顶位于 `lib/html2canvas.min.js` 的 `toIFrame()`。原因与修复：

- `toIFrame()` 创建 about:blank iframe 后调用 `o.open(); o.write(...)`，在 Firefox content script 的 sandbox/Xray 环境下访问 iframe document 被视为跨源（Mozilla bug 1613779；html2canvas issue #1184）。
- 把唯一一处 `return o.open(),o.write(` 替换为 `return (o.wrappedJSObject||o).open(),o.write(`；Chrome 中 `wrappedJSObject` 为 `undefined`，回退原行为。文件 198,689 → 198,710 B。
- 测试：`tests/firefox-port.test.mjs` 断言新写法存在、旧写法不存在。
- reviewer notes 必须披露该本地修改，已写入 `amo/metadata.json` 的 `version.approval_notes`；可读补丁见 `docs/vendor/html2canvas-1.4.1-firefox.patch`，发布指南第 6 节有复现说明。

## 验证结果（2026-12-17）

1. `node --test tests/*.test.mjs`：初始 Firefox 适配阶段 15/15 通过（analytics 4、chart-catalog 4、download 3、firefox-port 4）；2026-12-17 发布准备基线为 29/29（明细见 `docs/firefox-adaptation.md` 11.1）。
2. `npx web-ext lint --source-dir .`：初始阶段 0 errors / 0 notices / 19 warnings；发布准备基线 0 errors / 0 notices / 17 warnings（明细见知识库 11.1）。
3. Firefox 162.0.1（headless Marionette，通过本地 mock profile 页面 + 真实 Codeforces API fixture）：临时加载成功；15 canvas / 17 节点；中英文切换、设置开关、大图导出（2400×9902，3,089,664 B）、未知 handle 静默处理、popup 本地化均通过。
4. Chrome 158.0.8127.108（headless + 本地 HTTPS mock + 真实 fixture，CDP `Extensions.loadUnpacked`）：渲染、中文、设置、导出（2400×9884，3,944,142 B）、popup、未知 handle 全部通过，`ERROR_EVENTS(0)`。
5. `html2canvas` 在 Firefox 中首次导出出现 `SecurityError`，按上节修补 `lib/html2canvas.min.js` 后回归通过。
6. 限制：真实 `codeforces.com/profile/*` 页面本机被 Cloudflare 拦截，未直接自动化验证；Edge 未实机；`about:addons` 权限面板/撤销与 AMO 提交由维护者手动完成。完整记录与手动验收步骤见知识库第 11、12 节。

## 发布路径（已确认：公开商店）

采用方案 A 并计划发布到公开商店（Firefox 侧为 AMO）。本计划负责把扩展准备到"可提交"状态：

- 设置稳定的 `gecko.id`（当前采用 `cf-analytics-pro-max@qingzhixing.dev`，首次提交前可改，发布后不可更换）。
- 配置 `data_collection_permissions.required: ["none"]` 并保持隐私政策一致。
- 运行 lint、Firefox 临时加载验证与 Chrome 回归。
- 已输出 AMO 发布指南、自动发布工作流、打包/校验脚本、AMO 元数据（含 reviewer notes 与压缩第三方库说明）和源码归档流程。

实际创建 AMO API 密钥、配置 GitHub Secrets、触发 `v1.0.0` tag 的发布工作流（含 `web-ext sign` 提交审核）和商店上架由维护者执行；不在自动化任务内。Chrome Web Store 已有版本继续维护，发布前同样需要递增 `version`。

## 风险与开放问题

- **ECharts 压缩包关键字（已实机确认）**：`lib/echarts.min.js`（5.4.2，官方 npm 包内置 zrender 5.4.3）含 1 处 `DANGEROUS_EVAL` lint 警告，但 Firefox 162.0.1 与 Chrome 158 中图表、设置、导出均正常运行，未出现 CSP/eval 报错；保留该 vendor 文件并在 AMO reviewer notes 说明。若未来升级触发 CSP，再评估替换或未压缩版本。
- **html2canvas Firefox 补丁**：`lib/html2canvas.min.js`（1.4.1）在 `toIFrame()` 中 `o.open()` 改为 `(o.wrappedJSObject||o).open()`，修复 Firefox content script 的 `SecurityError: The operation is insecure.`（Mozilla bug 1613779 / html2canvas #1184）；Chrome 回退原行为，测试 `tests/firefox-port.test.mjs` 保护该补丁。升级该库时需重新核对并保留/调整补丁，并同步 reviewer notes。
- **数据声明口径**：扩展不向开发者发送数据，但会请求 `codeforces.com` 同源 API；按 `none` 申报，若 AMO 审核有异议再调整。
- **Chrome 未知键警告**：方案 A 在 Chrome 158 已验证加载与功能正常；未单独确认 `chrome://extensions` 是否显示未知键提示，若要求零警告需切换方案 B。
- **ID（已决定）**：`gecko.id` 采用 `cf-analytics-pro-max@qingzhixing.dev`；首次 AMO 提交后不再更换，首次提交前如确需替换应先与维护者确认。
- **真实页面验证限制**：本机访问真实 `codeforces.com/profile/*` 被 Cloudflare 挑战拦截，自动化用本地 mock profile 页面 + 真实 API 数据验证；真实 CF 页面布局与 `#pageContent` 存在性、about:addons 权限面板与撤销行为、Edge 浏览器、AMO 提交需手动完成（知识库第 11、12 节）。
- **文档语言**：知识库与设计文档使用中文；README 保持英文并补充 Firefox 段落。
- **Tampermonkey**：列为范围外后续项；请见知识库第 9 节。
