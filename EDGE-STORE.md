# Store Submission — Codeforces Analytics Next

> Last Updated: 2026-12-21（目标版本 v1.3.3；优先 Microsoft Edge Add-ons，其后 Chrome Web Store）

本文件是 **Chrome Web Store 与 Microsoft Edge Add-ons 的唯一商店元数据事实源**：所有需要粘贴到开发者后台的字段、素材清单、权限说明、隐私披露与版本历史都集中在这里，提交时逐项复制即可。
分步操作、一次注册、后续自动更新 API 见 [docs/chrome-edge-release.md](docs/chrome-edge-release.md)；Firefox AMO 见 [docs/amo-release.md](docs/amo-release.md)。

> 说明：技能的默认文件名是 `CHROMEWEBSTORE.md`；本仓库已有一个名字相近的上游说明文件，为避免混淆，本文件命名为 `EDGE-STORE.md`，内容同时覆盖两个商店。

## 0. 提交包与版本

| 项目 | 值 |
|---|---|
| 提交版本 | **1.3.3**（`manifest.json` 是唯一版本源） |
| 提交包 | GitHub Release 资产 `cf-analytics-next-1.3.3.zip`（不要上传 `-source.zip`、`SHA256SUMS.txt` 或 AMO 的 XPI） |
| 包内容 | 仅 `manifest.json`、`content.js`、`popup.html`、`popup.js`、`src/`、`lib/`、`icons/`、`_locales/` |
| Manifest 版本 | 3（MV3） |
| 压缩包大小 | 约 0.5 MB，无 npm 依赖、无构建步骤、无后台 service worker |
| 两个商店是否共用 | 是，Chrome 与 Edge 共用同一份 zip，版本线必须一致 |

本地复现同一个包（不触碰任何商店）：

```bash
VERSION=$(node -p "require('./manifest.json').version")
rm -rf dist && mkdir -p dist/extension
cp -R manifest.json content.js popup.html popup.js src lib icons _locales dist/extension/
(cd dist/extension && zip -qr -X "../cf-analytics-next-$VERSION.zip" .)
unzip -l "dist/cf-analytics-next-$VERSION.zip"
```

## 1. 文本次（可直接复制）

| 字段 | 英文 | 简体中文 | 来源 |
|---|---|---|---|
| 名称 | Codeforces Analytics Next | Codeforces Analytics Next | `amo/metadata.json` → `name` |
| 简短描述 | Flat, colorful Codeforces analytics with a customizable single-page widget dashboard (33 widgets, 9 by default), KPI header, local cache, dark mode, high-resolution image export, and Markdown study data export. | 平面彩色风格 Codeforces 数据分析：KPI 顶栏、可自定义单页控件仪表盘（33 个控件，默认 9 个）、本地缓存、暗色模式、高清长图导出与 Markdown 学习数据导出。 | `summary.en-US` / `summary.zh-CN` |
| 详细描述 | 见 `amo/metadata.json` → `description.en-US`（含独立 fork 与原作者署名声明） | 见 `amo/metadata.json` → `description.zh-CN` | `description` |
| 分类 | Developer Tools（备选 Productivity） | 同左 | — |
| 主要语言 | English（可另建 zh-CN listing） | 简体中文 | — |
| 隐私政策 URL | https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md | 同左 | — |
| 支持邮箱 | qzsqqmail@qq.com | 同左 | — |
| 支持链接 | https://github.com/qingzhixing/cf-analytics-next/issues | 同左 | — |
| 主页 | https://github.com/qingzhixing/cf-analytics-next | 同左 | — |
| 许可证 | MIT（保留 Wentao Tong 原始版权与 qingzhixing fork 版权） | 同左 | `LICENSE` |
| 关键词（如后台支持） | Codeforces, competitive programming, analytics, ECharts, profile | 同左 | — |

字数限制提醒：Chrome 简短描述上限 132 字符，上面英文 summary 约 230 字符，**超过上限**，提交时改用第 1.1 节的两条精简版；Edge 简短描述上限约 300 字符，可直接用上面的原文。

### 1.1 Chrome 专用精简文案（≤132 字符）

- 英文（122 字符）：`Turn your Codeforces profile into a flat colorful analytics dashboard: 33 widgets, KPI header, dark mode, and one-click PNG export.`
- 中文（约 60 字符）：`把 Codeforces 个人主页变成平面彩色数据分析面板：33 个控件、KPI 顶栏、暗色模式与一键高清导出。`

详细描述建议顺序（商店会剥掉 Markdown）：一句话功能 → 主要功能逐行 → 使用步骤 → 隐私与权限 → 支持方式 → 当前版本号。`amo/metadata.json` 的 description 已包含全部要点，可直接粘贴，不需改写。

## 2. 图形素材

| 素材 | 尺寸 | Chrome | Edge | 文件 | 状态 |
|---|---|---|---|---|---|
| 商店图标 | 128×128 PNG | 必填 | 必填（logo 也可用 300×300） | `icons/icon.png` | ✅ 就绪 |
| 徽标 1:1 | 300×300 PNG | 可并入图标 | Small tile 之外单独上传 | `assets/store/logo-300x300.png` | ✅ 就绪 |
| 截图 1 | 1280×800 PNG | 必填（至少 1 张） | 必填（最多 6 张，须 640×480 或 1280×800） | `assets/screenshot.png` | 🟡 需重拍（见 2.1） |
| 截图 2–4 | 1280×800 PNG | 推荐 | 推荐 | 待拍 | ⬜ 未创建 |
| 小宣传图 | 440×280 PNG | 推荐 | Small promotional tile（尺寸必须 440×280） | `assets/store/promo-small-440x280.png` | ✅ 就绪 |
| 大宣传图 | 1400×560 PNG | 可选 | Large promotional tile（可选，提交则必须 1400×560） | `assets/banner.png` | ✅ 就绪 |

### 2.1 截图计划（1280×800，浅色 + 深色各一）

现有 `assets/screenshot.png` 是 2026-12-17 生成的旧界面：页头只有 Settings / Share / 中文 三个按钮，没有 KPI 顶栏、没有 Edit layout 与 Export data，控件标题仍用 `Problem Ratings`。当前 1.3.3 界面如下，需重拍：

1. **仪表盘全景**：页头标题 + Edit layout / Settings / Share / Export data + 8 项 KPI（2×4 分色网格）+ 前两行控件。
2. **控件库**：Controls 弹窗的多列实时例图网格（体现 33 个控件）。
3. **学习数据导出**：Markdown 报告弹窗的预览与日期范围（体现独有能力）。
4. **深色主题 + 中文界面**：同一仪表盘切换后，证明主题与本地化。

拍法：加载 `dist/extension` 打开 `https://codeforces.com/profile/tourist`，浏览器窗口设为 1280×800 后截取；或先在 `dev/widget-gallery.html` 调整好布局再截（该页不含页头按钮，截图 1 建议用真实页面）。

## 3. 权限与隐私（两个商店都要填）

| 权限 | 类型 | 说明（英文，可直接粘贴） |
|---|---|---|
| `storage` | permissions | Stores the user's interface preferences (language, theme, widget layout, rating-series visibility) under `cf_analytics_settings` in extension local storage. Settings never leave the device; `storage.sync` is not used. |
| `*://codeforces.com/profile/*` | content script matches（无 `host_permissions`） | The dashboard is injected only on Codeforces profile pages so it can read the handle in the URL and request that handle's public data from the official Codeforces API. |

**单一用途（Single purpose）**：`Shows a customizable analytics dashboard built from a Codeforces user's public profile data on their Codeforces profile page.`

**远程代码**：不加载、不执行任何远程代码，选中 "No, I am not using remote code"（ECharts 与 html2canvas 已随包内置）。

**数据使用披露**：不收集任何用户数据。逐项回答：

| 数据类型 | 是否收集 | 是否传输到设备外 |
|---|---|---|
| 个人身份信息 | 否 | 否 |
| 健康信息 / 财务信息 | 否 | 否 |
| 认证信息 | 否 | 否 |
| 个人通信 | 否 | 否 |
| 位置 | 否 | 否 |
| 网页浏览历史 | 否 | 否 |
| 用户活动 | 否 | 否 |
| 网站内容 | 否 | 否 |

（扩展只请求 Codeforces 公开 API 的 `user.status`、`user.rating`、`problemset.problems`、`contest.list?gym=false`，数据仅在本地 IndexedDB `cf-analytics-next-cache` 缓存，不上传、不同步。三个 Limited Use 合规项全部勾选。）

**隐私政策一致性**：`privacy-policy.md`（Last updated 2026-12-20）已声明 `storage` 权限、无 `host_permissions`、仅匹配 `*://codeforces.com/profile/*`、四个公开 API、`storage.local` 键 `cf_analytics_settings`、IndexedDB 两个 object store，与 1.3.3 代码一致，提交前确认 URL 可匿名访问。

## 4. Microsoft Edge Add-ons（先做这一步）

1. Partner Center → Microsoft Edge 程序 → **New extension**，上传 `cf-analytics-next-1.3.3.zip` 等待包校验通过。
2. **Availability**：Public / Free / 所有市场。
3. **Properties**：分类 Developer tools（备选 Productivity）、支持邮箱、支持 URL、主页、隐私政策 URL。
4. **Privacy**：单一用途、权限说明、远程代码与数据使用三项按第 3 节填写。
5. **Store listings**：English 与简体中文各建一份，名称/简短描述/详细描述按第 1 节，图标、tile 与截图按第 2 节；可用 Duplicate 把素材复制到另一语言。
6. **Notes for certification**：见第 5 节，整段粘贴，并附上 `qzsqqmail@qq.com`。
7. 提交认证；通过后复制 Edge listing URL，回填 `README.md` 与 GitHub 仓库主页。

## 5. 审核备注（Notes for certification，整段复制）

```text
Codeforces Analytics Next adds an analytics dashboard to Codeforces profile pages.

To test: open https://codeforces.com/profile/tourist in a normal desktop browser (no login, no account needed). The dashboard renders below the profile content and loads public data from the official Codeforces API. An extension installation is required for the dashboard to appear.

What to look for:
1. A single-page widget dashboard (33 widgets, 9 shown by default) with an 8-card KPI header.
2. Edit layout: drag widgets, change width, hide widgets, add from the Controls widget library (live previews for all 33 widgets), reset to default. Cards in one row stay equal height.
3. The Problem Rating Trend widget has Series buttons and a clickable legend that hide/show the average and max rating lines; the choice persists.
4. The Settings dialog (page header) and the toolbar popup set language (English/Simplified Chinese) and theme (Auto/Light/Dark); changes save immediately and the open page redraws.
5. Share exports the current layout as a high-resolution PNG; Export data opens a Markdown study report with date ranges.
6. Click a period in a trend chart for a drill-down drawer; hover the Rating & Performance timeline for session details.

Notes: no remote code (all libraries are bundled), no data collection (public API data is cached locally in the page's IndexedDB), no background script, only the content script on *://codeforces.com/profile/* with the storage permission for UI preferences. Privacy policy: https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md Support: qzsqqmail@qq.com / https://github.com/qingzhixing/cf-analytics-next/issues . If automated review is blocked by Cloudflare, please open the page with a regular desktop browser.
```

## 6. Chrome Web Store（Edge 通过后再做）

1. Developer Dashboard → **New item**，上传同一个 `cf-analytics-next-1.3.3.zip`。
2. Store listing：名称、简短描述用第 1.1 节精简版（≤132 字符）、详细描述用 `description.en-US`、分类 Developer Tools、语言 English（需要中文再添加 zh-CN）。
3. Privacy practices：单一用途、权限说明、远程代码、数据使用与隐私政策 URL 按第 3 节填写。
4. Distribution：Public / Free / 所有地区。
5. 提交审核；通过后补回 Chrome listing URL。

## 7. 上架后的记录（回填此处）

| 商店 | 状态 | Item / Product ID | Listing URL | 提交日期 | 通过日期 | 版本 |
|---|---|---|---|---|---|---|
| Microsoft Edge Add-ons | ⬜ 未提交 | | | | | 1.3.3 |
| Chrome Web Store | ⬜ 未提交 | | | | | 1.3.3 |

## 8. 版本历史

| 版本 | 日期 | 变更 | 状态 |
|---|---|---|---|
| 1.3.3 | 2026-12-21 | 内部重构（坐标轴助手、设置/导出/控件库/图表生命周期模块拆分）、Codeforces API 限流退避与 2 分钟本地档案 TTL、控件库弹窗对话框与键盘无障碍、图表生命周期作用域清理修复；用户可见行为与 1.3.2 一致 | ✅ 已发布（GitHub Release，run 50796374562；商店待提交） |
| 1.3.2 | 2026-12-21 | 散点图横轴等距刻度、每刻度竖线、单一单位（仅 GitHub Release，未提交商店） | 未提交 |
| 1.3.1 / 1.3.0 | 2026-12-21 / 2026-12-20 | 散点图横轴自适应单位 / 单页控件仪表盘、扁平 UI、KPI 2×4、学习数据导出（仅 GitHub Release） | 未提交 |
| 1.2.0 及更早 | — | 仅 AMO 与 GitHub Release | 未提交 |

## 9. 已知情况与注意事项

- 上游 **Codeforces Analytics (Pro Max)** 曾以相近名称在 Chrome Web Store 上架，本 fork 是独立条目：名称固定为 `Codeforces Analytics Next`，描述末尾已写明独立 fork、原作者、上游仓库与无隶属声明，审核若询问来源可直接引用该段。
- 图标与截图不得出现 Codeforces 官方徽标或品牌配色，避免商标争议；当前图标为自有设计。
- 商店素材尺寸以提交当天后台显示为准，若后台规格变更，以页面要求为准。
- 首次提交（两个商店）都必须手工创建，Chrome v2 / Edge Update API 只能更新已存在的 listing。
