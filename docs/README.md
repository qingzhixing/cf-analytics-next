# 文档索引

面向维护者与 agent 的文档地图。日常入口是仓库根的 [AGENTS.md](../AGENTS.md)。

## 指南（怎么做事）

| 文档 | 何时读 |
| --- | --- |
| [versioning.md](versioning.md) | 改版本号、开 RC、打稳定 tag、决定是否提交商店 |
| [amo-release.md](amo-release.md) | Firefox AMO 签名、listed 提交、隐私政策同步、`SKIP_AMO_SUBMIT` |
| [chrome-edge-release.md](chrome-edge-release.md) | Chrome Web Store 与 Microsoft Edge Add-ons 的首次上架与后续更新（含 Edge 手动上传工作流） |
| [firefox-adaptation.md](firefox-adaptation.md) | Firefox 140+ 兼容细节、html2canvas 补丁、独立扩展 ID |
| [../store/README.md](../store/README.md) | 商店文案与素材：listing、截图与宣传图的生成方式 |
| [../EDGE-STORE.md](../EDGE-STORE.md) | 提交当天照着做的操作手册（含审核备注整段） |

## 踩坑笔记（`attempts/`）

| 文档 | 教训摘要 |
| --- | --- |
| [attempts/release-and-git.md](attempts/release-and-git.md) | 发布线的 git 操作顺序：先推代码与 workflow，再推 tag；tag 不可移动 |
| [attempts/browser-e2e-in-ci.md](attempts/browser-e2e-in-ci.md) | 无头 Chrome 在 CI 容器里的启动参数与 CDP 直连 |
| [attempts/store-assets.md](attempts/store-assets.md) | 商店素材必须由脚本在当前版本界面上截取，尺寸是硬约束 |
| [attempts/content-refactor.md](attempts/content-refactor.md) | `content.js` 渐进拆分的顺序、契约与踩过的坑 |
| [attempts/amo-signing.md](attempts/amo-signing.md) | AMO listed 提交、`SKIP_AMO_SUBMIT` 与「add-on 尚未公开上架」 |
| [TEMPLATE.md](attempts/TEMPLATE.md) | 新踩坑笔记的模板 |

## 设计与计划（`superpowers/`）

- [specs/](superpowers/specs/) — 每项功能或结构改动的设计契约，最新一篇是 [2026-12-25-gridstack-layout.md](superpowers/specs/2026-12-25-gridstack-layout.md)（GridStack 6 列自由网格布局）；此前是 [2026-12-21-content-refactor-contract.md](superpowers/specs/2026-12-21-content-refactor-contract.md)（`content.js` 拆分契约，含已完成的 Phase 1–6 与剩余边界）。
- [plans/](superpowers/plans/) — 与 specs 配套的实施计划，按日期命名。

## 发布说明（`releases/`）

`vX.Y.Z.md`（稳定版，发布工作流直接用作 Release 正文）与 `vX.Y.Z-rc.N.md`（预发布候选）。最新稳定版见 [releases/v1.4.0.md](releases/v1.4.0.md)，上一稳定版见 [releases/v1.3.4.md](releases/v1.3.4.md)，历史候选见 [releases/v1.4.0-rc.7.md](releases/v1.4.0-rc.7.md)。

## 其余

- [../TODO.md](../TODO.md) — 待办与已完成记录。
- [../privacy-policy.md](../privacy-policy.md) — 三个商店共用的隐私政策。
- [vendor/](vendor/) — 第三方补丁（html2canvas 的 Firefox 修复）。
