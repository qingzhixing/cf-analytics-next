# 无头浏览器在 CI 容器里跑 e2e

> 日期：2026-12-21（提交 2319277 "test(e2e) 让无头浏览器在 CI 容器里稳定启动"）
> 涉及：`scripts/e2e-gallery.mjs`、`.github/workflows/tests.yml`、`release.yml`
> 结论：容器里必须传 `--no-sandbox`，并且至少一个固定的 `--window-size`。

## 现象

本地 `node scripts/e2e-gallery.mjs` 通过，CI 里却报 `browser exited before DevTools became available`。

## 原因

- 容器默认以 root 运行，Chromium 的沙箱初始化失败会直接退出，于是拿不到 DevTools 端口。
- 另有少量环境需要显式窗口尺寸，否则某些布局断言拿到的 `clientWidth` 为 0。

## 做法

```bash
E2E_CHROME_ARGS=--no-sandbox node scripts/e2e-gallery.mjs
```

- `CHROME_PATH` 指定浏览器可执行文件；没有安装浏览器时脚本以退出码 2 结束，CI 据此跳过而不是报失败。
- 脚本零依赖，自己走 CDP：`Emulation.setDeviceMetricsOverride` 固定视口、`Browser.setDownloadBehavior` 接下载。
- 想「边调试边截图」时，用 `scripts/store-shots/chrome-store.mjs --keep` 起一个带远程调试端口的 Chrome，再在另一个进程里连上去操作（商店素材就是这么截的）。

## 不要再试

- 不要用 `--headless=new` 之类的参数组合去赌兼容性，脚本已按两者都支持的方式连接。
- 不要在没有浏览器就静默通过：退出码 2 让 CI 显式显示「跳过」。
