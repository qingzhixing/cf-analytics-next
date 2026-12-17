# Firefox AMO 发布指南（v1.0.0 起）

> 状态：发布自动化与审核材料已准备（2026-12-17）。本项目已更名为 **Codeforces Analytics Next**，是 Codeforces Analytics (Pro Max) 的独立 fork，由 qingzhixing 维护；AMO 扩展 ID 为 `cf-analytics-next@qingzhixing.dev`。当前 `manifest.json` 版本为 `1.0.0`；推送 `v1.0.0` tag 会触发 `.github/workflows/release.yml` 自动向 AMO 提交 listed 版本并创建 GitHub Release。首次 AMO 提交、审核、签名安装和真实页面人工检查由维护者触发并完成。Chrome Web Store 与 Microsoft Edge Add-ons 的首次上架步骤见 [Chrome/Edge 发布指南](chrome-edge-release.md)。
> 相关文件：`manifest.json`、`privacy-policy.md`、`amo/metadata.json`、`.github/workflows/release.yml`、`scripts/amo-sync-policy.mjs`、`scripts/verify-html2canvas-patch.mjs`、`docs/vendor/html2canvas-1.4.1-firefox.patch`、`docs/releases/v1.0.0.md`、`docs/firefox-adaptation.md`、`docs/chrome-edge-release.md`、`LICENSE`、`README.md`

## 1. 版本管理

- 唯一版本源是 `manifest.json` 的 `version`（SemVer：MAJOR.MINOR.PATCH）；扩展代码和文档里不再维护第二份版本号。
- Git tag 固定使用 `vX.Y.Z`，必须与 `manifest.json` 完全一致，例如 `v1.0.0`。当前版本是 `1.0.0`；首次发布前仓库没有 tag，推送 `v1.0.0` 后才会产生。
- 发布说明放在 `docs/releases/vX.Y.Z.md`；工作流在文件存在时用它作为 GitHub Release 正文，否则使用 GitHub 自动生成说明。
- tag 一旦被工作流使用并提交到 AMO 就不要移动或复用；需要修复时递增版本号（如 `1.0.1` / `1.1.0` / `2.0.0`），重新提交。
- 工作流文件必须已在远端 `main` 上才能由 tag 触发：先推送代码提交，再推送 tag。
- 本 fork 使用独立发布线，从 `1.0.0` 开始。上游原作者的 Chrome Web Store listing（曾为 `2.4.1`）不属于本 fork，不要更新它；本 fork 的 Chrome Web Store 与 Microsoft Edge Add-ons 首次上架需新建自己的 listing，版本从 `1.0.0` 开始（步骤见 [Chrome/Edge 发布指南](chrome-edge-release.md)）。同一 fork 的 AMO tag 发布线与商店版本保持同一个 `manifest.json` 版本；不要为了旧上游 listing 改低版本号，也不要让 tag 与 manifest 不一致。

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
   - 当前 listing 名称为 `Codeforces Analytics Next`（English 与中文均用该名称）；首次提交后 AMO 会创建 add-on listing，后续版本复用固定 GUID `cf-analytics-next@qingzhixing.dev`。`description` 与 `version.approval_notes` 已包含独立 fork 来源、原作者、上游仓库与维护者声明。
4. 核对 `privacy-policy.md`。该文件是 AMO 隐私政策文本的唯一来源；工作流提交版本后运行 `scripts/amo-sync-policy.mjs`，通过 `PATCH /api/v5/addons/addon/cf-analytics-next@qingzhixing.dev/eula_policy/` 写入 `privacy_policy` 的 `en-US` 文本。AMO 提交表单中的隐私政策是文本而不是公开 URL，因此不需要单独部署页面。
5. 准备人工验收：真实 `https://codeforces.com/profile/<handle>`（自动化受 Cloudflare 拦截，只能用 mock 页面 + 真实 API 数据）、`about:addons` 权限面板、AMO 审核通知、正式签名安装后的弹窗与下载。
6. 如计划同时上架 Chrome Web Store / Microsoft Edge Add-ons：两者首次 listing 必须在各自后台手动创建（API 不能创建 listing），注册开发者账号、商店素材与文案见 [Chrome/Edge 发布指南](chrome-edge-release.md)；当前 Actions 只提交 AMO。

## 3. 发布前本地检查

```bash
node --test tests/*.test.mjs
for file in content.js popup.js src/*.js scripts/*.mjs; do node --check "$file"; done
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

2026-12-17 基线：

- `node --test tests/*.test.mjs`：39/39 通过；
- `node --check`：全部通过；
- `web-ext lint`：0 errors / 0 notices / 17 warnings（1 条 Firefox for Android 最低版本提示、15 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`；明细见 `docs/firefox-adaptation.md` 11.1）；
- `node scripts/amo-sync-policy.mjs --dry-run`：打印 PATCH 目标与字符数，不发送请求。

测试数量或 lint 基线变化时，同步更新 `docs/releases/vX.Y.Z.md` 与 `docs/firefox-adaptation.md` 11.1。lint 出现任何 error 必须先修复；warning 需逐条确认。lint 输出和构建产物不要提交到仓库（`dist/` 与 `web-ext-artifacts/` 已忽略）。

## 4. 自动发布流程（推送 tag）

前提：`main` 已包含工作流文件且工作树干净，`AMO_API_KEY` / `AMO_API_SECRET` 已配置。

```bash
git status
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin v1.0.0
```

工作流 `Release to AMO`（`.github/workflows/release.yml`）包含两个 job：

1. `build-and-submit`（运行在 `ubuntu-latest`，Node 24）：
   - 校验两个 AMO secrets、`manifest.json` 的 SemVer 以及 tag 是否为 `v<version>`；
   - 运行全部测试与语法检查；
   - 仅复制扩展运行文件到 `dist/extension/`：`manifest.json`、`content.js`、`popup.html`、`popup.js`、`src`、`lib`、`icons`、`_locales`；
   - 对 staging 运行 `web-ext lint`；生成扩展 zip、`git archive` 源码 zip 与 `SHA256SUMS.txt`；
   - 用 `actions/upload-artifact@v4` 保存三个发布资产（先上传资产，再签名，避免上传失败重跑时重复提交）；
   - 运行 `web-ext sign --channel listed --amo-metadata amo/metadata.json --upload-source-code <source zip> --approval-timeout 0`，把版本提交到 AMO。
2. `publish`（`needs: build-and-submit`）：
   - 下载发布资产；
   - 运行 `node scripts/amo-sync-policy.mjs` 把 `privacy-policy.md` 同步为 AMO 隐私政策文本；
   - 创建或更新 GitHub Release `v1.0.0`，附上扩展 zip、源码 zip、`SHA256SUMS.txt`，正文使用 `docs/releases/v1.0.0.md`（不存在时自动生成）；
   - 输出运行摘要。

`--approval-timeout 0` 表示提交后不等待 AMO 审核或签名 XPI，工作流会在提交成功后结束；到 [AMO Developer Hub](https://addons.mozilla.org/developers/addons/) 查看审核状态。首次 listed 提交可能进入人工审核并检查源码包；如果审核要求修改，修复后必须递增版本号重新提交，AMO 不允许覆盖已提交的同版本号。

失败处理：

- `build-and-submit` 在提交 AMO 之前失败：修复后重跑；如果 tag 尚未被 AMO 接收，可以删除远端 tag 后重新打 tag（`git push origin :refs/tags/vX.Y.Z`），但任何已提交到 AMO 的 tag 都不要移动。
- `publish` job 失败（例如隐私政策同步瞬时错误或 Release 创建失败）：在 Actions 页面只重跑失败的 `publish` job；它不会再次调用 `web-ext sign`，可安全重试。
- 如果 `web-ext sign` 实际已让 AMO 收到版本，但 `build-and-submit` 后续失败：不要重跑签名 job；按第 5 节手工执行隐私政策同步和 GitHub Release 创建。

## 5. 手工兜底（不使用 Actions 或仅补做后置步骤）

先确保目标提交已推送，且 `v<version>` tag 已存在（`gh release create --verify-tag` 需要远端 tag；如果 Actions 可用，推送 tag 会触发自动流程，因此手工兜底主要用于 Actions 不可用、或已提交 AMO 后补做 `publish` 的步骤）。在仓库根目录执行：

```bash
VERSION=$(node -p "require('./manifest.json').version")
rm -rf dist
mkdir -p dist/extension
cp -R manifest.json content.js popup.html popup.js src lib icons _locales dist/extension/
(cd dist/extension && zip -qr -X "../cf-analytics-next-${VERSION}.zip" .)
git archive --format=zip --prefix="cf-analytics-next-${VERSION}/" -o "dist/cf-analytics-next-${VERSION}-source.zip" HEAD
(cd dist && sha256sum "cf-analytics-next-${VERSION}.zip" "cf-analytics-next-${VERSION}-source.zip" > SHA256SUMS.txt)
export AMO_API_KEY="..."
export AMO_API_SECRET="..."
npx --yes web-ext@10.10.0 sign --source-dir dist/extension --artifacts-dir dist/amo --channel listed --amo-metadata amo/metadata.json --upload-source-code "dist/cf-analytics-next-${VERSION}-source.zip" --approval-timeout 0 --api-key "$AMO_API_KEY" --api-secret "$AMO_API_SECRET" --no-input
node scripts/amo-sync-policy.mjs
gh release create "v${VERSION}" dist/cf-analytics-next-${VERSION}.zip dist/cf-analytics-next-${VERSION}-source.zip dist/SHA256SUMS.txt --title "v${VERSION}" --notes-file "docs/releases/v${VERSION}.md" --verify-tag
```

- 如果 `docs/releases/v<version>.md` 不存在，去掉 `--notes-file` 改为 `--generate-notes`，或先补发布说明。
- 不使用 `gh` 时，可在 GitHub Releases 页面手动创建 `v<version>` 并上传 `dist` 下的三个文件。
- 完全通过 AMO 网页提交时：在 Developer Hub 选择 Submit a new add-on（或已有 listing 的 New version），上传扩展 zip；填写 `amo/metadata.json` 中的 name、summary、description、categories、license、support email 与 `version.release_notes`；勾选并粘贴 `privacy-policy.md` 文本；把 `version.approval_notes` 内容填入 Notes for Reviewers；按页面提示上传源码 zip（`cf-analytics-next-<version>-source.zip`）。

## 6. 审核材料与第三方库复现

`version.approval_notes` 已写入完整说明，以下是要点，修改库版本或补丁时必须同步更新：

- **源码包**：`cf-analytics-next-<version>-source.zip` 是 `git archive HEAD` 生成的完整仓库归档（含源码、测试、文档与工作流），随每个版本通过 `--upload-source-code` 上传给 AMO。扩展 zip 只包含运行文件；本扩展没有打包器、转译器或构建步骤，扩展内 JS 与源码包中的对应文件逐字节一致。Node.js 只用于测试和发布辅助脚本。
- **Apache ECharts 5.4.2**（Apache-2.0，未修改）：`lib/echarts.min.js` = 官方 npm `https://registry.npmjs.org/echarts/-/echarts-5.4.2.tgz` 的 `dist/echarts.min.js`，字节一致，SHA-256 `3d16c3a22fffe270406aaeec21fc72453dda9f0eed56e6b35080321e49356393`（1,022,898 B）。官方可读源码：`https://github.com/apache/echarts/tree/5.4.2`。注意 ECharts 5.4.2 依赖 zrender 5.4.3，因此该官方文件内部含 zrender 的 `"5.4.3"` 版本字符串，公开的 `echarts.version` 为 `"5.4.2"`。
- **html2canvas 1.4.1**（MIT，含一处 Firefox 补丁）：官方 release 页面 `https://github.com/niklasvh/html2canvas/releases/tag/v1.4.1`。官方压缩文件 `https://github.com/niklasvh/html2canvas/releases/download/v1.4.1/html2canvas.min.js` 的 SHA-256 为 `e87e550794322e574a1fda0c1549a3c70dae5a93d9113417a429016838eab8cb`（198,689 B）；本仓库 `lib/html2canvas.min.js` 的 SHA-256 为 `208c29c421532e453541e5ff22ccdd28fe14ce6fa89289203a2e8de60f4f49d0`（198,710 B）。唯一改动是在 `toIFrame()` 中把 `return o.open(),o.write(` 改为 `return (o.wrappedJSObject||o).open(),o.write(`，避免 Firefox content script 打开 about:blank iframe 时抛 `SecurityError: The operation is insecure.`（Mozilla bug 1613779 / html2canvas #1184）；Chrome 中 `wrappedJSObject` 未定义，自动回退原行为。可读源码（官方未压缩文件）：`https://github.com/niklasvh/html2canvas/releases/download/v1.4.1/html2canvas.js`（第 5268 行 `documentClone.open();`）；仓库内相对 diff 见 `docs/vendor/html2canvas-1.4.1-firefox.patch`。复现命令见第 3 节，`scripts/verify-html2canvas-patch.mjs` 会校验两个 SHA-256、唯一替换并逐字节比对本地文件。
- **数据与隐私**：无 `permissions` / `host_permissions`，content script 仅匹配 `*://codeforces.com/profile/*`；只向同源 `https://codeforces.com/api/user.status` 请求公开提交数据；仅在页面 `localStorage` 的 `cf_analytics_settings` 保存 UI 偏好；无后台脚本、无远程代码、无统计追踪。`browser_specific_settings.gecko.data_collection_permissions.required = ["none"]`。隐私政策文本为 `privacy-policy.md`（AMO 上同步为 `en-US` 文本）。
- **自动校验**：`tests/release.test.mjs` 检查 manifest SemVer、发布说明存在、AMO 元数据完整性、隐私政策与实际权限一致、工作流关键步骤、JWT 结构与 payload、vendor 版本/哈希/补丁文档常量、运行时品牌改名与导出文件名、fork 署名及多商店发布资料。

## 7. 发布后检查

- [ ] Actions 的 `build-and-submit` 与 `publish` 均成功；AMO Developer Hub 显示版本 `1.0.0`（listed）且审核状态正常；审核通过后 AMO 页面可下载签名 XPI。
- [ ] AMO listing 的展示名称、简介、分类、许可证、support email、隐私政策文本、数据声明 `none` 均正确；Notes for Reviewers 与源码附件可在开发者页面查看。
- [ ] GitHub Release `v1.0.0` 存在并附带三个资产；下载后校验：

  ```bash
  tmp=$(mktemp -d) && (cd "$tmp" && gh release download v1.0.0 --repo qingzhixing/cf-analytics-next && sha256sum -c SHA256SUMS.txt)
  ```

- [ ] 在干净的 Firefox 配置中从 AMO 安装签名版（不是 about:debugging 临时加载）：`about:addons` 显示版本 `1.0.0`、权限仅 `codeforces.com`、数据收集无；打开真实 Codeforces 个人主页，确认 15 个 ECharts 图表 + 统计摘要 + 未解决题、暗色/亮色/自动主题、设置持久化、中英文、导出 PNG 与 popup。
- [ ] 在 `about:addons` 权限面板核对并测试撤销/恢复权限后的行为。
- [ ] 记录发布日期、版本、AMO 版本页 URL、GitHub Release URL 与 `SHA256SUMS.txt`；后续用更高版本验证自动更新链路。
- [ ] Chrome Web Store 与 Edge Add-ons 首次上架需按 [Chrome/Edge 发布指南](chrome-edge-release.md) 手动完成；Edge 提交前必须实机测试。

## 8. 回滚与问题处理

- 某个版本有问题：在 AMO 后台禁用/移除该版本，修复代码并提交更高版本；不要修改已发布版本号或移动 tag。
- 代码回滚使用 `git revert` 或回到旧提交，重新跑测试/lint 后提交新版本；GitHub Release 可以补充说明或标记 pre-release，但保留历史 tag 供审计。
- 密钥泄露：立即在 AMO 撤销 API key，并在 GitHub 更新 `AMO_API_KEY` / `AMO_API_SECRET`；检查 Actions 日志确保密钥没有被打印。
- 如果只是 `publish` job 失败，优先只重跑该 job（见第 4 节），避免重复提交 AMO 版本。

## 9. Chrome Web Store / Edge

- 本 fork 独立上架，不从上游 listing 更新：上游原作者的 Chrome Web Store listing（曾为 `2.4.1`）不属于本 fork；本 fork 的 Chrome Web Store 与 Microsoft Edge Add-ons 均从 `1.0.0` 开始新建 listing。
- 两个商店首次上架都必须由维护者在各自开发者后台手动创建（Chrome Web Store API v2 与 Edge Add-ons Update API 只能更新已有 listing，不能创建 listing）；完整步骤、素材规格、隐私字段与后续自动更新接口见 [Chrome/Edge 发布指南](chrome-edge-release.md)。
- 商店使用 GitHub Release 的 `cf-analytics-next-<version>.zip`（与 AMO 提交的运行文件相同）；Chrome/Edge 会忽略 `browser_specific_settings`。不要上传源码 zip 或 XPI。
- 发布前同步 `manifest.json` 版本并重新打 tag；同一商店 listing 的版本不得低于已上架版本。首次 Chrome/Edge 上架建议仅手动完成，不加入当前 tag 工作流；Edge 必须实机验证，首次提交前按指南第 5 节逐项检查。

## 10. 参考

- [AMO API keys](https://addons.mozilla.org/developers/addon/api/key/)
- [web-ext command reference (sign)](https://extensionworkshop.com/documentation/develop/web-ext-command-reference/#web-ext-sign)
- [Source code submission](https://extensionworkshop.com/documentation/publish/source-code-submission/)
- [Third-party library usage](https://extensionworkshop.com/documentation/publish/third-party-library-usage/)
- [Firefox built-in data consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)
- [mozilla/web-ext](https://github.com/mozilla/web-ext) / [mozilla/addons-server](https://github.com/mozilla/addons-server)
- [Chrome Web Store publish](https://developer.chrome.com/docs/webstore/publish) / [Chrome Web Store API v2](https://developer.chrome.com/blog/cws-api-v2)
- [Microsoft Edge extension publishing](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) / [Edge Add-ons Update API](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api)
