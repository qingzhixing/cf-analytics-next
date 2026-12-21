# 发布线的 git 操作顺序

> 日期：2026-12-20 起多次验证
> 涉及：`.github/workflows/release.yml`、`manifest.json`、tag
> 结论：**先推 `main`，再推 tag**；tag 一旦产出过 Release 就不再移动。

## 现象

推送 tag 后工作流没有触发，或者触发的是旧版本的 `release.yml`（例如少了 e2e 步骤、少了 `SKIP_AMO_SUBMIT` 判断）。

## 原因

GitHub Actions 在 tag 指向的**那个提交**里读取工作流文件。如果 tag 指向的提交早于 `release.yml` 的修改，跑的就是旧的工作流定义。同理，tag 指向旧提交时打出来的包也不含最新代码。

## 做法

```bash
git status                     # 确认工作树干净
git push origin main           # 先让工作流与代码上 main
git tag -a v1.3.4 -m "v1.3.4"  # 稳定 tag 必须与 manifest.json 一致
git push origin v1.3.4
```

- 发 RC 同理：`git tag -a v1.4.0-rc.1`。
- 发布后核对：Release run 的 `build` 与 `publish` 都绿、三个资产（zip / SHA256SUMS /签名文件）齐全、`docs/releases/<tag>.md` 出现在 Release 正文里。
- 版本规则见 [../versioning.md](../versioning.md)。

## 不要再试

- 不要为了「修复」已经产出过资产的 tag 去删远端 tag 重打：已下载的 zip 与商店里的版本会对不上。递增版本号。
- 不要在一个提交里既改 `manifest.json` 版本又打旧版本的 tag：稳定 tag 与 manifest 不一致会被测试与工作流同时拦下。
