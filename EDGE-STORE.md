# Store Submission — Codeforces Analytics Next

> Last Updated: 2026-12-27（v1.4.0 已发布为 GitHub Release；Microsoft Edge Add-ons 已通过 edge-upload 提交 1.4.0 待认证，AMO listed 1.4.0 已提交待审核；Chrome Web Store 待手工首次提交）

本文件是 Chrome Web Store 与 Microsoft Edge Add-ons 的**提交操作手册**：步骤、验收清单、审核备注与历史记录。
**可以直接复制的商店文案与素材**在 [`store/`](store/README.md)：英文 [`store/listing-en.md`](store/listing-en.md)、中文 [`store/listing-zh.md`](store/listing-zh.md)、图片：英文 listing 用 [`store/en/`](store/en) 的截图，中文 listing 用 [`store/assets/`](store/assets) 的截图（logo 与宣传图两语言共用）。分步操作与后续自动更新 API 见 [docs/chrome-edge-release.md](docs/chrome-edge-release.md)；Firefox AMO 见 [docs/amo-release.md](docs/amo-release.md)。

## 0. 提交包与版本

| 项目 | 值 |
|---|---|
| 提交版本 | **1.4.0**（`manifest.json` 是唯一版本源） |
| 提交包 | GitHub Release 资产 `cf-analytics-next-1.4.0.zip`（不要上传 `-source.zip`、`SHA256SUMS.txt` 或 AMO 的 XPI） |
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

## 1. 素材

| 素材 | 尺寸 | Chrome | Edge | 文件 |
|---|---|---|---|---|
| 商店图标 | 128×128 PNG | 必填 | 必填 | `icons/icon.png` |
| Edge 方形 logo | 300×300 PNG | — | 推荐 | `store/assets/logo-edge-300x300.png` |
| 截图 1 仪表盘 | 1280×800 PNG | 必填（≥1 张） | 必填（≤6 张） | `store/en/screenshot-1-dashboard-1280x800.png`（英文）/ `store/assets/screenshot-1-dashboard-1280x800.png`（中文） |
| 截图 2 控件库 | 1280×800 PNG | 推荐 | 推荐 | `store/en/screenshot-2-library-1280x800.png`（英文）/ `store/assets/screenshot-2-library-1280x800.png`（中文） |
| 截图 3 学习数据导出 | 1280×800 PNG | 推荐 | 推荐 | `store/en/screenshot-3-data-export-1280x800.png`（英文）/ `store/assets/screenshot-3-data-export-1280x800.png`（中文） |
| 截图 4 深色主题 | 1280×800 PNG | 推荐 | 推荐 | `store/en/screenshot-4-dark-1280x800.png`（英文）/ `store/assets/screenshot-4-dark-1280x800.png`（中文） |
| 小宣传图 | 440×280 PNG | 推荐 | Small promotional tile | `store/assets/promo-small-440x280.png` |
| 大宣传图 | 1400×560 PNG | 可选 | Large promotional tile（可选） | `store/assets/promo-large-1400x560.png` |

- 全部素材由 `scripts/store-shots/` 生成（零依赖，Chrome + CDP），中文界面写 `store/assets`、英文界面写 `store/en`；重拍步骤见 [store/README.md](store/README.md)。
- 英文 listing 的 4 张截图用 `store/en/`，中文 listing 用 `store/assets/`；`logo-edge-300x300.png`、`promo-small-440x280.png`、`promo-large-1400x560.png` 两语言共用（在 `store/assets/`）。
- 截图是当前 1.4.0 的真实界面（2026-12-27 重拍）：页头四按钮（编辑布局 / 设置 / 分享 / 导出数据）、8 张分色 KPI、默认 9 控件布局、控件库 33 个实时例图、Markdown 报告弹窗、深色主题。**改动页头、KPI 或默认布局后必须重拍再提交。**
- 上传顺序按上表：第一张是商店列表主图。
- 图标与截图不得出现 Codeforces 官方徽标或品牌配色。

## 2. 文案与权限

- 名称、简短描述（Chrome ≤132 字符）、详细描述、权限说明、数据使用披露、审核备注：见 [store/listing-en.md](store/listing-en.md) 与 [store/listing-zh.md](store/listing-zh.md)，逐项复制。
- 唯一权限是 `storage`（保存界面偏好，键 `cf_analytics_settings`）；内容脚本只匹配 `*://codeforces.com/profile/*`，没有 `host_permissions`、没有后台脚本。
- 远程代码选 **No**（ECharts 5.4.2 与 html2canvas 1.4.1 已随包内置）。
- 数据使用：不收集任何数据、不向设备外传输（三个 Limited Use 合规项全部勾选）。
- 隐私政策 URL：https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md —— 提交前确认可匿名访问，且与当前代码一致（`storage` 权限、无 `host_permissions`、四个公开 API、`storage.local` 键 `cf_analytics_settings`、IndexedDB 两个 object store）。

## 3. Microsoft Edge Add-ons（先做这一步）

1. Partner Center → Microsoft Edge 程序 → 更新现有 listing，上传 `cf-analytics-next-1.4.0.zip`（或运行 Edge 提交工作流）并等待包校验通过。
2. **Availability**：Public / Free / 所有市场。
3. **Properties**：分类 Developer tools（备选 Productivity）、支持邮箱 `qzsqqmail@qq.com`、支持 URL、主页、隐私政策 URL。
4. **Privacy**：单一用途、权限说明、远程代码与数据使用按 [store/listing-en.md](store/listing-en.md) 的 "Permissions" / "Data usage" 填写。
5. **Store listings**：English 与简体中文各建一份，文案按 [store/listing-en.md](store/listing-en.md) / [store/listing-zh.md](store/listing-zh.md)，图标、tile 与截图按第 1 节；英文 listing 的截图用 `store/en/`，中文用 `store/assets/`；logo 与宣传图可用 Duplicate，截图不要复制到另一语言。
6. **Notes for certification**：整段粘贴下面这段，并附上 `qzsqqmail@qq.com`。
7. 提交认证；通过后复制 Edge listing URL，回填 [README.md](README.md) 与 GitHub 仓库主页。

### 审核备注（Notes for certification，整段复制）

```text
Codeforces Analytics Next adds an analytics dashboard to Codeforces profile pages.

To test: open https://codeforces.com/profile/tourist in a normal desktop browser (no login, no account needed). The dashboard renders below the profile content and loads public data from the official Codeforces API. An extension installation is required for the dashboard to appear.

What to look for:
1. A single-page widget dashboard (33 widgets, 9 shown by default) with an 8-card KPI header.
2. Edit layout: drag widgets to rearrange (other cards stay still while dragging with a translucent snapshot at the origin; the layout packs once on drop, then ordered gravity fills upward gaps without crossing cards above), resize from any edge or corner or along shared boundaries as a linked group (width snaps to 1/3, 1/2, 2/3 or full and height to 160–640px in 40px steps, with no preset buttons), hide widgets with the top-right × button (the edit bar keeps only the drag handle and the hide button, with no shared frame), add from the Controls widget library (live previews for all 33 widgets), reset to default; tags and weakness horizontal bars scroll by whole rows and their slider handles resize the visible rows.
3. The Problem Rating Trend widget has Series buttons and a clickable legend that hide/show the average and max rating lines; the choice persists.
4. The Settings dialog (page header) and the toolbar popup set language (English/Simplified Chinese) and theme (Auto/Light/Dark); changes save immediately and the open page redraws.
5. Share exports the current layout as a high-resolution PNG; Export data opens a Markdown study report with date ranges.
6. Click a period in a trend chart for a drill-down drawer; hover the Rating & Performance timeline for session details.

Notes: no remote code (all libraries are bundled), no data collection (public API data is cached locally in the page's IndexedDB), no background script, only the content script on *://codeforces.com/profile/* with the storage permission for UI preferences. Privacy policy: https://github.com/qingzhixing/cf-analytics-next/blob/main/privacy-policy.md Support: qzsqqmail@qq.com / https://github.com/qingzhixing/cf-analytics-next/issues . If automated review is blocked by Cloudflare, please open the page with a regular desktop browser.
```

## 4. Chrome Web Store（Edge 通过后再做）

1. Developer Dashboard → **New item**，上传 `cf-analytics-next-1.4.0.zip`。
2. Store listing：名称、简短描述用 [store/listing-en.md](store/listing-en.md) 的 Chrome 精简版（≤132 字符）、详细描述用同文件 Detailed description、分类 Developer Tools、语言 English（需要中文再添加 zh-CN）。
3. Privacy practices：单一用途、权限说明、远程代码、数据使用与隐私政策 URL 按 [store/listing-en.md](store/listing-en.md) 填写。
4. Distribution：Public / Free / 所有地区。
5. 提交审核；通过后补回 Chrome listing URL。

## 5. 上架后的记录（回填此处）

| 商店 | 状态 | Item / Product ID | Listing URL | 提交日期 | 通过日期 | 版本 |
|---|---|---|---|---|---|---|
| Microsoft Edge Add-ons | ✅ 已上架 1.3.4（2026-12-22 审核通过）；1.4.0 已通过 [edge-upload run 51976720405](https://github.com/qingzhixing/cf-analytics-next/actions/runs/51976720405) 提交发布，待认证 | Product ID `0f44cef8-235b-4f1f-b8c7-04ad5a6da1e8`；Store ID `0RDCKF7GG18R`；CRX ID `kblliidhgjobfhaaojhkbfhmdinllcnj` | [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/kblliidhgjobfhaaojhkbfhmdinllcnj) | 2026-12-27（1.4.0 提交） | 2026-12-22（1.3.4） | 1.4.0 审核中 |
| Chrome Web Store | ⬜ 未提交（待上传 `cf-analytics-next-1.4.0.zip`） | | | | | 1.4.0 |

## 6. 版本历史

| 版本 | 日期 | 变更 | 状态 |
|---|---|---|---|
| 1.3.4 | 2026-12-22 | 修复商店包校验：`short_name` 改为本地化键，解析为 `CF Analytics`（≤12 字符）；Chrome Web Store 与 Edge Add-ons 首次上架目标版本，行为与 1.3.3 一致 | ✅ 已发布（GitHub Release，run 50961875613；`cf-analytics-next-1.3.4.zip` 502,763 字节，SHA-256 `8c91fe1a…31e2`；Edge 已上架（2026-12-22），Chrome 待提交） |
|---|---|---|---|
| 1.3.3 | 2026-12-21 | 内部重构（坐标轴助手、设置/导出/控件库/图表生命周期模块拆分）、Codeforces API 限流退避与 2 分钟本地档案 TTL、控件库弹窗无障碍与键盘焦点环、图表生命周期作用域清理修复；用户可见行为与 1.3.2 一致 | ✅ 已发布（GitHub Release，run 50796374562；商店待提交） |
| 1.3.2 | 2026-12-21 | 散点图横轴等距刻度、每刻度竖线、单一单位 | 仅 GitHub Release，未提交商店 |
| 1.3.1 / 1.3.0 | 2026-12-21 / 2026-12-20 | 散点图横轴自适应单位 / 单页控件仪表盘、扁平 UI、KPI 2×4、学习数据导出 | 仅 GitHub Release，未提交商店 |
| 1.2.0 及更早 | — | 仅 AMO 与 GitHub Release | 未提交商店 |

## 7. 已知情况与注意事项

- 上游 **Codeforces Analytics (Pro Max)** 曾以相近名称在 Chrome Web Store 上架，本 fork 是独立条目：名称固定为 `Codeforces Analytics Next`，描述末尾已写明独立 fork、原作者、上游仓库与无隶属声明，审核若询问来源可直接引用该段。
- 商店素材尺寸以提交当天后台显示为准，若后台规格变更，以页面要求为准。
- 首次提交（两个商店）都必须手工创建，Chrome Web Store API v2 / Edge Update API 只能更新已存在的 listing。
- Edge 后续版本可用 Actions 里的「Edge 提交」工作流（`.github/workflows/edge-upload.yml`）手动上传草稿并发布，见 [docs/chrome-edge-release.md](docs/chrome-edge-release.md) 第 6 节；它不会自动随 tag 触发，仓库变量 `EDGE_UPLOAD` 必须为 `on`。
