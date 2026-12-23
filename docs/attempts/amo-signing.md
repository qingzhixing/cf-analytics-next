# AMO listed 提交与 SKIP_AMO_SUBMIT

> 日期：2026-12-19 起（2026-12-22 `1.3.4` 审核通过并公开）
> 涉及：`.github/workflows/release.yml`、`docs/amo-release.md`、仓库变量 `SKIP_AMO_SUBMIT`
> 结论：RC 永不提交 AMO；稳定 tag 自动 listed 提交，AMO 还有待审版本时用仓库变量跳过，等审核通过再手工补交。当前 `1.2.0` 与 `1.3.4` 均已上架。

## 现象

`v1.3.0`–`v1.3.4` 发布时都启用了 `SKIP_AMO_SUBMIT=true`，没有随 tag 自动向 AMO 提交新版本；AMO 上的 `1.2.0`（版本 `6888169`）于 2026-12-22T11:19:23Z 审核通过并公开；随后通过手动工作流补交 `1.3.4`（版本 `6906227`），于 2026-12-22T13:51:33Z 审核通过并公开。公开页 https://addons.mozilla.org/en-US/firefox/addon/codeforces-analytics-next/ （slug 是 `codeforces-analytics-next`，与 GUID 前缀 `cf-analytics-next` 不同，拿 `cf-analytics-next` 当 API 路径会 404）。

## 原因

- AMO 同一时刻只接受一个待审版本；前一个没审完就提交新版本会被拒或排队错乱。
- 为此 `release.yml` 加了仓库变量 `SKIP_AMO_SUBMIT`：为 `true` 时 `submit-amo` job 与隐私政策同步都跳过，只发 GitHub Release。该变量在 2026-12-20T12:41:39Z 设为 `true`，2026-12-22 审核通过后改回 `false`。

## 做法

1. AMO 上的 `1.2.0` 已于 2026-12-22 审核通过、公开上架，`SKIP_AMO_SUBMIT` 已设为 `false`。
2. 后续稳定 tag 发布会自动 listed 提交并返回已签名 xpi；`1.3.4` 已按 `docs/amo-release.md` 第 5 节通过手动工作流补交并审核通过（版本 `6906227`）。
3. 如果当时 AMO 又卡住，先发 GitHub Release、审核通过后再手工补交**对应的那个稳定版本**——不要为了补交重新打 tag（tag 不可移动）。
4. 首次 listed 已被跳过（`1.3.0`–`1.3.4`）；`1.3.4` 已补交，add-on 现已公开。后续再遇到同类情况，可在 AMO Developer Hub 用 New version，或触发 `.github/workflows/amo-submit.yml` 补交对应稳定 tag 的 GitHub Release 资产。

## 不要再试

- 不要在 RC tag 上提交 AMO：RC 不签名、不进商店，这是刻意的边界。
- 不要为了「让 AMO 有最新版」把 `SKIP_AMO_SUBMIT` 改回 `false` 后重推旧 tag：工作流不会对已推送的 tag 重跑，且版本会被判重复。
- AMO 密钥只放 GitHub Secrets，不进仓库、不进日志。
