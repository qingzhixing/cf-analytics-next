# AMO 公开发布清单（Firefox）

> 状态：可执行的操作手册；实际 AMO 账号登录、API 密钥、签名、提交审核与商店上架由维护者执行（截至 2026-12-17 尚未执行）。
> 相关文档：`docs/firefox-adaptation.md`、`manifest.json`、`privacy-policy.md`

## 1. 发布前确认

- [ ] `browser_specific_settings.gecko.id` 固定为 `cf-analytics-pro-max@qingzhixing.dev`（MV3 签名必需；首次提交后不要更换）。
- [ ] `data_collection_permissions.required` 为 `["none"]`，与 `privacy-policy.md` 一致：不向开发者/第三方收集或传输个人数据，仅在浏览器本地处理；页面仅向 `codeforces.com` 请求公开的 `user.status` API。
- [ ] 把 `privacy-policy.md` 部署到可公开访问的 URL，并在 AMO 提交表单/开发者资料填写该 URL；当前文件第 5 节的 GitHub/邮箱联系信息仍是占位，需先补全。
- [ ] 在真实 `https://codeforces.com/profile/<handle>` 页面用 `about:debugging` 临时加载复测图表、设置持久化、中英文切换、导出 PNG 与 popup（本机自动化的真实 CF profile 页面被 Cloudflare 拦截，仅用 mock profile + 真实 API 数据验证；见 `docs/firefox-adaptation.md` 第 11、12 节）。
- [ ] 确认版本号：`manifest.json` 当前为 `2.4.1`。若为首次提交可直接使用；之后每次改动必须递增（如 2.4.2 / 2.5.0），并尽量与 Chrome Web Store 版本保持一致。
- [ ] 确认 README 的 Firefox 安装说明和文档链接已更新；AMO 商店链接在真正上架后再添加。

## 2. 自动化检查（提交前每次必跑）

```bash
node --test tests/*.test.mjs
node --check content.js && node --check popup.js
for f in src/*.js; do node --check "$f"; done
npx --yes web-ext lint --source-dir . --output json > "$TEMP/cf-lint.json"
```

期望结果（2026-12-17 基线）：15 个测试通过；lint 0 errors / 0 notices / 19 warnings（明细见 `docs/firefox-adaptation.md` 11.1：1 条 Android 版本下限提示、17 条 innerHTML 相关 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts 压缩包 `DANGEROUS_EVAL`）。lint 出现任何 error 必须先修复；warning 需逐条确认。lint 输出和构建产物不要提交到仓库。

## 3. 打包

```bash
npx --yes web-ext build --source-dir . --artifacts-dir web-ext-artifacts --overwrite-dest --ignore-files "docs" "docs/**" "tests" "tests/**" "assets" "assets/**" "README.md" "LICENSE" "privacy-policy.md" ".git" ".git/**" "web-ext-artifacts" "web-ext-artifacts/**"
```

- `--ignore-files` 已实测：目录名和通配都要写（只写 `docs/**` 时 zip 里仍会出现空的 `docs/` 等目录条目）；上面命令已同时列出 `docs` 与 `docs/**` 等。若仍不符合预期，改为只复制扩展运行文件到临时 staging 目录后再 `npx web-ext build --source-dir <staging> --artifacts-dir web-ext-artifacts`：`manifest.json`、`content.js`、`popup.html`、`popup.js`、`src/`、`lib/`、`icons/`、`_locales/`。
- 用 `unzip -l web-ext-artifacts/*.zip`（Windows 无 unzip 可用 `python -m zipfile -l web-ext-artifacts/*.zip`）检查：只包含 `manifest.json`、`content.js`、`popup.html`、`popup.js`、`src/*.js`、`lib/*.js`、`icons/*`、`_locales/*/*.json`；不得包含 `tests/`、`docs/`、`assets/`、`.git/`。
- `web-ext-artifacts/` 不要提交到 git（可删除，或在本地加入忽略）；保留本次构建 zip 以便对照审核/回滚。

## 4. 签名 / 提交

- **Listed（公开上架，目标）**：登录 https://addons.mozilla.org/developers/ → Submit a new add-on（或已有扩展的 New version）→ 上传第 3 步的 zip → 填写信息（数据收集声明 none、隐私政策 URL、reviewer notes）→ 提交审核。
- **CLI 上传 listed**：

```bash
AMO_API_KEY="..." AMO_API_SECRET="..." npx --yes web-ext sign --source-dir . --artifacts-dir web-ext-artifacts --channel listed --ignore-files "docs" "docs/**" "tests" "tests/**" "assets" "assets/**" "README.md" "LICENSE" "privacy-policy.md" ".git" ".git/**" "web-ext-artifacts" "web-ext-artifacts/**"
```

- **Unlisted（自分发自签名 XPI）**：把 `--channel unlisted` 替换上一条命令；无需公开上架审核，但不会出现在 AMO 公开搜索。
- API 密钥在 AMO Developer Hub 生成，仅通过环境变量/本地密钥管理传递，绝不写入仓库、脚本或日志；提交后如密钥泄露立即撤销重生成。
- 首次提交可能触发人工审核或要求提供构建源码；准备好本仓库链接与下方 reviewer notes。

## 5. Reviewer notes 模板

- Extension: Codeforces Analytics (Pro Max), Manifest V3. Only a content script that matches `*://codeforces.com/profile/*` and a popup; no background/service worker, no remotely hosted code.
- Permissions / data: no `host_permissions`; content script host scope comes from `content_scripts.matches`. `data_collection_permissions.required = ["none"]`: the extension does not collect or transmit personal data to the developer or any analytics service. On Codeforces profile pages it fetches public submission data from `https://codeforces.com/api/user.status?handle=<profile>` (same-origin from the page) and renders charts locally. Settings are stored in the page `localStorage`.
- Vendored libraries:
  - Apache ECharts 5.4.3, Apache-2.0, upstream https://github.com/apache/echarts (release v5.4.3, minified `lib/echarts.min.js`, unmodified).
  - html2canvas 1.4.1, MIT, upstream https://github.com/niklasvh/html2canvas (tag v1.4.1, minified `lib/html2canvas.min.js`), locally patched in `toIFrame()` with one change: `o.open()` → `(o.wrappedJSObject||o).open()`, so Firefox content scripts can write to the about:blank iframe document (previously `SecurityError: The operation is insecure.`, Mozilla bug 1613779 / html2canvas issue #1184). In Chrome `wrappedJSObject` is undefined, so behavior falls back to the original `o.open()`. Patch is asserted by `tests/firefox-port.test.mjs`. No other vendor changes.
  - All other code in the repository is unminified source. Readable upstream source for the two minified libraries is available at the pinned releases above.
- Privacy policy URL: `<已部署的隐私政策 URL>`.
- Tested: Firefox 162.0.1 (temporary load, headless smoke with mock profile page + real Codeforces API fixture), Chrome 158.0.8127.108 (extension load + regression).

## 6. 发布后检查

- [ ] AMO 页面版本号正确、权限列表仅 `codeforces.com`、数据收集声明为 none、隐私政策链接可用。
- [ ] 在 Firefox Release 安装 AMO 正式签名版 → `about:addons` 查看权限与版本 → 打开真实 Codeforces 个人主页，验证 15 个图表、统计摘要、未解决题列表、设置持久化、中英文、导出 PNG 与 popup。
- [ ] 确认 AMO 自动更新路径（后续递增版本后能在合理时间内看到更新）。
- [ ] 记录发布日期、版本、zip 校验值/文件名、验证环境；可创建 git tag（如 `v2.4.1`）。

## 7. Chrome Web Store / Edge 同步

- 同一份 manifest 的 `browser_specific_settings` 在 Chrome 会被忽略；Chrome 158 已验证可加载并完成渲染/设置/语言/导出/popup/异常 handle 回归。
- 发布 Chrome Web Store 前复跑测试与 Chrome 回归；如果 2.4.1 已作为旧版本上架且代码有变更，需递增 `version`。用同样的 ignore 规则构建 Chrome 包（Chrome Web Store 接受 zip），排除 docs/tests/assets 等非扩展文件。
- Edge Add-ons 与 Chrome 共用同一包，本次未做 Edge 实机验证，提交前应在 Edge 实测。

## 8. 回滚

- AMO 后台可禁用/下架问题版本，或提交修正版本（版本号必须更高）；记录问题和受影响版本。
- 代码侧回滚使用 git revert 或回到上一提交，重新跑测试与 lint；不要修改已发布版本号。
