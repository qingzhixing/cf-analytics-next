# 版本与发布

> 状态：当前 `manifest.json` 为 `1.4.0`，最新稳定 tag `v1.4.0`（2026-12-27）；1.4.0 稳定发布触发 AMO listed 提交（版本 `6930346`，2026-12-27 提交待审核）。Microsoft Edge Add-ons 已于 2026-12-27 通过 `edge-upload` 提交 1.4.0 发布（待认证）；两家商店公开页暂仍为 `1.3.4`（AMO 版本 `6906227`）。Chrome Web Store 尚未提交。RC 只创建 GitHub prerelease，不提交任何商店；`SKIP_AMO_SUBMIT=false`。

## 1. 唯一版本源

`manifest.json` 的 `version` 是**唯一版本源**：扩展代码与文档里不再维护第二份版本号，`docs/` 里出现的历史版本号只是记录。

- 格式是 SemVer `MAJOR.MINOR.PATCH`（三个数字，商店与 AMO 都只接受这种形态）。
- `_locales/*/messages.json` 里的描述不写版本号，避免与清单不一致。

## 2. tag 形态

| tag | 何时用 | `manifest.json` | 产物 |
| --- | --- | --- | --- |
| `vX.Y.Z-rc.N` | 候选验证 | `X.Y.Z`（不带 `-rc`） | 只建 GitHub prerelease，不提交任何商店 |
| `vX.Y.Z` | 稳定发布 | `X.Y.Z` | GitHub Release（正式）+ 按 `SKIP_AMO_SUBMIT` 决定是否提交 AMO |

- 稳定 tag 必须与 `manifest.json` 完全一致；RC tag 的前缀版本必须与 `manifest.json` 一致。
- **已推送的 tag 不可移动、不可复用**。RC 发现问题就递增 `N`；要改代码就提交后再打新 RC。已经提交到 AMO 的版本更不可覆盖，只能递增版本号。
- 资产文件名用 tag 去掉前缀 `v`：`cf-analytics-next-1.3.4.zip`、`cf-analytics-next-1.3.0-rc.4.zip`。

## 3. 什么时候开哪个号

- **只修 Bug**：当前版本已发过稳定版 → 开下一个 PATCH 的 `-rc.1`（如 `1.3.4` → 修 Bug 后从 `1.3.5-rc.1` 起）；当前版本还没发稳定版 → 继续同一核心版本的 `-rc.N`。
- **新功能**：开新的 MINOR（`1.3.x` → `1.4.0-rc.1`），即使只改了一点点界面。
- **破坏性变更**：开 MAJOR，目前没有计划。
- 一次发布只承载一条叙事：把不相关的改动塞进同一个 tag 会让发布说明与回滚都变难。

## 4. 发布前清单

1. 版本改动：更新 `manifest.json` 的 `version`；若同时改商店可见文案，同步 `_locales/*/messages.json`、`store/listing-*.md`、`amo/metadata.json`。
2. 写发布说明 `docs/releases/<tag>.md`（稳定版必须写，RC 建议写）。
3. 跑门禁：`node --check …`、`node --test tests/*.test.mjs`、`node scripts/e2e-gallery.mjs`、`npx --yes web-ext lint --source-dir .`、`git diff --check`。
4. 界面有变化就重拍商店素材（见 [store/README.md](../store/README.md)）。
5. 更新 [TODO.md](../TODO.md) 的已完成记录。

## 5. 发布操作

```bash
git add -A && git commit -m "release: v1.3.4"   # 或 "chore: 准备 v1.3.4-rc.1"
git push origin main                             # 工作流文件必须先上 main，tag 才能触发
git tag -a v1.3.4 -m "v1.3.4"
git push origin v1.3.4
```

- 推送 tag 后看 `.github/workflows/release.yml` 的运行：`build`（测试 + e2e + 打包）→ `publish`（GitHub Release）；稳定版另有 `submit-amo`，仓库变量 `SKIP_AMO_SUBMIT=true` 时跳过。
- RC 也能跑同一工作流，但 `submit-amo` 与隐私政策同步被条件跳过。详见 [amo-release.md](amo-release.md)。
- tag 推送失败或打错（指向了旧提交）时：删除远端 tag 后重打**同一个** tag 是允许的，前提是它从未成功发布过资产；已经产出过 Release 的 tag 一律递增版本号重来。
- 详细操作与历史坑见 [attempts/release-and-git.md](attempts/release-and-git.md)。

## 6. 商店提交时机

- **Chrome Web Store / Microsoft Edge**：不在 `release.yml` 中，首次上架必须在各后台手工创建 listing（两家 API 只能更新已存在的 listing），操作见 [../EDGE-STORE.md](../EDGE-STORE.md) 与 [chrome-edge-release.md](chrome-edge-release.md)。只提交稳定版本，RC 资产永不用于上架。
- **Firefox AMO**：稳定 tag 触发自动 listed 提交；AMO 仍有待审版本时用 `SKIP_AMO_SUBMIT=true` 先发 GitHub Release，等审核通过后再按 [amo-release.md](amo-release.md) 第 5 节补交（不要重新打 tag）。当前 AMO 为 `1.3.4`（版本 `6906227`）。
- 三个商店上架后都应回填 [../EDGE-STORE.md](../EDGE-STORE.md) 的上架记录表。
