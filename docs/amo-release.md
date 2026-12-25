# Firefox AMO 发布指南（v1.1.0 起）

> 状态：AMO 已上架 `1.3.4`（AMO 版本 `6906227`，2026-12-22 审核通过并公开，[商店页](https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/)）；`1.2.0`（版本 `6888169`）亦已公开；`v1.3.0`–`v1.3.4` 发布时启用 `SKIP_AMO_SUBMIT=true`，未随 tag 提交 AMO；`1.3.4` 已于 2026-12-22 通过 `.github/workflows/amo-submit.yml`（run `51073130194`）补交为 listed 版本 `6906227`，并于 2026-12-22T13:51:33Z 审核通过、公开上架（[商店页](https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/)）；仓库变量已于 2026-12-22 改回 `false`，后续稳定 tag 恢复自动 listed 提交。本项目是 **Codeforces Analytics Next**，是 Codeforces Analytics (Pro Max) 的独立 fork，由 qingzhixing 维护；AMO 扩展 ID 为 `cf-analytics-next@qingzhixing.dev`。当前 `manifest.json` 版本为 `1.3.4`。发布候选 tag `vX.Y.Z-rc.N`（`v1.2.0-rc.1` 为 v1.2.0 首个候选，`v1.2.0-rc.2` 为第二个候选，`v1.2.0-rc.3` 为第三个候选，`v1.2.0-rc.4` 为第四个候选，已于 2026-12-19 发布；`v1.3.0-rc.1` 为 v1.3.0 首个候选，2026-12-20 发布；`v1.3.0-rc.2` 为第二个候选，2026-12-20 发布）只构建资产并创建 GitHub prerelease，**不会**提交 AMO、同步 AMO 隐私政策或需要 AMO Secrets；稳定 tag `v1.2.0` 已于 2026-12-19 触发 `.github/workflows/release.yml` 并成功，向 AMO 提交 listed 版本 `6888169`（待审核）、同步隐私政策（HTTP 200）并创建正式 GitHub Release；`v1.3.0-rc.1`（学习数据导出）已于 2026-12-20 推送 tag，Release run `50580400792` 成功并创建 GitHub prerelease（未提交 AMO 或商店）；`v1.3.0-rc.2`（默认布局 9 控件与默认英文）已于 2026-12-20 推送 tag，Release run `50603485466` 成功并创建 GitHub prerelease（未提交 AMO 或商店）；`v1.3.0-rc.3`（toolbar popup 设置中心、extension `storage.local` 与旧 `localStorage` 迁移、离屏高清导出）已于 2026-12-20 推送 tag，Release run `50608066257` 成功并创建 GitHub prerelease（未提交 AMO 或商店）；`v1.3.0-rc.4`（工具栏 popup 精简为语言/主题并修复中文同步、页头设置弹窗、扁平零圆角 UI 与 KPI 分色、KPI 2×4 放大网格、题目难度趋势系列开关）已于 2026-12-20 推送 tag，Release run `50619049260` 成功并创建 GitHub prerelease（未提交 AMO 或商店），之后准备 `v1.3.0` 稳定版；`main` 的 Release workflow 新增 `SKIP_AMO_SUBMIT` 仓库变量开关，可在 AMO 仍有待审核版本时先只创建正式 GitHub Release、跳过 AMO 提交与隐私政策同步。`v1.3.0` 稳定版于 2026-12-20 通过 `SKIP_AMO_SUBMIT=true` 发布为正式 GitHub Release：annotated tag `eabccb409f1b90ec20b2374516699abadee6fe8f` 指向提交 `56c43c95d3e074099db69c69957d3fcb833c682c`；Release run `50627004464` 成功（`build` 22s、`publish` 7s，`submit-amo` 与 AMO 隐私政策同步步骤 skipped，未上架 AMO），发布地址 <https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.0>；截至 2026-12-22，AMO 上的 1.2.0（版本 `6888169`）与 1.3.4（版本 `6906227`）均已审核通过并公开上架；1.3.x 的补交已完成（不要重新打 tag）。`v1.3.1` 与 `v1.3.2` 稳定版分别于 2026-12-21 发布为正式 GitHub Release（同样启用 `SKIP_AMO_SUBMIT=true`，未提交 AMO；`v1.3.2` 包含散点图横轴等距刻度、每刻度竖线与按卡片宽度自适应的刻度密度，发布记录见下方）。`1.2.0` 于 2026-12-22 审核通过并公开上架；`v1.3.3` 与 `v1.3.4` 随后发布为 GitHub Release（同样跳过 AMO），`1.3.4` 已按第 5 节补交并审核通过。历史记录：`v1.1.0` 已提交 AMO 版本 6877813（待审核），此前 `v1.0.0` 已提交（AMO 版本 6876686，审核状态以 AMO Developer Hub 为准），已提交的版本/已发布 tag 不可覆盖或移动。Chrome Web Store 与 Microsoft Edge Add-ons 的首次上架步骤见 [Chrome/Edge 发布指南](chrome-edge-release.md)。
> 相关文件：`manifest.json`、`privacy-policy.md`、`amo/metadata.json`、`.github/workflows/release.yml`、`scripts/amo-sync-policy.mjs`、`scripts/verify-html2canvas-patch.mjs`、`docs/vendor/html2canvas-1.4.1-firefox.patch`、`docs/releases/v1.2.0.md`、`docs/releases/v1.2.0-rc.1.md`、`docs/releases/v1.2.0-rc.2.md`、`docs/releases/v1.2.0-rc.3.md`、`docs/releases/v1.2.0-rc.4.md`、`docs/releases/v1.3.0.md`、`docs/releases/v1.3.0-rc.1.md`、`docs/releases/v1.3.0-rc.2.md`、`docs/releases/v1.3.0-rc.3.md`、`docs/releases/v1.3.0-rc.4.md`、`docs/releases/v1.1.0.md`、`docs/releases/v1.1.0-rc.2.md`、`docs/releases/v1.1.0-rc.1.md`、`docs/releases/v1.0.0.md`、`docs/firefox-adaptation.md`、`docs/chrome-edge-release.md`、`LICENSE`、`README.md`

## 1. 版本管理

- 唯一版本源是 `manifest.json` 的 `version`（SemVer：MAJOR.MINOR.PATCH）；扩展代码和文档里不再维护第二份版本号。当前版本是 `1.3.4`。
- 稳定 tag 为 `vX.Y.Z`，必须与 `manifest.json` 完全一致（如 `v1.2.0`）；发布候选 tag 为 `vX.Y.Z-rc.N`（N 为正整数，如 `v1.3.0-rc.4`），基准版本必须与 `manifest.json` 一致（`v1.3.0-rc.N` 时期 manifest 为 `1.3.0`，当前为 `1.3.4`），manifest 本身不写 `-rc` 后缀。资产文件名使用去掉前缀 v 的 tag 版本，例如 `cf-analytics-next-1.3.0-rc.4.zip`；稳定版则为 `cf-analytics-next-1.3.0.zip`。
- 发布说明放在 `docs/releases/<tag>.md`（稳定版 `vX.Y.Z.md`，RC `vX.Y.Z-rc.N.md`）；工作流在文件存在时用它作为 GitHub Release 正文，否则使用 GitHub 自动生成说明。RC 建议写预发布说明，稳定版必须提供 `docs/releases/vX.Y.Z.md`（测试会检查）。
- **RC 不触发任何商店上传**：`vX.Y.Z-rc.N` tag 只运行测试、语法检查、`web-ext lint`、构建 zip 并创建 GitHub prerelease；`submit-amo` job 与 AMO 隐私政策同步均被条件跳过，也不需要 AMO Secrets。Chrome/Edge 本就不在当前工作流中，RC 资产不得上传到商店。
- 已发布到 GitHub 且被工作流使用过的 RC 或稳定 tag 都不要移动/复用（稳定版一旦提交到 AMO 更不可覆盖）；RC 验证发现问题时优先递增候选号（如 `v1.3.0-rc.4`），需要修代码时提交新提交后打新 RC；正式提交 AMO 后需要修改则递增版本号（如 `1.3.1` / `1.4.0`）。
- 工作流文件必须已在远端 `main` 上才能由 tag 触发：先推送代码提交，再推送 tag。
- 本 fork 使用独立发布线，从 `1.0.0` 开始。当前稳定版为 `1.3.4`：Microsoft Edge Add-ons 已上架 `1.3.4`（2026-12-22 审核通过），Chrome Web Store 尚未提交；AMO 已上架 `1.3.4`（2026-12-22 审核通过）。RC tag（`vX.Y.Z-rc.N`）只创建 GitHub prerelease，不可用于上架。上游原作者的 Chrome Web Store listing（曾为 `2.4.1`）不属于本 fork，不要更新它；本 fork 的 Chrome Web Store 与 Microsoft Edge Add-ons 首次上架需新建自己的 listing（步骤见 [Chrome/Edge 发布指南](chrome-edge-release.md)）。AMO 稳定 tag 发布线与商店上架版本保持同一个稳定 `manifest.json` 版本，不要为了旧上游 listing 改低版本号，也不要让稳定 tag 与 manifest 不一致。

## 2. 一次性准备

1. 登录 [AMO Developer Hub](https://addons.mozilla.org/developers/) 并确认可以创建 API 密钥；在 [API keys](https://addons.mozilla.org/developers/addon/api/key/) 生成 API key（JWT issuer）与 API secret。密钥只放入 GitHub Secrets，不写入仓库、脚本或日志；泄露后立即撤销并重新生成。
2. 在 GitHub 仓库 `Settings → Secrets and variables → Actions` 新建两个 Repository secrets：`AMO_API_KEY` 和 `AMO_API_SECRET`。也可以使用已登录的 `gh`（命令会提示输入值）：

   ```bash
   gh secret set AMO_API_KEY
   gh secret set AMO_API_SECRET
   ```

3. 核对 `amo/metadata.json`：
   - `name`、`summary`、`description` 是商店展示内容（`en-US` 与 `zh-CN`）；
   - `categories` 为 `{ "firefox": ["other"] }`；
   - `version.license` 为 `MIT`；`default_locale` 为 `en-US`；
   - `support_email` 当前为 `qzsqqmail@qq.com`（变更时同步 `privacy-policy.md` 第 5 节）；
   - `version.release_notes` 与 `version.approval_notes` 随版本维护；reviewer notes 放在 `version.approval_notes`，不是单独的 `reviewer_notes` 字段；
   - 当前 listing 名称为 `Codeforces Analytics Next`（English 与中文均用该名称）；首次提交后 AMO 会创建 add-on listing，后续版本复用固定 GUID `cf-analytics-next@qingzhixing.dev`。该 add-on 的公开页 slug 是 `codeforces-analytics-next`（https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/ ），与 GUID 前缀不同；API 路径用 GUID（如 `/api/v5/addons/addon/cf-analytics-next@qingzhixing.dev/eula_policy/`）或该 slug，用 `cf-analytics-next` 会返回 404。`description` 与 `version.approval_notes` 已包含独立 fork 来源、原作者、上游仓库与维护者声明。
4. 核对 `privacy-policy.md`。该文件是 AMO 隐私政策文本的唯一来源；工作流提交版本后运行 `scripts/amo-sync-policy.mjs`，通过 `PATCH /api/v5/addons/addon/cf-analytics-next@qingzhixing.dev/eula_policy/` 写入 `privacy_policy` 的 `en-US` 文本。AMO 提交表单中的隐私政策是文本而不是公开 URL，因此不需要单独部署页面。
5. 准备人工验收：真实 `https://codeforces.com/profile/<handle>`（自动化受 Cloudflare 拦截，只能用 mock 页面 + 真实 API 数据）、`about:addons` 权限面板、AMO 审核通知、正式签名安装后的弹窗与下载。
6. 如计划同时上架 Chrome Web Store / Microsoft Edge Add-ons：两者首次 listing 必须在各自后台手动创建（API 不能创建 listing），注册开发者账号、商店素材与文案见 [Chrome/Edge 发布指南](chrome-edge-release.md)；当前 Actions 只对未启用 `SKIP_AMO_SUBMIT=true` 的稳定 tag 提交 AMO；RC tag 与启用跳过开关的稳定 tag 不提交任何商店。

## 3. 发布前本地检查

```bash
node --test tests/*.test.mjs
for file in content.js popup.js src/*.js scripts/*.mjs dev/*.js; do node --check "$file"; done
npx --yes web-ext@10.10.0 lint --source-dir .
node scripts/amo-sync-policy.mjs --dry-run
git diff --check
```

另可在临时目录复核 html2canvas 补丁（不会修改仓库）：

```bash
tmp=$(mktemp -d)
(cd "$tmp" && npm pack html2canvas@1.4.1 --silent >/dev/null && tar -xzf html2canvas-1.4.1.tgz)
node scripts/verify-html2canvas-patch.mjs --upstream "$tmp/package/dist/html2canvas.min.js"
rm -rf "$tmp"
```

核对 ECharts 校验和（期望 `3d16c3a22fffe270406aaeec21fc72453dda9f0eed56e6b35080321e49356393`）：

```bash
node -e "const fs=require('fs'),c=require('crypto');console.log(c.createHash('sha256').update(fs.readFileSync('lib/echarts.min.js')).digest('hex'))"
```

2026-12-17 基线（1.1.0）：

- `node --test tests/*.test.mjs`：43/43 通过（analytics 6、cache 7、chart-catalog 5、download 3、firefox-port 4、release 10、theme 8）；
- `node --check`：全部通过；
- `web-ext lint`：0 errors / 0 notices / 17 warnings（1 条 Firefox for Android 最低版本提示、15 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`；明细见 `docs/firefox-adaptation.md` 11.1）；
- `node scripts/amo-sync-policy.mjs --dry-run`：打印 PATCH 目标与字符数，不发送请求。

2026-12-18（1.2.0-rc.1 基线，基于 v1.1.0 之后的升级）：

- `node --test tests/*.test.mjs`：65/65 通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（1 条 Firefox for Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`）；
- 说明：manifest 已提升为 1.2.0，并作为 `v1.2.0-rc.1` 预发布（只创建 GitHub prerelease，不提交商店）；稳定 `v1.2.0` 与 AMO 提交待候选验证后进行。

2026-12-19（`v1.2.0-rc.2`，单页控件仪表盘）：

- `node --test tests/*.test.mjs`：84/84 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：全部通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（1 条 Firefox for Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`）；
- 说明：`v1.2.0-rc.1` 是初始三 Tab 候选；当前代码整合为单页控件仪表盘（33 个控件、默认 7 个），加入控件库实时例图、布局编辑、同行等高、成长/尝试次数/参赛类型拆分、离线测试页、饼图 Other 尾部合并与图例明细、Rating 与表现时间轴悬浮。`v1.2.0-rc.2` 已于 2026-12-19 作为 GitHub prerelease 发布（run `50348964386`，无商店上传；结果见第 7 节）；稳定 `v1.2.0` 与 AMO 提交待候选验证后进行。

2026-12-19（`v1.2.0-rc.3`，模块拆分与控件测试页修复）：

- `node --test tests/*.test.mjs`：114/114 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（1 条 Firefox for Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`）；
- 说明：`v1.2.0-rc.3` 基于 `v1.2.0-rc.2`，将 `content.js` 拆分为 `src/i18n.js`、`src/format.js`、`src/chart-entries.js`、`src/widget-previews.js` 四个 UMD 模块，并修复离线控件测试页恢复默认布局后的状态文案；功能、样式、文案与存储键不变。测试数由 84 增至 114（新增 4 个模块测试文件）。`v1.2.0-rc.3` 已于 2026-12-19 作为 GitHub prerelease 发布（run `50475719304`，无商店上传；结果见第 7 节）；当时稳定 `v1.2.0` 与 AMO 提交待后续候选验证，后续结果见第 7 节。

2026-12-19（`v1.2.0-rc.4`，默认布局更新）：

- `node --test tests/*.test.mjs`：114/114 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（1 条 Firefox for Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`）；
- 说明：`v1.2.0-rc.4` 基于 `v1.2.0-rc.3`，将默认布局更新为维护者 Firefox 个人配置的 8 个控件（`ratingChartBar`、`tagsChartBar`、`growthVolumeChart`、`cumulativeChart` 为 full，`performanceChart`、`memoryChart` 为 half，`timeOfDayChart`、`unsolvedChart` 为 full）；已有保存布局不受影响，功能、样式、文案与存储键不变；Firefox 单页界面回归仍待补。`v1.2.0-rc.4` tag 指向提交 `a79a7249db686f8b81311af2d35499e6e077588a`；稳定 `v1.2.0` 随后仅调整发布说明措辞，tag 指向提交 `630280398413fd585efe42d76ac297c9ebb66e1e`；RC 只创建 GitHub prerelease。

2026-12-20（`v1.3.0-rc.1`，学习数据导出）：

- `node --test tests/*.test.mjs`：148/148 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（1 条 Firefox for Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`）；
- 说明：`v1.3.0-rc.1` 基于稳定 `v1.2.0`，新增学习数据导出（Markdown 数据报告、时期/粒度/CSV、报告语言选择，报告不含 AI 提示词与源代码），manifest 提升为 `1.3.0`；RC 只创建 GitHub prerelease，不提交 AMO 或商店。
- 结果：tag 对象 `902d9469fecbe61067dc63b9d331666e584668c9` 指向提交 `9b1ed0809d228b9258b627f756b77a24d3011dcf`；Release run `50580400792` 成功（`build` 与 `publish` 通过，`submit-amo` 跳过）；GitHub prerelease 资产为 `cf-analytics-next-1.3.0-rc.1.zip`（484,215 字节）、`cf-analytics-next-1.3.0-rc.1-source.zip`（992,271 字节）、`SHA256SUMS.txt`（205 字节）。

2026-12-20（`v1.3.0-rc.2`，默认布局 9 控件与默认英文）：

- `node --test tests/*.test.mjs`：148/148 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（1 条 Firefox for Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`）；
- 说明：`v1.3.0-rc.2` 基于 `v1.3.0-rc.1`，将默认布局更新为维护者 Firefox 当前配置的 9 个控件（`ratingChartBar` full、`tagsChartBar` full、`growthVolumeChart` half、`growthRatingChart` half、`performanceChart` half、`memoryChart` half、`weaknessChartBar` twoThirds、`unsolvedChart` third、`cumulativeChart` full），默认界面语言保持英文；已有保存布局与语言设置不受影响；manifest 保持 `1.3.0`；RC 只创建 GitHub prerelease，不提交 AMO 或商店。
- 结果：tag 对象 `4046a0d0533414f8a190222034e210f41b94a132` 指向提交 `18c3f232cb9fbe2e97e91f85fdedf1c6366f07a4`；Release run `50603485466` 成功（`build` 与 `publish` 通过，`submit-amo` 跳过）；GitHub prerelease 资产为 `cf-analytics-next-1.3.0-rc.2.zip`（484,227 字节，SHA-256 `19af0cb24b8db1aa4b43538469383d8b80b4290e1d4bc6306ccfea1cefda34a9`）、`cf-analytics-next-1.3.0-rc.2-source.zip`（996,087 字节，SHA-256 `9af186c09773d96e838053ba3ba5933219dd901ee809bf7559c230928f1a8cc4`）、`SHA256SUMS.txt`（205 字节，SHA-256 `8746a809aa8e0f83714e1cb97070d6f7c32aaa000b197ec6baa317eaa8358b68`）。

2026-12-20（`v1.3.0-rc.3`，popup 设置中心与离屏导出）：

- `node --test tests/*.test.mjs`：152/152 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（1 条 Firefox for Android 最低版本提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`）；
- 说明：`v1.3.0-rc.3` 基于 `v1.3.0-rc.2`，将工具栏 popup 改为设置中心（语言、主题、控件布局），使用 `storage` 权限与扩展 `storage.local`，不使用 `storage.sync`，首次迁移旧页面 `localStorage` 并删除旧键；页头移除齿轮与语言按钮，仅保留编辑布局、分享 PNG 与导出数据；高清 PNG 导出改为离屏 1200px 舞台渲染并等待 ECharts 动画完成；manifest 保持 `1.3.0`；RC 只创建 GitHub prerelease，不提交 AMO 或商店。
- 结果：tag 对象 `04dc3d22725dfd17f80ff7e03d890eb7b149b23d` 指向提交 `f6899d4099f98c1bea3936b2062f10de0a715dae`；Release run `50608066257` 成功（`build` 与 `publish` 通过，`submit-amo` 跳过）；GitHub prerelease 资产为 `cf-analytics-next-1.3.0-rc.3.zip`（490,060 字节，SHA-256 `bb9d648e69c71197832eb8a89b4be2e695f6d0fe4b20163de2aa127c5317ccda`）、`cf-analytics-next-1.3.0-rc.3-source.zip`（1,011,513 字节，SHA-256 `a417652bf70a8f2783b8cf504dcd119143a46c8b90e7de625d0b68621878b932`）、`SHA256SUMS.txt`（205 字节，SHA-256 `86f58a3d193b92c711946a75dbda7013285b4c7b1b7c385673988e709d12da14`）。

2026-12-20（`v1.3.0-rc.4`，页面内设置、扁平化 UI、KPI 2×4 与难度趋势系列开关）：

- `node --test tests/*.test.mjs`：153/153 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（与 rc.3 相同）；
- 说明：`v1.3.0-rc.4` 基于 `v1.3.0-rc.3`，纳入 rc.3 之后 `main` 上的未发布变更：工具栏 popup 收敛为仅语言/主题（控件布局仍在页头编辑布局），popup 保存改为单次完整写入 `storage.local` 并保留既有 `widgetLayout`，补齐 `popupTitle`/`btnGoToCF` 中英文案并修复切换中文后页面栏目未同步；页头恢复“设置”弹窗（仅语言/主题，与 popup 共用 `cf_analytics_settings`）；界面改为零圆角、无模糊阴影的扁平风格，8 项 KPI 逐项分色，并在桌面放大为 2×4 网格（窄于 800px 为 2 列 4 行）；题目难度趋势新增 `Series`/`系列` chips 与可点击图例，可独立隐藏/恢复平均与最高难度，状态存于 `growthRatingSeries`，隐藏系列从 tooltip 移除；保留 rc.3 的扩展 `storage.local` 迁移与离线 1200px PNG 导出；Chrome 158 headless strict smoke 33/33（popup 精简、单次保存、中文同步、旧 8 控件布局保留）与离线 gallery 23/23（KPI 2×4、难度趋势系列开关、tooltip 与持久化）通过，并以离线 gallery 验证页面设置（深色+中文即时重绘）、扁平零圆角与 KPI 分色；manifest 保持 `1.3.0`；RC 只创建 GitHub prerelease，不提交 AMO 或商店。
- 结果：tag 对象 `3d5ff817d21058ff9be31539f1cb90c3ef93964e` 指向提交 `392f26fd1d64a8caec07b3660660c7561ee61783`；Release run `50619049260` 成功（`build` 20s 与 `publish` 10s 通过，`submit-amo` 与 AMO 隐私政策步骤跳过）；GitHub prerelease 资产为 `cf-analytics-next-1.3.0-rc.4.zip`（490,072 字节，SHA-256 `4b9eb6e56ce706c524d37d4f8c8e477fe96378be96d34b5f104a6f58a0092ac5`）、`cf-analytics-next-1.3.0-rc.4-source.zip`（1,022,686 字节，SHA-256 `a40f772fa3daaed774e66358fd0675029da682189d6e5497d3a8bd9944b9a0f1`）、`SHA256SUMS.txt`（205 字节，SHA-256 `4de5153a524341d3e4d92a3ad541a87b150d4eae631cee9006133b74736a6578`）。

2026-12-20（稳定 `v1.3.0`，页面内设置、扁平化 UI、KPI 2×4 与难度趋势系列开关；启用 `SKIP_AMO_SUBMIT=true`）：

- `node --test tests/*.test.mjs`：153/153 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（与 rc.4 相同）；
- 说明：稳定版沿用 `v1.3.0-rc.4` 的运行时代码与界面改动（其后的散点图横轴单位调整未包含在 `v1.3.0` 中，见下一节）；发布前按 `SKIP_AMO_SUBMIT=true` 设置仓库变量，`submit-amo` 与 AMO 隐私政策同步步骤按设计跳过，仅创建正式 GitHub Release；AMO 仍保持 1.2.0（版本 `6888169`）待审核，1.3.x 待其通过后按第 5 节手工补交。

2026-12-21（稳定 `v1.3.1`，散点图横轴自适应单位；继续启用 `SKIP_AMO_SUBMIT=true`）：

- `node --test tests/*.test.mjs`：155/155 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（与 `v1.3.0` 相同）；
- 说明：`v1.3.1` 只包含 `v1.3.0` 之后的散点图修复：运行时/内存散点图横坐标由毫秒/KB 原值改为自适应单位（用时 `ms`/`s`、内存 `B`/`KB`/`MiB`），刻度加 `hideOverlap`；横轴标题居中置于轴下方（`nameLocation: 'middle'`、`nameGap: 28`）且容器底部内边距固定 28px，轴名不再被裁；tooltip 使用同一套单位（用时 `<1s` 毫秒、`1–59.9s` 一位小数秒、更长 `m:ss`/`h:mm:ss`）；内存点改为保存原始字节。manifest 由 `1.3.0` 升至 `1.3.1`，发布时继续启用仓库变量 `SKIP_AMO_SUBMIT=true`，`submit-amo` 与 AMO 隐私政策同步按设计跳过，只创建正式 GitHub Release；Chrome 158 离线 gallery 验证两张散点图刻度、轴名与 tooltip（含中文），未跑真实扩展页面与 Firefox/Edge 实机。
- 结果：2026-12-21T02:16:05Z 发布成功（run [50712990101](https://github.com/qingzhixing/cf-analytics-next/actions/runs/50712990101) 的 `build` 与 `publish` 均 success，`submit-amo` skipped），正式 GitHub Release <https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.1>；tag 对象 `28cde9f0` 指向 `76f5ee0`。资产：`cf-analytics-next-1.3.1.zip` 490,604 B / SHA-256 `543b4219…9abb520`，`cf-analytics-next-1.3.1-source.zip` 1,032,137 B / SHA-256 `bd1b721e…454a50a`，`SHA256SUMS.txt` 195 B / SHA-256 `f9734f86…03587e`，`sha256sum -c` 全部 OK。AMO 仍为待审 `v1.2.0`（6888169），未提交。首次 tag 指向 `c1d1d6e` 时 `manifest.json` 未随提交进入（git index stat 缓存），run `50712787243` 在版本校验处失败且未发布，补交 `76f5ee0` 后重建 tag 成功。

2026-12-21（`main` 未发布：散点图横轴自适应单位）：

- `node --test tests/*.test.mjs`：155/155 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（与 `v1.3.0` 相同）；
- 说明：运行时/内存散点图的横坐标原先直接显示毫秒与 KB 原值（如 `0 / 1000 / 2000 …`、`0 / 100,000 … 600,000`），右端刻度与轴名被裁切。现改为自适应单位：用时按 `ms`/`s`（`0 ms`、`1000 s`、`6000 s`），内存按 `B`/`KB`/`MiB`（`0 B`、`195.3 KB`、`1.5 MiB`），刻度加 `hideOverlap`；横轴标题改为居中置于轴下方（`nameLocation: 'middle'`、`nameGap: 28`），容器底部内边距固定 28px，轴名不再被裁；tooltip 复用同一套格式化（用时 `<1s` 毫秒、`1–59.9s` 一位小数秒、更长 `m:ss`/`h:mm:ss`；内存 B/KB/MiB）；`src/analytics.js` 内存点改为保存原始字节，`src/widget-previews.js` 与 `dev/gallery-data.js` 同步；中英文轴名为 `Solve Time`/`用时`、`Memory`/`内存`。Chrome 158 离线 gallery 验证两张散点图的刻度、轴名与 tooltip（含切换中文）；未跑真实扩展页面与 Firefox/Edge 实机。
- 结果：tag 对象 `eabccb409f1b90ec20b2374516699abadee6fe8f` 指向提交 `56c43c95d3e074099db69c69957d3fcb833c682c`；Release run `50627004464` 成功（`build` 22s 与 `publish` 7s 通过，`submit-amo` 与 AMO 隐私政策步骤 skipped，无商店上传）；正式 GitHub Release 于 2026-12-20 12:47:05 UTC 发布；资产为 `cf-analytics-next-1.3.0.zip`（490,072 字节，SHA-256 `83227cf9c5ab6d6ba683c767918a6d638090bafe8a85f3d6ce44820eb6bb236f`）、`cf-analytics-next-1.3.0-source.zip`（1,024,657 字节，SHA-256 `44fc6a328a8b7e070b84d1d639d4815838719d2d5f969cd4d2ec7148f4bb52ea`）、`SHA256SUMS.txt`（195 字节，SHA-256 `5b3f734071be9dd6dcc8314c81b313a09e10b78bdbfba12f1d30886580afa657`）；AMO 仍为 1.2.0（版本 `6888169`，待审核）。

2026-12-21（`main` 未发布：散点图横轴等距刻度与每刻度竖线）：

- `node --test tests/*.test.mjs`：156/156 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings（与 `v1.3.0` 相同）；
- 说明：`v1.3.1` 的散点图横轴由 ECharts 自动等分，刻度间隔不均且标签拥挤（`0 ms / 200 ms / 400 ms / 600 ms / 800 ms / 1200 ms`），`splitLine` 关闭也没有竖直参照线。现改为按 1/2/5 友好步长取等距刻度（`content.js` 的 `buildScatterTicks`、`xTicksAxisFormatter`），刻度密度按卡片真实像素宽度自适应（每格约 64px、最多 7 格，窄卡片自动减刻度），`xAxis` 固定 `min/max/interval`，`axisLabel` 设 `interval: 0`、`hideOverlap: false`、`width: xTicks.width`，并在每个刻度画一条 `tokens.split` 颜色的虚线竖线；整条轴锁定单一单位（用时统一 `s`，内存统一 `KB`，跨 512 KiB 才整轴用 `MiB`），新增 `formatAxisSeconds`/`formatAxisKibibytes`/`formatAxisMebibytes`。Chrome 158 离线 gallery 验证：1400px 卡片（602px）用时轴 `0 s / 1000 s / … / 6000 s`、内存轴 `0 KB / 98 KB / … / 784 KB`；980px 视口用时轴 `0 s / 2000 s / 4000 s / 6000 s`；32% 窄卡片（242px）标签不重叠；每个刻度均有竖线；未跑真实扩展页面与 Firefox/Edge 实机。
- 结果：已随稳定 `v1.3.2` 发布（2026-12-21，正式 GitHub Release，`SKIP_AMO_SUBMIT=true` 仍保留，未提交 AMO）。

2026-12-21（稳定 `v1.3.2`，散点图横轴等距刻度与每刻度竖线；继续启用 `SKIP_AMO_SUBMIT=true`）：

- `node --test tests/*.test.mjs`：156/156 通过；
- `node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js`：通过；
- `web-ext lint`：0 errors / 0 notices / 19 warnings；
- 说明：`v1.3.2` 只在上一个稳定版之上调整散点图横轴 —— 等距刻度、每个刻度一条虚线竖线、刻度密度按卡片真实宽度自适应、整轴单一单位；manifest 由 `1.3.1` 升至 `1.3.2`，其余界面与行为沿用 `v1.3.1`/`v1.3.0`；`SKIP_AMO_SUBMIT=true` 使 `submit-amo` 与 AMO 隐私政策同步跳过，只创建正式 GitHub Release；
- 结果：2026-12-21T04:43:16Z 发布成功（run [50729946877](https://github.com/qingzhixing/cf-analytics-next/actions/runs/50729946877) 的 `build` 与 `publish` 均 success，`submit-amo` skipped），正式 GitHub Release <https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.3.2>；tag 对象 `68173f4e` 指向 `4db3fa7`。资产：`cf-analytics-next-1.3.2.zip` 491,905 B / SHA-256 `d1cbed69…baef915e`，`cf-analytics-next-1.3.2-source.zip` 1,040,478 B / SHA-256 `46dadff2…9c6b45be7`，`SHA256SUMS.txt` 195 B / SHA-256 `e2399d46…850bce0`，`sha256sum -c` 全部 OK。AMO 仍为待审 `v1.2.0`（6888169），未提交。

测试数量或 lint 基线变化时，同步更新 `docs/releases/vX.Y.Z.md` 与 `docs/firefox-adaptation.md` 11.1 及当前候选记录（如 11.20、11.21、11.22）。lint 出现任何 error 必须先修复；warning 需逐条确认。lint 输出和构建产物不要提交到仓库（`dist/` 与 `web-ext-artifacts/` 已忽略）。

## 4. 自动发布流程（推送 tag）

前提：`main` 已包含工作流文件且工作树干净。稳定 tag 默认在提交 AMO 后创建 GitHub Release；如 AMO 上仍有待审核版本、需要先只发 GitHub Release，可在推送稳定 tag 前设置仓库变量 `SKIP_AMO_SUBMIT=true`。RC tag 不需要任何 AMO Secrets。

```bash
gh variable set SKIP_AMO_SUBMIT --body true   # 跳过稳定版的 AMO 提交与隐私政策同步
gh variable delete SKIP_AMO_SUBMIT            # 恢复稳定版自动提交 AMO（或设为 false）
```

该开关只影响稳定 tag：RC 原本就不提交 AMO；`SKIP_AMO_SUBMIT=true` 时 `submit-amo` 显示为 skipped、`publish` 仍创建不带 `--prerelease` 的正式 GitHub Release，但不会运行 `web-ext sign` 或同步隐私政策。变量在 workflow 触发时读取，务必在推送 tag 前设置完成。已用该开关发布但未提交 AMO 的版本，等 AMO 审核队列清空后按第 5 节手工步骤补交 AMO 与隐私政策（不要重新打同版本 tag）。

发布候选（只创建 GitHub prerelease，不提交任何商店）：

```bash
git status
git tag -a v1.2.0-rc.4 -m "Release v1.2.0-rc.4"
git push origin v1.2.0-rc.4
```

正式发布（提交 AMO + 同步隐私政策 + 正式 GitHub Release）：

```bash
git status
git tag -a v1.2.0 -m "Release v1.2.0"
git push origin v1.2.0
```

工作流 `Release`（`.github/workflows/release.yml`）包含三个 job（稳定 tag 默认提交 AMO；设置 `SKIP_AMO_SUBMIT=true` 时跳过 AMO 并只创建 GitHub Release）：

1. `build`（所有 tag，运行在 `ubuntu-latest`，Node 24）：
   - 校验 `manifest.json` 的 SemVer，以及 tag 是否为 `v<version>`（稳定版）或 `v<version>-rc.N`（RC）；**不读取 AMO Secrets**；
   - 运行全部测试与语法检查；
   - 仅复制扩展运行文件到 `dist/extension/`：`manifest.json`、`content.js`、`popup.html`、`popup.js`、`src`、`lib`、`icons`、`_locales`；
   - 对 staging 运行 `web-ext lint`；生成扩展 zip、`git archive` 源码 zip 与 `SHA256SUMS.txt`（文件名使用 tag 去掉 v 的版本，如 `cf-analytics-next-1.2.0-rc.2.zip`）；
   - 用 `actions/upload-artifact@v4` 保存发布资产（先上传资产再做后续步骤，避免重跑时重复构建/提交）。
2. `submit-amo`（`needs: build`，仅稳定 tag 且未启用跳过开关：`if: needs.build.outputs.is_rc != 'true' && vars.SKIP_AMO_SUBMIT != 'true'`）：
   - 检查 `AMO_API_KEY` / `AMO_API_SECRET`，缺失时明确失败（RC 不会进入此 job）；
   - 下载发布资产并重新复制运行文件到 `dist/extension/`；
   - 运行 `web-ext sign --channel listed --amo-metadata amo/metadata.json --upload-source-code <source zip> --approval-timeout 0`，把版本提交到 AMO。
3. `publish`（`needs: [build, submit-amo]`；`always()` 条件保证 build 成功且满足“RC、submit-amo 成功，或稳定版启用了 `SKIP_AMO_SUBMIT=true` 跳过开关”时执行）：
   - 下载发布资产；
   - **仅稳定 tag 且未启用跳过开关** 运行 `node scripts/amo-sync-policy.mjs` 把 `privacy-policy.md` 同步为 AMO 隐私政策文本（RC 与 `SKIP_AMO_SUBMIT=true` 跳过）；
   - 创建或更新 GitHub Release：稳定版为正式 Release，RC 加 `--prerelease` 标记为 Pre-release；正文优先使用 `docs/releases/<tag>.md`，不存在时自动生成；
   - 输出运行摘要。

`--approval-timeout 0` 表示提交后不等待 AMO 审核或签名 XPI，工作流会在提交成功后结束；到 [AMO Developer Hub](https://addons.mozilla.org/developers/addons/) 查看审核状态。首次 listed 提交可能进入人工审核并检查源码包；如果审核要求修改，修复后必须递增版本号重新提交，AMO 不允许覆盖已提交的同版本号。

RC 说明：

- RC tag 的 `submit-amo` 在 Actions 中显示为 skipped，`publish` 创建带 Pre-release 标记的 GitHub Release；日志中不应出现 `web-ext sign` 或 AMO 的隐私政策 PATCH 请求。
- RC 验证通过后，再对相应提交打稳定 tag（如 `v1.2.0`）；如果 RC 之后只改了文档/发布说明，稳定 tag 可以指向新提交（manifest 仍为 `1.2.0`）；如果改了扩展代码，建议先重新发新的 `v1.2.0-rc.N` 验证。
- 不要对同一 RC tag 期待它出现在 AMO；只有未启用跳过开关的稳定 tag 会提交 AMO。
- 稳定版设置 `SKIP_AMO_SUBMIT=true` 时，`submit-amo` 显示为 skipped，`publish` 仍创建正式 GitHub Release（无 `--prerelease`）；日志中不应出现 `web-ext sign` 或 AMO 隐私政策 PATCH 请求。

失败处理：

- `build` 失败：修复后重跑；此时尚未接触 AMO，可删除/重打 RC tag（稳定 tag 若未提交 AMO 也可重打），但不要让远端 tag 与本地不一致长期存在。
- `submit-amo` 失败（secrets 缺失、校验失败、上传前失败）：修复 secrets 或问题后重跑该 job；如果 `web-ext sign` 实际已让 AMO 收到版本，则不要重跑签名 job，按第 5 节手工执行隐私政策同步和 GitHub Release 创建。
- `publish` 失败（例如隐私政策同步瞬时错误或 Release 创建失败）：在 Actions 页面只重跑 `publish`；它不会再次调用 `web-ext sign`；RC 也可只重跑 `publish`，不会提交 AMO。

## 5. 手工兜底（不使用 Actions 或仅补做后置步骤）

**Actions 手动补交（推荐，用于稳定版发布时启用了 `SKIP_AMO_SUBMIT=true`）**：`.github/workflows/amo-submit.yml` 只能手动触发（`workflow_dispatch`），不会随 tag 自动运行。它使用 `main` 上的 `amo/metadata.json`，从目标 tag 的 GitHub Release 下载 `cf-analytics-next-<version>.zip` 与 `-source.zip`，校验包内 `manifest.version` 与 tag 一致后执行 `web-ext sign --channel listed`，并按 `sync_policy` 输入（默认 `true`）运行 `amo-sync-policy.mjs`；不会移动/重建 tag，也不会改 GitHub Release。触发方式：Actions → AMO Submit → Run workflow，`tag` 填 `v1.3.4`；或命令行 `gh workflow run amo-submit.yml -f tag=v1.3.4`。前提：Release 资产已存在，且 `main` 的 `amo/metadata.json` `release_notes` 已写明目标版本（当前 `1.3.4` 已就绪）。手动触发前确认 AMO 上没有待审核的其他版本，以免新提交撤下在审版本。

先确保目标提交已推送，且目标 tag 已存在（`gh release create --verify-tag` 需要远端 tag；如果 Actions 可用，推送 tag 会触发自动流程，因此手工兜底主要用于 Actions 不可用、或已提交 AMO 后补做 `publish` 的步骤）。如果稳定版发布时启用了 `SKIP_AMO_SUBMIT=true`，补交时只执行构建资产、`web-ext sign` 与 `node scripts/amo-sync-policy.mjs`，跳过 `gh release create`（已有 Release）且不要重新打同版本 tag。`1.3.4` 已通过 Actions 手动工作流补交（AMO 版本 `6906227`，待审核；AMO 已上架 `1.2.0`）；手工兜底命令保留给 Actions 不可用时，执行前先更新 `amo/metadata.json` 的 `version.release_notes` 与 `version.approval_notes` 到目标版本。在仓库根目录执行：

```bash
TAG="v1.3.4"                    # RC 示例：TAG="v1.3.0-rc.4"
RELEASE_VERSION="${TAG#v}"
rm -rf dist
mkdir -p dist/extension
cp -R manifest.json content.js popup.html popup.js src lib icons _locales dist/extension/
(cd dist/extension && zip -qr -X "../cf-analytics-next-${RELEASE_VERSION}.zip" .)
git archive --format=zip --prefix="cf-analytics-next-${RELEASE_VERSION}/" -o "dist/cf-analytics-next-${RELEASE_VERSION}-source.zip" "$TAG"
(cd dist && sha256sum "cf-analytics-next-${RELEASE_VERSION}.zip" "cf-analytics-next-${RELEASE_VERSION}-source.zip" > SHA256SUMS.txt)
# 以下 AMO 步骤仅稳定版执行；RC 跳过这三行（也不设置 AMO Secrets）：
export AMO_API_KEY="..."
export AMO_API_SECRET="..."
npx --yes web-ext@10.10.0 sign --source-dir dist/extension --artifacts-dir dist/amo --channel listed --amo-metadata amo/metadata.json --upload-source-code "dist/cf-analytics-next-${RELEASE_VERSION}-source.zip" --approval-timeout 0 --api-key "$AMO_API_KEY" --api-secret "$AMO_API_SECRET" --no-input
node scripts/amo-sync-policy.mjs
# 稳定版：
gh release create "$TAG" dist/cf-analytics-next-${RELEASE_VERSION}.zip dist/cf-analytics-next-${RELEASE_VERSION}-source.zip dist/SHA256SUMS.txt --title "$TAG" --notes-file "docs/releases/${TAG}.md" --verify-tag
# RC（只创建 prerelease，不执行上面的 AMO 步骤）：
# gh release create "$TAG" dist/cf-analytics-next-${RELEASE_VERSION}.zip dist/cf-analytics-next-${RELEASE_VERSION}-source.zip dist/SHA256SUMS.txt --title "$TAG" --notes-file "docs/releases/${TAG}.md" --prerelease --verify-tag
```

- 如果 `docs/releases/<tag>.md` 不存在，去掉 `--notes-file` 改为 `--generate-notes`，或先补发布说明。
- RC 手工流程只执行构建、校验和 `gh release create ... --prerelease`；不要运行 `web-ext sign`、不要运行 `amo-sync-policy.mjs`，也不要把 RC 资产上传到 AMO、Chrome Web Store 或 Edge。
- 不使用 `gh` 时，可在 GitHub Releases 页面手动创建 `v<version>` 并上传 `dist` 下的三个文件。
- 完全通过 AMO 网页提交时：在 Developer Hub 选择 Submit a new add-on（或已有 listing 的 New version），上传扩展 zip；填写 `amo/metadata.json` 中的 name、summary、description、categories、license、support email 与 `version.release_notes`；勾选并粘贴 `privacy-policy.md` 文本；把 `version.approval_notes` 内容填入 Notes for Reviewers；按页面提示上传源码 zip（`cf-analytics-next-<version>-source.zip`）。

## 6. 审核材料与第三方库复现

`version.approval_notes` 已写入完整说明，以下是要点，修改库版本或补丁时必须同步更新：

- **源码包**：`cf-analytics-next-<version>-source.zip` 是 `git archive HEAD` 生成的完整仓库归档（含源码、测试、文档与工作流），随每个版本通过 `--upload-source-code` 上传给 AMO。扩展 zip 只包含运行文件；本扩展没有打包器、转译器或构建步骤，扩展内 JS 与源码包中的对应文件逐字节一致。Node.js 只用于测试和发布辅助脚本。
- **Apache ECharts 5.4.2**（Apache-2.0，未修改）：`lib/echarts.min.js` = 官方 npm `https://registry.npmjs.org/echarts/-/echarts-5.4.2.tgz` 的 `dist/echarts.min.js`，字节一致，SHA-256 `3d16c3a22fffe270406aaeec21fc72453dda9f0eed56e6b35080321e49356393`（1,022,898 B）。官方可读源码：`https://github.com/apache/echarts/tree/5.4.2`。注意 ECharts 5.4.2 依赖 zrender 5.4.3，因此该官方文件内部含 zrender 的 `"5.4.3"` 版本字符串，公开的 `echarts.version` 为 `"5.4.2"`。
- **html2canvas 1.4.1**（MIT，含一处 Firefox 补丁）：官方 release 页面 `https://github.com/niklasvh/html2canvas/releases/tag/v1.4.1`。官方压缩文件 `https://github.com/niklasvh/html2canvas/releases/download/v1.4.1/html2canvas.min.js` 的 SHA-256 为 `e87e550794322e574a1fda0c1549a3c70dae5a93d9113417a429016838eab8cb`（198,689 B）；本仓库 `lib/html2canvas.min.js` 的 SHA-256 为 `208c29c421532e453541e5ff22ccdd28fe14ce6fa89289203a2e8de60f4f49d0`（198,710 B）。唯一改动是在 `toIFrame()` 中把 `return o.open(),o.write(` 改为 `return (o.wrappedJSObject||o).open(),o.write(`，避免 Firefox content script 打开 about:blank iframe 时抛 `SecurityError: The operation is insecure.`（Mozilla bug 1613779 / html2canvas #1184）；Chrome 中 `wrappedJSObject` 未定义，自动回退原行为。可读源码（官方未压缩文件）：`https://github.com/niklasvh/html2canvas/releases/download/v1.4.1/html2canvas.js`（第 5268 行 `documentClone.open();`）；仓库内相对 diff 见 `docs/vendor/html2canvas-1.4.1-firefox.patch`。复现命令见第 3 节，`scripts/verify-html2canvas-patch.mjs` 会校验两个 SHA-256、唯一替换并逐字节比对本地文件。
- **数据与隐私**：仅有 `storage` 权限、无 `host_permissions`，content script 仅匹配 `*://codeforces.com/profile/*`；只向同源公开 API `https://codeforces.com/api/user.status`、`user.rating`、`problemset.problems` 与 `contest.list?gym=false` 请求公开数据；UI 偏好保存在扩展 `storage.local` 的 `cf_analytics_settings`（工具栏 popup 与 profile 页设置弹窗共用，语言/主题在两处均可编辑，控件布局在页头编辑布局，KPI 布局与难度趋势系列显隐也存于该键，不使用 `storage.sync`、不通过网络发送；首次运行从旧页面 `localStorage` 迁移并删除旧键），公开数据仅在页面 IndexedDB 数据库 `cf-analytics-next-cache` 本地缓存（schema 2：`profiles` store 最多 5 个 handle，保存归一化公开提交、派生分析与归一化公开 rating 历史；`datasets` store 缓存公开题库元数据与比赛目录，带 TTL 刷新），不上传/不同步；无后台脚本、无远程代码、无统计追踪。`browser_specific_settings.gecko.data_collection_permissions.required = ["none"]`。隐私政策文本为 `privacy-policy.md`（AMO 上同步为 `en-US` 文本）。
- **自动校验**：`tests/release.test.mjs` 检查 manifest SemVer、发布说明存在、AMO 元数据完整性、隐私政策与实际权限一致、工作流关键步骤、JWT 结构与 payload、vendor 版本/哈希/补丁文档常量、运行时品牌改名与导出文件名、fork 署名及多商店发布资料。

## 7. 发布后检查

2026-12-17 发布结果：`v1.1.0-rc.2`（run `50080550994`，prerelease，无商店上传）与稳定 `v1.1.0`（run `50080803247`，AMO 版本 `6877813` 已提交待审核，隐私政策同步 HTTP 200，GitHub Release 已创建）均成功；详见 `docs/firefox-adaptation.md` 11.10。

2026-12-18 发布结果：`v1.2.0-rc.1`（run `50209334695`，prerelease，无商店上传）成功（build 28s、publish 7s、`submit-amo` skipped、隐私政策 PATCH skipped）；tag 指向提交 `40f5ce4ddea92918921a2562a3b0725d9ba6c8d3`，GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0-rc.1 资产 `cf-analytics-next-1.2.0-rc.1.zip`（441,246 B）、`cf-analytics-next-1.2.0-rc.1-source.zip`（804,017 B）、`SHA256SUMS.txt`（205 B），下载后 `sha256sum -c` 通过；AMO、Chrome/Edge 未收到上传，历史 tag 与 AMO 版本 6877813 未动；详见 `docs/firefox-adaptation.md` 11.11。

2026-12-19 发布结果：`v1.2.0-rc.2`（run `50348964386`，prerelease，无商店上传）成功（build 23s、publish 13s、`submit-amo` skipped、隐私政策 PATCH skipped）；tag 指向提交 `39e8b3c7d88250f9700333bb923d12d653143c14`（tag 对象 `012ece96908b4d4e81508d4663599d2866a68de9`），GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0-rc.2 资产 `cf-analytics-next-1.2.0-rc.2.zip`（454,796 B）、`cf-analytics-next-1.2.0-rc.2-source.zip`（896,065 B）、`SHA256SUMS.txt`（205 B），下载后 `sha256sum -c` 通过；AMO、Chrome/Edge 未收到上传，历史 tag 与 AMO 版本 6877813 未动；详见 `docs/firefox-adaptation.md` 11.20。

2026-12-19 发布结果：`v1.2.0-rc.3`（run `50475719304`，prerelease，无商店上传）成功（build 21s、publish 14s、`submit-amo` skipped、隐私政策 PATCH skipped）；tag 指向提交 `6e0f323c450054dea24e611ad548fa25901d43ba`（tag 对象 `7b9712a790cfbf117e49d4e9d4744a58597329fd`），GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0-rc.3 资产 `cf-analytics-next-1.2.0-rc.3.zip`（457,777 B）、`cf-analytics-next-1.2.0-rc.3-source.zip`（913,344 B）、`SHA256SUMS.txt`（205 B），下载后 `sha256sum -c` 通过；AMO、Chrome/Edge 未收到上传，历史 tag 与 AMO 版本 6877813 未动；详见 `docs/firefox-adaptation.md` 11.22。

2026-12-19 发布结果：`v1.2.0-rc.4`（run `50480464455`，prerelease，无商店上传）成功（build 23s、publish 12s、`submit-amo` skipped、隐私政策 PATCH skipped）；tag 指向提交 `a79a7249db686f8b81311af2d35499e6e077588a`（tag 对象 `b7c7d84f43464ace715c82954ddc9041b6e533c0`），GitHub prerelease https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0-rc.4 资产 `cf-analytics-next-1.2.0-rc.4.zip`（457,789 B）、`cf-analytics-next-1.2.0-rc.4-source.zip`（917,790 B）、`SHA256SUMS.txt`（205 B），下载后 `sha256sum -c` 通过；AMO、Chrome/Edge 未收到上传，历史 tag 与 AMO 版本 6877813 未动；详见 `docs/firefox-adaptation.md` 11.24。

2026-12-19 发布结果：稳定 `v1.2.0`（run `50480745644`）成功（build 24s、submit-amo 29s、publish 15s；AMO listed 版本 `6888169` 已提交待审核，隐私政策同步 HTTP 200，正式 GitHub Release 已创建）；tag 对象 `c551dfd4ba7c596930a888abd2dd9131b9b1ff45`，指向提交 `630280398413fd585efe42d76ac297c9ebb66e1e`，GitHub Release https://github.com/qingzhixing/cf-analytics-next/releases/tag/v1.2.0 ；资产 `cf-analytics-next-1.2.0.zip`（457,789 B，SHA-256 `07669d693a7b94bb80a3f7423c963407698947bf41b78c54210634c0b60c2ce0`）、`cf-analytics-next-1.2.0-source.zip`（916,794 B，SHA-256 `04365c01a9143f323af06a2a9abdc84019b5923577be0ddc29dfb8c2a4f7b52a`）、`SHA256SUMS.txt`（195 B），下载后 `sha256sum -c` 通过；AMO 历史版本 6877813 与历史 tag 未移动，Chrome/Edge 未收到上传；详见 `docs/firefox-adaptation.md` 11.24。

2026-12-22 补交结果：稳定 `v1.3.4` 通过手动触发的 `.github/workflows/amo-submit.yml`（run `51073130194`）成功：AMO listed 版本 `6906227` 已于 2026-12-22T13:51:33Z 审核通过并公开上架（<https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/>），源码包随版本上传，隐私政策同步 HTTP 200；`v1.3.4` tag 与 GitHub Release 资产未移动。

### RC 预发布（如 `v1.2.0-rc.4`）

- [ ] Actions 中 `build` 与 `publish` 成功，`submit-amo` 为 skipped；日志中没有 `web-ext sign` 或 AMO 的隐私政策 PATCH。
- [ ] GitHub Release 带 **Pre-release** 标记，资产名与 tag 一致（如 `cf-analytics-next-1.2.0-rc.4.zip`、`cf-analytics-next-1.2.0-rc.4-source.zip`、`SHA256SUMS.txt`）；下载后 `sha256sum -c SHA256SUMS.txt` 通过。
- [ ] AMO Developer Hub 没有新增版本、隐私政策未被改动；Chrome Web Store / Edge 也没有收到任何上传。
- [ ] 用 release 资产在 Chrome/Firefox 手动验证单页控件仪表盘（默认 9 个/共 33 个控件）、8 项 KPI（桌面 2×4 放大网格）、控件库全部 33 个实时例图、编辑布局（拖拽、任意边缘或四角缩放、拖动时吸附 1/3·1/2·2/3·整宽宽度与 160–640px（40px 一档）高度、隐藏为右上角 × 且编辑条只留拖拽把手、重置）、四个周期成长控件（难度趋势可独立关闭平均/最高难度并记忆）、赛时能力与累计解题、Rating 与表现时间轴悬浮、拆分的判定/速度/尝试次数/参赛类型/错误诊断控件、标签与弱点整数行滚动（滚轮保持可见条数）/手柄缩放可见条数/Show all/固定刻度/柱饼切换、饼图 Other 尾部合并与图例明细、popup 与页头设置弹窗（仅语言/主题、自动保存与已打开页面即时重绘，控件布局在页头编辑布局）、旧 localStorage 设置迁移、单卡重绘保持滚动位置、合并语言图、缓存/增量刷新、占位/进度条、页面内容列布局与卡片上下留白、离屏高清导出、扁平零圆角与 KPI 分色；记录问题，必要时发布下一候选（如 `v1.3.0-rc.5`）。
- [ ] 仅在 RC（或上一稳定版）验证通过后才创建/推送稳定 tag（当前 `v1.3.1`）。

### 正式版（如 `v1.3.1`）

- [ ] Actions 的 `build`、`submit-amo` 与 `publish` 均成功；AMO Developer Hub 显示的版本与本次稳定 tag 一致且审核状态正常；审核通过后 AMO 页面可下载签名 XPI。
- [ ] 本次稳定版发布启用了 `SKIP_AMO_SUBMIT=true`：`submit-amo` 为 skipped、没有 AMO 隐私政策 PATCH，GitHub Release 仍为正式 Release；AMO 补交已完成（`1.3.4` 版本 `6906227` 已审核通过并公开），不要重新打 tag。
- [ ] AMO listing 的展示名称、简介、分类、许可证、support email、隐私政策文本、数据声明 `none` 均正确；Notes for Reviewers 与源码附件可在开发者页面查看。
- [ ] GitHub Release（当前 `v1.3.1`）存在并附带三个资产，且不是 Pre-release；下载后校验：

  ```bash
  tmp=$(mktemp -d) && (cd "$tmp" && gh release download v1.3.1 --repo qingzhixing/cf-analytics-next && sha256sum -c SHA256SUMS.txt)
  ```

- [ ] 在干净的 Firefox 配置中从 AMO 安装签名版（不是 about:debugging 临时加载）：`about:addons` 显示版本与稳定 tag 一致（当前 `1.3.1`）、权限为 `codeforces.com` 与 `storage`（扩展本地存储）、数据收集无；打开真实 Codeforces 个人主页，确认单页控件仪表盘（默认 9 个/共 33 个控件）、8 项 KPI（桌面 2×4 放大网格）、控件库全部 33 个实时例图、编辑布局与同行等高、四个周期成长控件（难度趋势可独立关闭平均/最高难度并记忆）、赛时能力与轨迹、累计解题、Rating 与表现时间轴悬浮、判定/速度/尝试次数/参赛类型/错误诊断独立控件、标签与弱点全量滚动/Show all/固定刻度/柱饼切换与 Other 图例明细、popup 与页头设置弹窗（语言、主题、自动保存与已打开页面即时重绘，控件布局在页头编辑布局）、旧 localStorage 设置迁移、单卡重绘保持页面位置、页面内容列布局（1.1.0 起已恢复）与卡片上下留白、本地缓存/增量刷新、占位与进度条、暗色/亮色/自动主题、设置持久化、中英文、扁平零圆角与 KPI 分色、离屏高清导出与 popup。
- [ ] 在 `about:addons` 权限面板核对并测试撤销/恢复权限后的行为。
- [ ] 记录发布日期、版本、AMO 版本页 URL、GitHub Release URL 与 `SHA256SUMS.txt`；后续用更高版本验证自动更新链路。
- [ ] Chrome Web Store 与 Edge Add-ons 首次上架需按 [Chrome/Edge 发布指南](chrome-edge-release.md) 手动完成；只使用稳定版 zip，RC 资产不得上传；Edge 提交前必须实机测试。

## 8. 回滚与问题处理

- 某个版本有问题：在 AMO 后台禁用/移除该版本，修复代码并提交更高版本；不要修改已发布版本号或移动 tag。尚未提交到 AMO 的 RC tag 有问题时，直接发布更高的 `-rc.N` 候选；不要用 RC 替代正式版本提交商店。
- 代码回滚使用 `git revert` 或回到旧提交，重新跑测试/lint 后提交新版本；GitHub Release 可以补充说明或标记 pre-release，但保留历史 tag 供审计。
- 密钥泄露：立即在 AMO 撤销 API key，并在 GitHub 更新 `AMO_API_KEY` / `AMO_API_SECRET`；检查 Actions 日志确保密钥没有被打印。
- 如果只是 `publish` job 失败，优先只重跑该 job（见第 4 节），避免重复提交 AMO 版本。

## 9. Chrome Web Store / Edge

- 本 fork 独立上架，不从上游 listing 更新：上游原作者的 Chrome Web Store listing（曾为 `2.4.1`）不属于本 fork；本 fork 的 Chrome Web Store 与 Microsoft Edge Add-ons 均从 `1.3.x` 开始新建 listing（fork 的 v1.0.0 是历史 tag，v1.1.0 与 v1.2.0 稳定版也未在 Chrome/Edge 上架）。
- 两个商店首次上架都必须由维护者在各自开发者后台手动创建（Chrome Web Store API v2 与 Edge Add-ons Update API 只能更新已有 listing，不能创建 listing）；完整步骤、素材规格、隐私字段与后续自动更新接口见 [Chrome/Edge 发布指南](chrome-edge-release.md)。
- 商店使用稳定版 GitHub Release 的 `cf-analytics-next-1.3.1.zip`（或届时稳定版本，与 AMO 提交的运行文件相同；当前 AMO 上架版本为 `1.3.4`）；Chrome/Edge 会忽略 `browser_specific_settings`。不要上传源码 zip、XPI、RC 资产或 `SHA256SUMS.txt`。
- 发布前同步 `manifest.json` 版本并推送稳定版 tag；同一商店 listing 的版本不得低于已上架版本。首次 Chrome/Edge 上架建议仅手动完成，不加入当前 tag 工作流；Edge 必须实机验证，首次提交前按指南第 5 节逐项检查。

## 10. 参考

- [AMO API keys](https://addons.mozilla.org/developers/addon/api/key/)
- [web-ext command reference (sign)](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/#web-ext-sign)
- [Source code submission](https://extensionworkshop.com/documentation/publish/source-code-submission/)
- [Third-party library usage](https://extensionworkshop.com/documentation/publish/third-party-library-usage/)
- [Firefox built-in data consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)
- [mozilla/web-ext](https://github.com/mozilla/web-ext) / [mozilla/addons-server](https://github.com/mozilla/addons-server)
- [Chrome Web Store publish](https://developer.chrome.com/docs/webstore/publish) / [Chrome Web Store API v2](https://developer.chrome.com/blog/cws-api-v2)
- [Microsoft Edge extension publishing](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) / [Edge Add-ons Update API](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api)
- [v1.2.0 发布说明](releases/v1.2.0.md) / [v1.2.0-rc.1 预发布说明](releases/v1.2.0-rc.1.md) / [v1.2.0-rc.2 预发布说明](releases/v1.2.0-rc.2.md) / [v1.2.0-rc.3 预发布说明](releases/v1.2.0-rc.3.md) / [v1.2.0-rc.4 预发布说明](releases/v1.2.0-rc.4.md) / [v1.3.0 发布说明](releases/v1.3.0.md) / [v1.3.0-rc.1 预发布说明](releases/v1.3.0-rc.1.md) / [v1.3.0-rc.2 预发布说明](releases/v1.3.0-rc.2.md) / [v1.3.0-rc.3 预发布说明](releases/v1.3.0-rc.3.md) / [v1.3.0-rc.4 预发布说明](releases/v1.3.0-rc.4.md)
- [v1.3.1 发布说明](releases/v1.3.1.md) / [v1.3.0 发布说明](releases/v1.3.0.md) / [v1.3.0-rc.1 预发布说明](releases/v1.3.0-rc.1.md) / [v1.3.0-rc.2 预发布说明](releases/v1.3.0-rc.2.md) / [v1.3.0-rc.3 预发布说明](releases/v1.3.0-rc.3.md) / [v1.3.0-rc.4 预发布说明](releases/v1.3.0-rc.4.md)
- [v1.1.0 发布说明](releases/v1.1.0.md) / [v1.1.0-rc.2 预发布说明](releases/v1.1.0-rc.2.md) / [v1.1.0-rc.1 预发布说明](releases/v1.1.0-rc.1.md)
