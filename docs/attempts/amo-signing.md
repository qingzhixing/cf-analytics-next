# AMO listed 提交与 SKIP_AMO_SUBMIT

> 日期：2026-12-19 起
> 涉及：`.github/workflows/release.yml`、`docs/amo-release.md`、仓库变量 `SKIP_AMO_SUBMIT`
> 结论：RC 永不提交 AMO；稳定 tag 自动 listed 提交，AMO 还有待审版本时用仓库变量跳过，等审核通过再手工补交。

## 现象

`v1.3.0` 及之后的稳定版都没有向 AMO 提交新版本，AMO 上仍是 2026-12-19 提交的 `1.2.0`（版本 `6888169`）。

## 原因

- AMO 同一时刻只接受一个待审版本；前一个没审完就提交新版本会被拒或排队错乱。
- 为此 `release.yml` 加了仓库变量 `SKIP_AMO_SUBMIT`：为 `true` 时 `submit-amo` job 与隐私政策同步都跳过，只发 GitHub Release。当前该变量为 `true`（2026-12-20T12:41:39Z 设置）。

## 做法

1. 待 AMO 上的 `1.2.0` 审核通过、公开上架后，把 `SKIP_AMO_SUBMIT` 设为 `false`。
2. 下次稳定 tag 发布会自动 listed 提交并返回已签名 xpi。
3. 如果当时 AMO 又卡住，先发 GitHub Release、审核通过后再手工补交**对应的那个稳定版本**——不要为了补交重新打 tag（tag 不可移动）。
4. 首次 listed 被跳过的情况：add-on 尚未公开上架时自动提交会跳过，需要人工在 Developer Hub 走首次提交。

## 不要再试

- 不要在 RC tag 上提交 AMO：RC 不签名、不进商店，这是刻意的边界。
- 不要为了「让 AMO 有最新版」把 `SKIP_AMO_SUBMIT` 改回 `false` 后重推旧 tag：工作流不会对已推送的 tag 重跑，且版本会被判重复。
- AMO 密钥只放 GitHub Secrets，不进仓库、不进日志。
