# Chrome Web Store 与 Microsoft Edge Add-ons 发布指南（v1.1.0 起）

> 状态：截至 2026-12-22，本 fork 已在 Microsoft Edge Add-ons 上架 `1.3.4`（2026-12-22 审核通过，[商店页](https://microsoftedge.microsoft.com/addons/detail/kblliidhgjobfhaaojhkbfhmdinllcnj)，Product ID `0f44cef8-235b-4f1f-b8c7-04ad5a6da1e8`）；Chrome Web Store 尚未提交。两个商店的首次 listing 都必须由维护者在各自开发者后台手动创建：Chrome Web Store API v2 与 Microsoft Edge Add-ons Update API 只能更新已存在的 listing，不能创建新的 product/listing。`.github/workflows/release.yml` 对稳定 tag 自动提交 Firefox AMO（见 [AMO 发布指南](amo-release.md)），`SKIP_AMO_SUBMIT=true` 可跳过 AMO 提交与隐私政策同步；`v1.3.0`–`v1.3.4` 均以此方式发布、未提交 AMO，AMO 现为 2026-12-22 审核通过的 `1.3.4`（版本 `6906227`），`SKIP_AMO_SUBMIT` 已改回 `false`。Edge 的更新走手动触发的 `.github/workflows/edge-upload.yml`（第 6 节）。RC tag（`vX.Y.Z-rc.N`）只创建 GitHub prerelease，不会提交任何商店，RC 资产不要上传到商店。
>
> 相关文件：`manifest.json`、`privacy-policy.md`、`amo/metadata.json`、`store/`（`listing-en.md`、`listing-zh.md`、`assets/`）、`README.md`、`LICENSE`、`docs/releases/v1.2.0.md`、`docs/releases/v1.2.0-rc.1.md`、`docs/releases/v1.2.0-rc.2.md`、`docs/releases/v1.2.0-rc.3.md`、`docs/releases/v1.2.0-rc.4.md`、`docs/releases/v1.3.0.md`、`docs/releases/v1.3.0-rc.1.md`、`docs/releases/v1.3.0-rc.2.md`、`docs/releases/v1.3.0-rc.3.md`、`docs/releases/v1.3.0-rc.4.md`、`docs/releases/v1.3.1.md`、`docs/releases/v1.3.2.md`、`docs/releases/v1.3.3.md`、`EDGE-STORE.md`、`docs/releases/v1.1.0.md`、`docs/releases/v1.1.0-rc.2.md`、`docs/releases/v1.1.0-rc.1.md`。

## 0. 发布线与版本注意

- 本 fork 是 **Codeforces Analytics Next**，是 **Codeforces Analytics (Pro Max)** 的独立 fork；上游原作者为 Wentao Tong，当前维护者为 qingzhixing。
- 所有商店统一使用最近一个稳定版的 `manifest.json` 版本号；当前稳定版与商店上架目标为 **1.3.4**（`v1.3.0`–`v1.3.4` 均通过 `SKIP_AMO_SUBMIT=true` 发布为正式 GitHub Release，跳过 AMO 提交与隐私政策同步；AMO 上为 2026-12-22 审核通过的 `1.3.4` 版本 6906227）。`v1.3.4` 修复了商店包校验的 `short_name` 长度问题，行为与 `v1.3.3` 一致，其界面与 `v1.3.0` 起的单页控件仪表盘相同。
- `v1.3.3` 是 `v1.3.2` 之后的维护版本（内部重构与两处功能性修复：API 限流退避、控件库无障碍，用户可见行为不变）；
- `v1.3.4` 修复 `short_name` 超过商店允许的 12 字符导致 Edge 包校验失败的问题（改为 `__MSG_shortName__`，解析为 `CF Analytics`），行为与 `v1.3.3` 一致，作为 Chrome Web Store 与 Microsoft Edge Add-ons 首次上架的目标版本；全部可粘贴的商店文本、素材清单、权限说明、隐私披露与审核备注集中在 [`EDGE-STORE.md`](../EDGE-STORE.md)，本文件只保留操作步骤与验收清单。
- 上游原作者的 Chrome Web Store listing 属于上游项目，不要更新它；本 fork 的 Chrome Web Store 与 Microsoft Edge Add-ons 都是独立的新 listing，从 **1.3.0** 开始（fork 的 v1.0.0 已作为历史 tag 存在，v1.1.0 与 v1.2.0 已作为稳定版本发布但从未在 Chrome/Edge 上架）。
- Chrome/Edge 不允许提交比该 listing 已上架版本更低的版本。如果首次提交后审核要求修改，下一次上传必须递增版本号（例如 1.2.1），并同步 `manifest.json`、`docs/releases/` 与 tag；不要只改商店页面的版本。
- Firefox AMO 的 Extension ID 固定为 `cf-analytics-next@qingzhixing.dev`（manifest 中已配置）。Chrome/Edge 的扩展 ID 由商店生成，不写入 manifest。

## 1. 文件与商店素材

| 素材 | 路径 | 规格 | Chrome Web Store | Microsoft Edge Add-ons |
| --- | --- | --- | --- | --- |
| 扩展截图 | `store/en/screenshot-1-dashboard-1280x800.png` … `screenshot-4-dark-1280x800.png`（英文 listing；中文用 `store/assets/` 同名文件） | 1280×800 PNG | 至少 1 张（1280×800 或 640×400） | 最多 6 张，尺寸必须为 640×480 或 1280×800 |
| 小宣传图 | `store/assets/promo-small-440x280.png` | 440×280 PNG | 商店列表使用的小宣传图 | Small promotional tile，尺寸必须 440×280（每语言） |
| 大宣传图 / 横幅 | `store/assets/promo-large-1400x560.png` | 1400×560 PNG | 可选 Large promo tile | 可选 Large promotional tile；若提交必须为 1400×560 |
| 商店徽标 | `store/assets/logo-edge-300x300.png` | 300×300 PNG（1:1） | 一般使用 manifest 中的 icons | Extension logo，推荐 300×300，最小 128×128（每语言） |
| 扩展图标 | `icons/` | 16/48/128 PNG | manifest 中已有的 icons | manifest 中已有的 icons |

素材说明：

- 商店素材集中在 `store/assets/`（中文界面）与 `store/en/`（英文界面），由 `scripts/store-shots/` 在当前版本界面上重新截取：4 张 1280×800 截图（仪表盘 / 控件库 / 学习数据导出 / 深色主题）与 3 张宣传图，取代 2026-12-17 的旧素材。1.1.0 的界面加入了栏目占位/顶部进度条、语言图并排与摘要圆角等变化；当前 1.2.0 主分支为单页控件仪表盘：默认 8 个/共 33 个控件、带实时例图的控件库、布局编辑、同行等高、四个周期成长控件、拆分的尝试次数/参赛类型控件、离线测试页、饼图 Other 尾部合并与图例明细、Rating 与表现时间轴悬浮，并保留选择与布局持久化、单卡重绘和页面内容列布局；`v1.2.0-rc.1` 是初始三 Tab 构建，`v1.2.0-rc.2` 是单页控件界面候选，`v1.2.0-rc.3` 是模块拆分与测试页状态修复候选，`v1.2.0-rc.4` 是第四次候选（维护者 Firefox 默认 8 控件布局）；稳定 `v1.2.0` 已发布并沿用该 8 控件默认布局、提交 AMO 版本 6888169（待审核）。`v1.3.0` 候选（`v1.3.0-rc.1`、`v1.3.0-rc.2`、`v1.3.0-rc.3` 与 `v1.3.0-rc.4`）在稳定 `v1.2.0` 基础上更新默认布局为 9 个控件，并新增工具栏 popup 与页头设置弹窗（语言、主题；控件布局在页头编辑布局；扩展 `storage.local` 与旧设置迁移）、扁平零圆角与 KPI 分色 UI、KPI 2×4 放大网格、题目难度趋势系列开关、学习数据导出和离屏高清导出；rc.1–rc.3 为早期候选，`v1.3.0-rc.4` 包含上述全部当前界面改动（只用于 GitHub prerelease）；稳定 `v1.3.0` 已于 2026-12-20 发布为正式 GitHub Release（AMO 提交与隐私政策同步跳过），包含上述全部界面改动。首次上架前必须按最新单页控件界面重新截取 1280×800 截图并检查宣传素材。`v1.3.0` 之后 `main` 上的运行时/内存散点图把横坐标改为自适应单位（用时 ms/s、内存 B/KB/MiB），轴标题居中且不再被裁切，tooltip 使用同一套单位；该调整已随 `v1.3.1` 稳定版发布。
- Chrome/Edge 使用同一份扩展 zip，不需要分别打包；不要上传源码 zip、`SHA256SUMS.txt` 或 AMO 返回的 XPI。
- 在替代素材前，先在各自开发者后台核对最新尺寸/格式要求；商店页面可能调整规格。

商店文案：

- **名称**：`Codeforces Analytics Next`（中英文商店均使用该名称）。
- **摘要 / 简短描述**：复制 `amo/metadata.json` 的 `summary.en-US` 或 `summary.zh-CN`。
- **详细描述**：复制 `amo/metadata.json` 的 `description.en-US` 或 `description.zh-CN`；末尾已包含独立 fork、原作者、上游仓库、维护者与“无隶属/背书”声明。
- **分类**：Chrome 建议 Developer Tools（或 Productivity）；Edge 建议 Developer tools（或 Productivity）。以控制台当前可选分类为准。
- **隐私政策 URL**：https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md
- **支持邮箱**：qzsqqmail@qq.com
- **支持/问题跟踪**：https://github.com/qingzhixing/cf-analytics-next/issues
- **许可证**：MIT（保留 Wentao Tong 原始版权声明，并包含 qingzhixing 的 fork 版权）。
- **语言**：英文与简体中文；Edge 可在 Store listings 中逐语言添加并复制素材，Chrome 可为英文 listing 增加 zh-CN 本地化。
- **关键词**（如商店支持）：Codeforces, competitive programming, analytics, ECharts, profile。

## 2. 一次性准备

1. **Chrome Web Store 开发者账号**：使用 Google 账号登录 [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)，按页面提示注册开发者账号（以 2026-12 页面为准，注册费为一次性费用）、接受开发者协议并填写联系邮箱。
2. **Microsoft Partner Center 账号**：使用 Microsoft 账号登录 [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview)，注册 Microsoft Edge 程序（免费）并接受协议。
3. **准备可提交的扩展 zip**：当前稳定版 `v1.3.0` 的 GitHub Release 资产为 `cf-analytics-next-1.3.0.zip`（不要使用 RC 资产）；也可以在本地构建（不触发 AMO 提交）：

   ```bash
   VERSION=$(node -p "require('./manifest.json').version")
   rm -rf dist
   mkdir -p dist/extension
   cp -R manifest.json content.js popup.html popup.js src lib icons _locales dist/extension/
   (cd dist/extension && zip -qr -X "../cf-analytics-next-$VERSION.zip" .)
   unzip -l "dist/cf-analytics-next-$VERSION.zip"
   ```

   压缩包内只能有 `manifest.json`、`content.js`、`popup.html`、`popup.js`、`src/`、`lib/`、`icons/`、`_locales/`；不应包含 `docs/`、`tests/`、`assets/`、`scripts/`、`amo/`、`.github/`、`README.md`、`LICENSE`、`privacy-policy.md` 或任何构建产物。
4. **先做一次真实浏览器验证**：Chrome 与 Edge 各加载 `dist/extension`（Load unpacked），打开一个公开 Codeforces 个人主页（如 `https://codeforces.com/profile/tourist`），确认单页控件仪表盘（所上架稳定版的默认布局：1.2.0 为 8 个、1.3.0 为 9 个，共 33 个控件）、8 项 KPI（桌面 2×4 放大网格）、控件库实时例图、编辑布局（缩小控件按保序重力向上补齐、不越过原本在上的卡片，共享分隔条两侧互补缩放）、四个周期成长控件（难度趋势可独立关闭平均/最高难度并记忆）、拆分的尝试次数/参赛类型控件、标签/弱点全量滚动与柱饼切换、单卡重绘保持滚动位置、暗色模式、popup 与页头设置弹窗（仅语言与主题、自动保存与已打开页面即时重绘；控件布局在页头编辑布局调整）、扁平零圆角 UI 与 KPI 分色、切换中文后页面栏目即时变中文、旧设置迁移、离屏导出 PNG 与 popup 均正常，控制台无错误。Edge 必须实机验证。
5. **检查隐私政策 URL 可公开访问**，并确认 `privacy-policy.md` 与实际行为一致：没有 `host_permissions`；`v1.3.0` 起仅有 `storage` 权限用于扩展本地设置（`v1.2.0` 包无任何权限，若先上架 1.2.0 请以当时隐私政策文本为准），仅匹配 `*://codeforces.com/profile/*`，只请求公开的 `user.status`、`user.rating`、`problemset.problems` 与 `contest.list?gym=false` API；`v1.3.0` 起界面偏好保存在扩展 `storage.local` 的 `cf_analytics_settings`（工具栏 popup 与 profile 页设置弹窗共用，语言/主题在两处均可编辑，控件布局在页头编辑布局，不使用 `storage.sync`，首次运行迁移旧 `localStorage` 并删除旧键；`v1.2.0` 使用页面 `localStorage`），并在页面 IndexedDB 数据库 `cf-analytics-next-cache` 本地缓存公开数据（`profiles` 最多 5 个 handle 保存提交/分析/rating 历史，`datasets` 缓存题库与比赛目录），不上传、不同步。

## 3. Chrome Web Store 首次上架

1. 打开 [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)，点击 **New item**（或 Add new item），上传 `cf-analytics-next-1.3.4.zip`。
2. 填写 **Store listing**：
   - 名称：Codeforces Analytics Next。
   - Summary：`amo/metadata.json` 的 `summary.en-US`（或中文）。
   - Description：`amo/metadata.json` 的 `description.en-US` / `description.zh-CN`。
   - Category：Developer Tools（或 Productivity）。
   - Language：English；如需中文 store listing，再添加 zh-CN。
   - 截图按 `store/en/screenshot-1-dashboard-1280x800.png` 到 `screenshot-4-dark-1280x800.png`（英文 listing）或 `store/assets/` 同名文件（中文 listing）的顺序上传；小宣传图上传 `store/assets/promo-small-440x280.png`；可选大宣传图上传 `store/assets/promo-large-1400x560.png`。
   - 填写支持邮箱/支持 URL/主页（GitHub 仓库地址）等可选字段。
3. 填写 **Privacy practices**（隐私与权限）：
   - **Single purpose**：在 Codeforces 个人主页展示该用户公开提交数据的分析仪表盘。
   - **Permission justification**（如控制台要求）：content script 仅在 `*://codeforces.com/profile/*` 运行，用于注入仪表盘并读取同源公开 API `user.status`、`user.rating`、`problemset.problems` 与 `contest.list?gym=false`；`storage` 权限仅用于在扩展本地存储保存界面设置（语言、主题、页面控件布局与图表系列显隐；popup 与页头设置弹窗编辑语言与主题，布局在页头编辑布局，难度趋势系列显隐随设置保存，不使用 `storage.sync`、不通过网络发送）；无后台脚本、无额外主机权限；公开数据仅缓存在页面 `IndexedDB`（`cf-analytics-next-cache`，`profiles` 与 `datasets`），不会上传。
   - **Remote code**：选择 **No, I am not using remote code**（扩展不加载或执行远程代码，ECharts/html2canvas 均已打包在扩展内）。
   - **Data usage**：选择不收集/不使用用户数据，并按页面要求确认 Limited Use 合规声明；说明扩展不向开发者或第三方发送数据。
   - **Privacy policy URL**：填入上面的 GitHub `privacy-policy.md` 链接。
4. 设置 **Distribution**：Public、Free、所有地区。
5. 提交审核并确认。审核状态与反馈在 Developer Dashboard / 注册邮箱中查看；通过后复制商店 listing URL。
6. 上架后把 Chrome 商店链接补到 `README.md`、GitHub 仓库主页/描述，以及需要时的 AMO 页面；并将当前 listing 版本记录到发布记录中。

## 4. Microsoft Edge Add-ons 首次上架

1. 打开 [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview)，进入 Microsoft Edge 程序，点击创建扩展（New extension / Create new extension），上传 `cf-analytics-next-1.3.4.zip` 并等待包验证完成。
2. 填写 **Availability**：Public、Free、所有市场。
3. 填写 **Properties**：分类（Developer tools 或 Productivity）、支持联系方式、网站、隐私政策 URL 等。
4. 填写 **Privacy**：
   - 单一用途：与 Chrome 相同，说明只用于 Codeforces 个人主页的分析仪表盘。
   - 权限说明：content script 仅匹配 `*://codeforces.com/profile/*`，用于注入仪表盘与请求公开 API；没有主机权限或后台脚本；`storage` 权限仅用于扩展本地存储中的界面设置（语言/主题由 popup 或页头设置弹窗编辑，控件布局在页头编辑布局调整，难度趋势系列显隐随设置保存；不使用 `storage.sync`），公开数据仅在 IndexedDB 本地缓存（`profiles` 与 `datasets`）。
   - 无远程代码、不收集数据，并按 Partner Center 要求完成数据使用/合规认证。
   - 隐私政策 URL：https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md
5. 进入 **Store listings**，为 English 与简体中文分别填写：
   - 名称：Codeforces Analytics Next。
   - 简短/详细描述：使用 `amo/metadata.json` 的对应文案。
   - Extension logo：`store/assets/logo-edge-300x300.png`（300×300，1:1）。
   - Small promotional tile：`store/assets/promo-small-440x280.png`（必须 440×280）。
   - Large promotional tile：`store/assets/promo-large-1400x560.png`（可选，1400×560）。
   - 截图：`store/assets/screenshot-1-…` 到 `screenshot-4-dark-…`（1280×800，最多 6 张）。
   - 可使用 Partner Center 的 Duplicate 功能将素材复制到其他语言。
6. **Certification notes / Notes for certification**（如页面提供）：说明如何验收，例如打开公开主页 `https://codeforces.com/profile/tourist`，无需登录；扩展应自动显示单页控件仪表盘（所上架稳定版的默认布局：1.2.0 为 8 个、1.3.0 为 9 个，共 33 个控件）、顶部 8 项 KPI（桌面 2×4 放大网格），并可打开带实时例图的控件库、在编辑模式中拖拽/拖动任意边缘或四角缩放（拖动时吸附 1/3·1/2·2/3·整宽宽度与 160–640px（40px 一档）高度，初始高度与档位一致、缩放中实时重排、未解决题目在卡片内滚动）/隐藏（右上角 ×，编辑条只留左上拖拽把手）/重置，点击完成编辑才保存、取消编辑恢复原布局；拖动卡片时其余卡片保持静止、原位置显示半透明卡片快照，松手后重新打包、不留下持续增大的空白；缩小控件按保序重力向上补齐且不越过原本在上的卡片，相邻卡片共享边界上的分隔条可拖动让同一侧所有接触的卡片成组联动缩放；在题目难度趋势中通过 Series 按钮或图例隐藏/恢复平均/最高难度并确认刷新后保持；演示 Rating 与表现时间轴悬浮、标签、弱点与分类横向条形图整数行滚动（滚轮保持可见条数）/手柄缩放可见条数、饼图 Other 图例明细；在工具栏 popup 或页头设置弹窗切换语言/主题并验证已打开页面即时重绘（含中文栏目），确认零圆角与 KPI 分色；在页头编辑布局中调整控件布局；如自动化访问遇到 Cloudflare，请用正常桌面浏览器打开页面。说明无远程代码、无数据收集、隐私政策与支持邮箱。
7. 提交并等待认证。认证状态与反馈在 Partner Center 查看；通过后复制 Edge 商店 listing URL，并补充到 `README.md` 与 GitHub 仓库主页/描述。Edge 与 Chrome 共用同一份 zip，因此 Edge 的版本必须与 Chrome listing 的当前版本保持同一发布线。

## 5. 提交前检查清单

- [ ] `manifest.json` 版本与上架目标稳定版一致（当前商店目标 `1.3.4`；当前 `main` 的 `manifest.json` 为 `1.4.0`，对应候选 `v1.4.0-rc.7`（未上架）；候选 `v1.3.0-rc.1`、`v1.3.0-rc.2`、`v1.3.0-rc.3`、`v1.3.0-rc.4` 不上架；`v1.3.0-rc.4` 包含的 popup 精简/中文同步修复/页头设置与扁平化 UI/KPI 2×4 与难度趋势系列开关随 `v1.3.0` 稳定版交付；`v1.3.1` 与 `v1.3.2` 稳定版均为正式 GitHub Release，AMO 提交与隐私政策同步已跳过），并与稳定 tag、`docs/releases/`、`README.md` 中的版本一致；不要上传 RC 资产。
- [ ] `node --test tests/*.test.mjs` 全部通过（当前 232/232，v1.0.0 基线 31/31）；`node --check content.js popup.js src/*.js scripts/*.mjs dev/*.js` 通过。
- [ ] `npx --yes web-ext lint --source-dir .` 为 0 errors（当前 19 warnings：1 条 Android 提示、17 条 `UNSAFE_VAR_ASSIGNMENT`、1 条 ECharts `DANGEROUS_EVAL`，均为已知项）。
- [ ] 扩展 zip 只包含运行文件，没有源码归档、文档、测试或素材。
- [ ] `privacy-policy.md` 已公开可访问，描述与实际权限、网络请求、存储一致。
- [ ] `README.md`、`amo/metadata.json`、发布说明均写明独立 fork 与原作者署名；扩展内品牌均为 Codeforces Analytics Next，无旧 `Pro Max` 名称、旧扩展 ID 或旧导出文件名。
- [ ] 商店素材尺寸正确：截图 1280×800、小宣传图 440×280、Edge 徽标 300×300、大宣传图 1400×560。
- [ ] Chrome 与 Edge 实机加载通过：页面内容列布局（与 `#pageContent` 等宽，卡片上下留白一致）、单页控件仪表盘（1.2.0 默认 8 个、1.3.0 默认 9 个，共 33 个控件）、8 项 KPI（逐项分色、桌面 2×4 放大网格）、控件库全部 33 个实时例图、编辑布局（拖拽/任意边缘与四角缩放/拖动吸附 1/3·1/2·2/3·整宽宽度与 160–640px（40px 一档）高度/隐藏为右上角 × 且编辑条只留左上拖拽把手/重置/拖动时布局保持紧凑不留逐渐增大的空白/缩小按保序重力向上补齐且不越过上方卡片/共享边界分隔条让同一侧所有接触卡片成组联动缩放）、四个周期成长控件（难度趋势可独立关闭平均/最高难度并记忆）、赛时能力与累计解题/轨迹、Rating 与表现时间轴悬浮、拆分的判定/速度/尝试次数/参赛类型/错误诊断控件、标签与弱点整数行滚动（滚轮保持可见条数）、手柄缩放可见条数/固定刻度/柱饼切换与 Other 图例明细、popup 与页头设置弹窗（语言/主题、自动保存与已打开页面即时重绘）、页头编辑布局（拖拽/大小/隐藏/重置）、旧设置迁移、单卡重绘保持滚动位置、本地缓存与增量刷新、占位/进度条、主题、中英文、扁平零圆角、离屏导出文件名 `Codeforces_Analytics_Next_<handle>.png`、popup 正常，无控制台错误。
- [ ] 首次上架后：记录 Chrome item ID、Edge product ID、商店 URL、审核日期与版本；更新 README 与 GitHub 仓库主页，并在后续发布时同步三个商店。

## 6. 上架后的更新

**`.github/workflows/release.yml` 不提交到 Chrome/Edge**：稳定 tag 只提交 AMO，RC tag 只创建 GitHub prerelease。Edge 的更新走手动触发的 `.github/workflows/edge-upload.yml`（逻辑在 `.github/scripts/edge-upload.mjs`）；Chrome 仍完全手工，接口说明见下。无论哪家商店，RC / 预发布包都不得上传；上传前确认 listing 当前没有待审核的提交，以免新上传把在审提交撤下。

### Chrome Web Store

- Chrome Web Store API v1 已标记废弃，并由 **API v2** 取代（v1 于 2026-10-15 停止支持）；v2 使用 **Google Cloud service account** 认证，而不是旧的 OAuth refresh token。
- 按官方 [Use the Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api) 与 [Service accounts](https://developer.chrome.com/docs/webstore/service-accounts) 在 Google Cloud 中启用 API、创建服务账号并完成授权（具体配置以官方页面为准）；需要记录 **publisher ID** 与商店 item ID（商店列表 URL 中的 32 位扩展 ID）。
- v2 的上传与发布接口为 [media.upload](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/media/upload) 与 [publishers.items.publish](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/publish)；典型流程是上传新的 zip，再调用 publish 提交审核。
- 若接入 GitHub Actions，把服务账号凭据放入 Secrets，不要把 JSON 密钥提交到仓库；先在本地/手动流程验证，再加入 tag 发布。

### Microsoft Edge Add-ons（已接入手动工作流）

当前仓库已配置好手动触发的 `edge-upload.yml`，推荐直接用它更新 Edge；只在明确要发新版本、且该稳定 tag 的 Release 资产已就绪时操作：

- 仓库 Secrets：`EDGE_API_KEY`、`EDGE_CLIENT_ID`、`EDGE_PRODUCT_ID`；仓库变量 `EDGE_UPLOAD` 必须为 `on`，否则脚本直接跳过（退出码 0）。`check` 输入是只读凭据探测，不受该开关限制。
- 在 Actions →「Edge 提交」→ Run workflow 填参数：留空 `tag` 取最新 Release 的 `cf-analytics-next-<version>.zip`（只接受稳定 `vX.Y.Z`，并校验包内 `manifest.json` 版本与 tag 一致）；或填 `zip_url` 指定安装包。`dry_run` 默认勾选，只校验包与凭据、不发请求；确认无误后取消 `dry_run` 再跑，默认只上传为草稿；勾选 `publish` 才会提交发布。已有草稿要在不上传的情况下重新发布，勾选 `publish_only` 并取消 `dry_run`（脚本会提醒草稿版本需与目标一致）。2026-12-22 实测：`check=true` 只读探测返回 HTTP 404（凭据有效，run `51027186992`）；`dry_run=true` 对最新 Release `v1.3.4` 下载安装包、校验 `manifest.version=1.3.4` 并停在 dry-run（run `51027992207`）。
- 本地等价命令：`EDGE_API_KEY=... EDGE_CLIENT_ID=... EDGE_PRODUCT_ID=... node .github/scripts/edge-upload.mjs --check`；提供 `EDGE_UPLOAD=on` 后可用 `<zip> --dry-run` 或 `<zip> --publish`。
- 注意：上传新包会把在审提交撤下且同版本号不能重传；Edge 后台的草稿状态与提交记录仍以 Partner Center 为准。
- 若要了解接口本身：在 [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview) 中启用 **Update REST API**（按页面提示启用 API key 体验），记录 **Client ID** 与 **API key**；在扩展的 **Extension overview** 页记录 **product ID**（GUID；本项目为 `0f44cef8-235b-4f1f-b8c7-04ad5a6da1e8`）。
- 更新 API 推荐使用 **v1.1**：请求头为 `Authorization: ApiKey $ApiKey` 与 `X-ClientID: $ClientID`；旧 v1 使用 OAuth access token（token 端点与 scope 见[官方文档](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api)）。
- API 根地址为 `https://api.addons.microsoftedge.microsoft.com`。主要端点：
  - 上传草稿包：`POST /v1/products/$productID/submissions/draft/package`，`Content-Type: application/zip`；成功返回 `202 Accepted` 与 `Location` 中的 operationID。
  - 查询上传：`GET /v1/products/$productID/submissions/draft/package/operations/$operationID`。
  - 发布草稿：`POST /v1/products/$productID/submissions`（按官方文档附带发布说明），返回 `202` 与 operationID。
  - 查询发布：`GET /v1/products/$productID/submissions/operations/$operationID`。
- Update API 不能创建新的 product，也不能修改商店 listing 文案；首次创建与后续文案调整仍在 Partner Center 完成。
- 与 Chrome 一样，Edge 更新版本不能低于该 listing 当前版本；如果接入 CI，需与 tag/`manifest.json` 版本保持一致，并避免在未准备好时让某个标签触发多个商店的冲突发布。

## 7. 参考

- [Publish in the Chrome Web Store](https://developer.chrome.com/docs/webstore/publish)
- [Register as a Chrome Web Store developer](https://developer.chrome.com/docs/webstore/register)
- [Use the Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api)
- [Chrome Web Store API v2 announcement](https://developer.chrome.com/blog/cws-api-v2)
- [Chrome Web Store service accounts](https://developer.chrome.com/docs/webstore/service-accounts)
- [Chrome Web Store API v2: publishers.items.publish](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/publish)
- [Publish a Microsoft Edge extension](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)
- [Using the Microsoft Edge Add-ons Update API](https://learn.microsoft.com/en-us/microsoft-edge/extensions/update/api/using-addons-api)
- [Partner Center for Microsoft Edge](https://partner.microsoft.com/dashboard/microsoftedge/overview)
- [AMO 发布指南](amo-release.md)
- [v1.2.0 发布说明](releases/v1.2.0.md) / [v1.2.0-rc.1 预发布说明](releases/v1.2.0-rc.1.md) / [v1.2.0-rc.2 预发布说明](releases/v1.2.0-rc.2.md) / [v1.2.0-rc.3 预发布说明](releases/v1.2.0-rc.3.md) / [v1.2.0-rc.4 预发布说明](releases/v1.2.0-rc.4.md)
- [v1.3.0 发布说明](releases/v1.3.0.md) / [v1.3.0-rc.1 预发布说明](releases/v1.3.0-rc.1.md) / [v1.3.0-rc.2 预发布说明](releases/v1.3.0-rc.2.md) / [v1.3.0-rc.3 预发布说明](releases/v1.3.0-rc.3.md) / [v1.3.0-rc.4 预发布说明](releases/v1.3.0-rc.4.md)
- [v1.1.0 发布说明](releases/v1.1.0.md) / [v1.1.0-rc.2 预发布说明](releases/v1.1.0-rc.2.md) / [v1.1.0-rc.1 预发布说明](releases/v1.1.0-rc.1.md)
- [v1.0.0 发布说明](releases/v1.0.0.md)
