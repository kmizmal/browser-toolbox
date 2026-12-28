# 二维码生成选项 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 打开页面即可用本站 HTTPS 根地址生成二维码，按需调整 PNG 尺寸、纠错、边距和前后景色。

**Architecture:** 核心校验选项、编码与绘制；控制器隔离生成和识别。页面只管理输入、警告与结果失效。

**Tech Stack:** 现有 Vue、zxing-wasm、浏览器 Canvas、Node 测试及两种项目构建。

**Spec:** 用户已选择直接实现常用五项，不再逐步确认。以下约束和两项验收即规格，不另写设计文档。

## Global Constraints

- 沿用 Web/browser-toolbox 当前主目录，不建 worktree，不暂存、提交、推送或部署；不改配置、依赖、条码或识别逻辑。
- 仅 QRCode 使用 `size` 整数 128–2048 px（512）、`ecLevel` L/M/Q/H（M）、`margin` 整数 4–16 模块（4）、`foreground`/`background` 六位 #RRGGBB（#000000/#ffffff）。低对比度提醒但允许生成，同色拒绝。
- 页面初始值是 `https://` 加 `wrangler.jsonc` 的 `routes[0].pattern` 仅去掉末尾 `*`，包含末尾 `/`；页面写实际静态字符串，不读取部署配置或 `window.location`。恢复默认不改文本。

## Review Focus

1. 边界、非整数与不完整颜色不能静默纠正（任务 1）。
2. 纠错必须影响实际编码；小尺寸放不下不能裁切（任务 1）。
3. 生成期间改参数或重置，迟到的成功或失败均不能覆盖当前状态（任务 1、2）。
4. 颜色仅大小写不同也算同色；近色只提醒（任务 1、2）。
5. 本地访问不改变预填地址；条码不接收二维码配置，扫码不被打断（任务 2）。

---

### Task 1: 生成核心与并发保护

**Files:** 只改 `src/core/barcode.mjs`、`src/core/barcodeController.mjs`、`test/barcode.test.mjs`、`test/barcodeController.test.mjs`，新增 `src/core/qrOptions.mjs`。在原目录工作，不建 worktree，不改配置、依赖，不暂存、提交或推送。

**Interfaces:** 导出 `generateCode(format, text, options?): Promise<Blob>`；控制器提供 `generate(format, text, options?): Promise<void>`，保留 `invalidateGeneration()`。`src/core/qrOptions.mjs` 导出 `qrDefaults = { size: 512, ecLevel: 'M', margin: 4, foreground: '#000000', background: '#ffffff' }` 和 `qrColorWarning(foreground, background): string`（低对比度返回中文提醒，否则空字符串）。只在 QRCode 传设置；保留两参数兼容 Node 的旧路径，条码与识别不变。

- [ ] 先写失败测试：默认值、整数 `size` 128–2048 与 `margin` 4–16 两端通过，越界、小数、空值、非法 `ecLevel` 或非六位 #RRGGBB 拒绝；`#aabbcc` 与 `#AABBCC` 拒绝，近色可生成但提醒，黑白无提醒。
- [ ] 用真实模块验证同一内容 L/M/Q/H 编码，区分 L、H，检查奇数边长、实色、静区和过小报错；控制器测试提交后变更对象不影响快照，失效后迟到成功/失败均无效，旧 URL 撤销且不取消识别。
- [ ] 运行 `node --test test/barcode.test.mjs test/barcodeController.test.mjs`，确认因功能缺失而失败。
- [ ] 在异步等待前复制设置并校验；传给 zxing-wasm 的实际编码选项使用 `ecLevel=所选等级`，用返回的 `symbol` 矩阵绘制。每模块像素 `floor(size / (模块数 + 2 * margin))`，不足 1 则中文报错；居中分配余数，四边至少指定模块，背景及前景完全不透明，导出精确 `size × size` PNG。沿用生成令牌与撤销机制。
- [ ] 重跑上述测试及 `pnpm test`，确认全部通过；报告红绿证据和模块检查结果，不提交。

### Task 2: 二维码页面、交互与说明

**Files:** 只改 `src/components/BarcodeTools.vue`、`README.md`，新增页面测试 `test/barcodePage.test.mjs`。原目录工作，不建 worktree，不改核心、配置或依赖，不暂存、提交、推送或部署。浏览器验收脚本由专人负责。

**Interfaces:** 从 `src/core/qrOptions.mjs` 取 `qrDefaults` 的副本与 `qrColorWarning(foreground, background): string`（中文提醒或空串）；仅 QRCode 调 `controller.generate(format, text, options)`，其他码制仅两参数，失效调用 `controller.invalidateGeneration()`。

- [ ] 先写页面测试：初始文本等于 `https://` 加 `wrangler.jsonc` 的 `routes[0].pattern` 仅去掉最后 `*`，含末尾 `/`。开发时核对该值，在组件写实际静态字符串，禁止运行时导入部署配置或使用 `window.location`。检查仅二维码显示、传递设置和重置保留自定义文本。
- [ ] 运行 `node --test test/barcodePage.test.mjs`，确认因原预填或缺少设置而失败。
- [ ] 添加有标签、可键盘操作、窄屏暗色可用的二维码专属设置：`size` 整数 128–2048 px（512）、`ecLevel` L/M/Q/H（M）、`margin` 整数 4–16 模块（4）、`foreground`/`background` 六位 #RRGGBB（#000000/#ffffff）。低对比度显示提醒但可生成，同色拒绝；恢复默认只重置五项。文本、码制、任一参数变化及重置立即撤销预览和下载，过期结果不能回显；保留图片、粘贴与相机扫码。
- [ ] 更新 README 的设置和可读性说明；运行 `node --test test/barcodePage.test.mjs`、`pnpm test`、`pnpm run build`、`pnpm run build:workers`，均应通过。
- [ ] 与验收代理核对浏览器实际预填、改参/重置失效、近色与同色、键盘、窄屏暗色、条码及识别回归，并核验自定义 PNG 像素尺寸、颜色、边距和回扫文本；记录证据，不提交。
