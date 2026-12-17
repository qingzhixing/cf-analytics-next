# Firefox 适配 Implementation Plan

> 历史文档注记（2026-12-17 改名后补充）：本文件记录 Firefox 适配阶段的原始计划与决策，其中旧扩展 ID `cf-analytics-pro-max@qingzhixing.dev`、旧导出文件名 `CF_Stats_<handle>.png` 与当时的测试数量为历史内容。当前品牌、扩展 ID、导出文件名与发布基线见 README、`docs/releases/v1.0.0.md` 与 `docs/amo-release.md`。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 cf-analytics-next 在 Firefox 中可用并具备 AMO 公开上架条件，同时保持 Chrome/Edge 行为不变。

**Architecture:** 采用单一 MV3 manifest 共享：补充 Gecko 元数据，修正 popup 的 i18n 命名空间访问和 content script 的图片导出方式；不引入扩展构建链、后台脚本或新权限。

**Tech Stack:** Manifest V3 WebExtension、vanilla JavaScript、ECharts、html2canvas、Node 内置测试运行器、web-ext、Firefox 162.0.1。

**Spec:** `docs/superpowers/specs/2026-12-17-firefox-adaptation-design.md`

**Status:** 已实施并通过自动化与 Firefox/Chrome mock smoke 验证（2026-12-17）；真实 Codeforces 页面、about:addons 权限 UI、Edge 实机与 AMO 提交尚待维护者手动确认。计划步骤已执行，但未按任务分别提交（工作树改动待统一提交）；执行偏差见文末"执行记录与偏差"。

## Global Constraints

- 采用方案 A：Chrome 与 Firefox 加载同一个 `manifest.json` 和同一份前端代码。
- Firefox 最低版本固定为 `strict_min_version: "140.0"`。
- `browser_specific_settings.gecko.id` 使用 `cf-analytics-pro-max@qingzhixing.dev`；首次 AMO 提交前可改，发布后不再更换。
- `data_collection_permissions` 固定为 `{ "required": ["none"] }`。
- 不新增 `host_permissions`；不修改 `content_scripts.matches`、`_locales`、`icons`、`action`。
- 不引入扩展构建链、运行时依赖或远程代码；测试文件只使用 Node 内置模块，通过 `node --test` 运行。
- 测试环境：Node 25.8.2 / npm 11.21.0；Firefox 162.0.1，路径 `C:/Program Files/Mozilla Firefox/firefox.exe`。
- 文档使用中文；`README.md` 保持英文并补充 Firefox 段落。
- 实际 AMO 账号登录、API 密钥、签名与商店提交由用户执行；本计划只准备可提交产物与清单。
- 本计划不交付 Tampermonkey 油猴脚本；该事项见知识库第 9 节，后续独立规划。

## Review Focus

- Firefox popup 在 `browser` 存在和只有 `chrome` 两种环境下都必须显示本地化文案，不能空白或抛错（Task 2 单测 + Task 4 手动检查）。
- Firefox 导出大尺寸仪表盘 PNG 时必须真正完成 Blob 下载、文件可打开、按钮状态恢复；不能因 `data:` URL 过大失败（Task 4 手动检查）。
- Codeforces profile 无提交或 API 失败时保持现有提示/空状态，不能因导出改动引入未捕获异常（Task 4 手动检查）。
- Chrome 加载带有 `browser_specific_settings` 的共享 manifest 时仍能正常加载、渲染和导出（Task 4 回归）。
- Firefox 用户拒绝/撤销主机权限时 content script 不执行，文档需说明权限提示与恢复方式（Task 4 + Task 5）。

---

### Task 1: 为 manifest 增加 Firefox/AMO 元数据

**Files:**
- Create: `tests/firefox-port.test.mjs`
- Modify: `manifest.json`（在 `description` 后、`icons` 前插入）
- Test: `tests/firefox-port.test.mjs`、`npx --yes web-ext lint --source-dir .`

**Interfaces:**
- Consumes: 无
- Produces: `manifest.browser_specific_settings.gecko` 字段；后续任务使用 `node --test tests/firefox-port.test.mjs` 作为自动化回归命令

- [x] **Step 1: Write failing test**

创建 `tests/firefox-port.test.mjs`：

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('manifest has Firefox/AMO metadata', () => {
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  const gecko = manifest.browser_specific_settings?.gecko;
  assert.equal(gecko?.id, 'cf-analytics-pro-max@qingzhixing.dev');
  assert.equal(gecko?.strict_min_version, '140.0');
  assert.deepEqual(gecko?.data_collection_permissions, { required: ['none'] });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `node --test tests/firefox-port.test.mjs`
Expected: FAIL，断言 `gecko?.id` 实际为 `undefined`。

- [x] **Step 3: Add Firefox/AMO metadata to manifest**

在 `manifest.json` 的 `"description"` 行后加入：

```json
  "browser_specific_settings": {
    "gecko": {
      "id": "cf-analytics-pro-max@qingzhixing.dev",
      "strict_min_version": "140.0",
      "data_collection_permissions": {
        "required": [
          "none"
        ]
      }
    }
  },
```

- [x] **Step 4: Run test and lint**

Run: `node --test tests/firefox-port.test.mjs`
Expected: 1 个测试通过。

Run: `npx --yes web-ext lint --source-dir .`
Expected: 退出码 0，无 error；记录 warning 原文，后续在 Task 4/5 处理或说明。首次运行会下载 `web-ext`。

- [x] **Step 5: Commit**

Run: `git add manifest.json tests/firefox-port.test.mjs && git commit -m "feat: add Firefox manifest metadata"`

---

### Task 2: 让 popup i18n 兼容 Firefox

**Files:**
- Modify: `popup.js:5`
- Test: `tests/firefox-port.test.mjs`

**Interfaces:**
- Consumes: Task 1 的测试文件与 `node --test` 命令
- Produces: popup 使用 `globalThis.browser` 优先、缺失时回退 `globalThis.chrome` 的 `i18n` 访问

- [x] **Step 1: Add failing test**

在 `tests/firefox-port.test.mjs` 顶部增加：

```js
import vm from 'node:vm';
```

在文件末尾追加：

```js
test('popup uses browser namespace with chrome fallback', () => {
  const source = readFileSync(new URL('../popup.js', import.meta.url), 'utf8');
  const run = (globals) => {
    const elements = [{ getAttribute: () => 'popupTitle', textContent: '' }];
    let onReady;
    const document = {
      addEventListener: (event, handler) => {
        if (event === 'DOMContentLoaded') onReady = handler;
      },
      querySelectorAll: () => elements,
    };
    const context = vm.createContext({ document, ...globals });
    vm.runInContext(source, context);
    onReady();
    return elements[0].textContent;
  };
  assert.equal(
    run({
      browser: { i18n: { getMessage: (key) => 'browser:' + key } },
      chrome: { i18n: { getMessage: (key) => 'chrome:' + key } },
    }),
    'browser:popupTitle',
  );
  assert.equal(
    run({ chrome: { i18n: { getMessage: (key) => 'chrome:' + key } } }),
    'chrome:popupTitle',
  );
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `node --test tests/firefox-port.test.mjs`
Expected: popup 测试 FAIL，实际值为 `chrome:popupTitle`，期望 `browser:popupTitle`。

- [x] **Step 3: Update popup.js**

将 `popup.js:5` 的：

```js
    const message = chrome.i18n.getMessage(messageName);
```

替换为：

```js
    const ext = globalThis.browser ?? globalThis.chrome;
    const message = ext.i18n.getMessage(messageName);
```

- [x] **Step 4: Run test and syntax check**

Run: `node --test tests/firefox-port.test.mjs`
Expected: 2 个测试通过。

Run: `node --check popup.js`
Expected: 退出码 0。

- [x] **Step 5: Commit**

Run: `git add popup.js tests/firefox-port.test.mjs && git commit -m "fix: support browser i18n namespace in popup"`

---

### Task 3: 用 Blob URL 导出图片

**Files:**
- Modify: `content.js:357-362`
- Test: `tests/firefox-port.test.mjs`

**Interfaces:**
- Consumes: Task 1/2 的测试文件与 `node --test` 命令
- Produces: 导出流程使用 `canvas.toBlob` + `URL.createObjectURL` 下载 PNG，并最终 revoke URL

- [x] **Step 1: Add failing test**

在 `tests/firefox-port.test.mjs` 末尾追加：

```js
test('content image export uses Blob URL download', () => {
  const source = readFileSync(new URL('../content.js', import.meta.url), 'utf8');
  assert.match(source, /canvas\.toBlob\(/);
  assert.match(source, /URL\.createObjectURL\(/);
  assert.match(source, /URL\.revokeObjectURL\(/);
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `node --test tests/firefox-port.test.mjs`
Expected: 导出测试 FAIL，`content.js` 中找不到 `canvas.toBlob(`。

- [x] **Step 3: Replace export block**

将 `content.js:357-362` 的：

```js
                // 触发下载
                const imgData = canvas.toDataURL('image/png');
                const a = document.createElement('a');
                a.href = imgData;
                a.download = `CF_Stats_${handle}.png`;
                a.click();
```

替换为：

```js
                // 触发下载
                const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
                if (!blob) throw new Error('Failed to generate PNG blob');
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `CF_Stats_${handle}.png`;
                a.style.display = 'none';
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
```

保持原有 `try/catch/finally` 结构和按钮状态恢复逻辑不变。

- [x] **Step 4: Run test and syntax check**

Run: `node --test tests/firefox-port.test.mjs`
Expected: 3 个测试通过。

Run: `node --check content.js`
Expected: 退出码 0。

- [x] **Step 5: Commit**

Run: `git add content.js tests/firefox-port.test.mjs && git commit -m "fix: export analytics image via Blob URL"`

---

### Task 4: 静态检查与双浏览器验证

**Files:**
- No file changes（验证结果在 Task 5 记录）

**Interfaces:**
- Consumes: Tasks 1-3 的 manifest、popup、content 改动和 `tests/firefox-port.test.mjs`
- Produces: Firefox 162.0.1 与 Chrome 的验证结论；需要修复时回到对应任务修改并重跑测试

- [x] **Step 1: Run automated checks**

Run: `node --test tests/firefox-port.test.mjs`
Expected: 3 个测试通过。

Run: `npx --yes web-ext lint --source-dir .`
Expected: 退出码 0，无 error；记录所有 warning。

Run: `node --check content.js && node --check popup.js`
Expected: 退出码 0。

- [x] **Step 2: Load in Firefox (temporary)**

方式一：Firefox 打开 `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on…" → 选择 `manifest.json`。

方式二：`npx --yes web-ext run --source-dir . --firefox "/c/Program Files/Mozilla Firefox/firefox.exe"`。

Expected: 扩展加载成功，无 manifest 错误；安装/加载提示中显示 Codeforces 主机权限。

- [x] **Step 3: Firefox smoke checklist**

| 检查项 | 操作 | 期望 |
|---|---|---|
| 图表渲染 | 打开 `https://codeforces.com/profile/tourist` | 仪表盘 `#cf-analytics-wrapper` 出现，图表绘制完成，无 CSP/eval 报错 |
| 普通 profile | 打开一个有少量提交的 profile | 图表正常，无异常 |
| 空/错误数据 | 打开不存在的 handle 或断网状态下重试 | 保持原有 API 错误提示/空状态，无未捕获异常 |
| 设置持久化 | 打开设置，关闭一个图表，保存后刷新 | 关闭状态保留（localStorage） |
| 语言切换 | 点击中英文切换 | 界面文案切换正常 |
| 图片导出 | 点击分享/导出，等待生成 | 下载 `CF_Stats_<handle>.png`，文件可打开、内容完整；按钮恢复可用 |
| 大图导出 | 使用提交较多的 profile 导出 | 下载完成，无 data URL 相关失败 |
| Popup | 点击工具栏图标 | 显示本地化标题/描述/按钮文案，链接可点 |
| 主机权限 | 在 `about:addons` 查看权限（可选：撤销后重载页面） | 权限与 `codeforces.com/profile/*` 一致；撤销后不执行且文档有说明 |

- [x] **Step 4: Chrome regression**

在 `chrome://extensions` 开启开发者模式，加载解压的仓库根目录；检查：
- 扩展可加载（若出现 `browser_specific_settings` 未识别 warning，记录但确认不影响加载）。
- 打开 Codeforces profile 图表正常、导出 PNG 正常、popup 文案正常。

- [x] **Step 5: Record result**

把命令、环境（Firefox 162.0.1 / Chrome 版本）、结果和 warning 原文交给 Task 5 写入知识库；若任何 smoke check 失败，先修复并重跑 Task 1-4。

---

### Task 5: 更新 README、知识库与 AMO 发布清单

**Files:**
- Create: `docs/amo-release.md`
- Modify: `README.md`
- Modify: `docs/firefox-adaptation.md`

**Interfaces:**
- Consumes: Task 4 的验证结果；Task 1-3 最终代码
- Produces: Firefox 安装说明、验证记录、AMO 上架可执行清单

- [x] **Step 1: Add validation record to knowledge base**

在 `docs/firefox-adaptation.md` 增加 "验证记录" 小节，写入日期、Firefox/Chrome 版本、三条自动化命令结果、`web-ext lint` warning 原文和 smoke checklist 结果；同步更新顶部状态为"已实施并验证"。

- [x] **Step 2: Create AMO release checklist**

创建 `docs/amo-release.md`，内容必须包括：
- 前置条件：AMO 账号、`gecko.id` 已确认、`data_collection_permissions.required = ["none"]`、隐私政策一致。
- 版本号策略：每次提交递增 `manifest.json` 的 `version`；提交前运行 `node --test` 和 `web-ext lint`。
- 打包命令：使用 `npx web-ext build --source-dir . --artifacts-dir web-ext-artifacts --overwrite-dest --ignore-files "docs" "docs/**" "tests" "tests/**" "assets" "assets/**" "README.md" "LICENSE" "privacy-policy.md" ".git" ".git/**" "web-ext-artifacts" "web-ext-artifacts/**"`（如参数不生效，改为只复制扩展文件到临时 staging 目录后打包）。
- 签名/提交：AMO 网站 listed 提交流程，或 `web-ext sign --channel unlisted --api-key ${AMO_API_KEY} --api-secret ${AMO_API_SECRET}`（密钥由用户自行生成，不写入仓库）。
- Reviewer notes：ECharts 与 html2canvas 的版本、官方来源、许可证；压缩产物的源码获取方式；扩展无远程代码、无数据收集。
- 发布后检查：AMO 页面版本、权限列表、安装后临时/正式加载、Firefox profile 页面功能。
- Chrome Web Store 同步发布提醒。

- [x] **Step 3: Update README**

在 `README.md` 中：
- 更新 Platform 徽章/描述为 Chrome | Edge | Firefox（以实际验证结果为准）。
- 在 Installation 章节增加 Firefox 临时加载步骤（`about:debugging#/runtime/this-firefox` → Load Temporary Add-on → `manifest.json`），并链接 `docs/firefox-adaptation.md` 与 `docs/amo-release.md`。
- 在 Project Structure 增加 `docs/`、`tests/`。
- 不添加尚未上架的 AMO 商店链接。

- [x] **Step 4: Final checks**

Run: `node --test tests/firefox-port.test.mjs`
Expected: 3 个测试通过。

Run: `git diff --check`
Expected: 退出码 0。

- [x] **Step 5: Commit**

Run: `git add README.md docs/ tests/ && git commit -m "docs: document Firefox support and AMO release checklist"`

---

## 执行记录与偏差（2026-12-17）

实际实施与计划文本的差异（代码/文档均已落盘，尚未 git commit）：

- 在 Firefox 专项改动前先完成了零构建重构：`content.js` 拆出 `src/analytics.js`、`src/chart-catalog.js`、`src/download.js`；`manifest.json` 的 `content_scripts[0].js` 顺序为 `lib/echarts.min.js`、`lib/html2canvas.min.js`、`src/analytics.js`、`src/chart-catalog.js`、`src/download.js`、`content.js`。
- Task 3 的导出实现位于 `content.js:265-357`（`canvas.toBlob` + `downloadBlob`），`URL.createObjectURL`/`revokeObjectURL` 位于 `src/download.js` 的 `downloadBlob`；因此 `tests/firefox-port.test.mjs` 断言的是 content.js 使用 `canvas.toBlob` 和 `downloadBlob`、无 `downloadDataUrl`，以及 `src/download.js` 含 `createObjectURL`/`revokeObjectURL`。
- `tests/firefox-port.test.mjs` 最终有 4 个测试（计划中为 3 个）：manifest 元数据、popup 的 browser/chrome 回退、html2canvas Firefox 补丁断言、content.js 的导出断言。
- 新增 html2canvas Firefox 兼容补丁：`lib/html2canvas.min.js` 的 `toIFrame()` 中 `return o.open(),o.write(` 改为 `return (o.wrappedJSObject||o).open(),o.write(`，修复 Firefox content script 导出时的 `SecurityError: The operation is insecure.`（Mozilla bug 1613779 / html2canvas issue #1184）；Chrome 下回退 `o.open()`。已在 `docs/firefox-adaptation.md` 3.8 节、设计文档第 5 节与 `docs/amo-release.md` reviewer notes 中披露。
- 自动化命令实际结果：`node --test tests/*.test.mjs` 15/15 通过（analytics 4、chart-catalog 4、download 3、firefox-port 4）；`node --check content.js && node --check popup.js` 通过；`npx --yes web-ext lint --source-dir . --output json > <temp>/cf-lint.json` 0 errors / 0 notices / 19 warnings（JSON 输出重定向到临时目录；`web-ext lint` 10 不支持 `--output-dir`/`--output-file`，明细见知识库 11.1）。注意 `node --test tests` 目录形式会报 MODULE_NOT_FOUND，须使用 `tests/*.test.mjs` 通配。
- Task 4 浏览器验证环境与局限：Firefox 162.0.1 使用 headless Marionette + 本地 mock profile 页面（通过 HTTP 代理只 mocks `codeforces.com/profile/*`，API 走 `https://codeforces.com` 真实请求），Chrome 158.0.8127.108 使用 headless + 本地 HTTPS mock + CDP 加载扩展；真实 `https://codeforces.com/profile/*` 页面在本机被 Cloudflare 挑战拦截，未直接自动化验证；`about:debugging` 手动安装、`about:addons` 主机权限提示/撤销、Edge 实机由维护者按知识库第 6/12 节手动验收。
- Firefox smoke 结果摘要：15 canvas / 17 dashboard 节点、1440 视口下 49% 图表 568px / 100% 图表 1160px、统计摘要（Total Submissions 5529 / Solved 3068 / Max Streak 97 / Points 3438420 / AC Rate 61.3% / Highest Rating 3500）与未解决题 107、中文切换、设置开关（17 checkbox，关 tagsChart 后 14 canvas，恢复 15）、导出 `CF_Stats_tourist.png` 3,089,664 B 2400×9902、未知 handle 无 wrapper/mask、popup 中文标题“CF 分析助手 Pro Max”；Chrome 导出 3,944,142 B 2400×9884，`ERROR_EVENTS(0)`。细节与证据文件见知识库第 11 节。
- 文档交付：`docs/firefox-adaptation.md`（236 行）、`docs/amo-release.md`（76 行）、`README.md`（142 行）、设计文档已同步；Task 5 的自动检查命令以 `tests/*.test.mjs` 为准。
- 未执行步骤：各 Task Step 5 的 git commit（以及最终统一提交）；未实际执行 AMO 签名/提交（计划明确由用户执行，清单见 `docs/amo-release.md`）。
