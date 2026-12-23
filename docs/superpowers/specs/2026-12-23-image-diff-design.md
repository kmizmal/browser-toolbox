# 图片找不同（自动差异标注）设计

日期：2026-12-23
状态：待批准

## 背景

用户要求在浏览器工具箱中新增「图片找不同」，支持横版与竖版两种图片布局，并给出了左右并排的示例。经澄清，需求为：上传两张图片后**自动标出全部差异**（不做计分/计时游戏）；**逐像素**与**分块均值**两种比较方式都实现，并提供选项。

浏览器工具箱是纯静态 Vue 3.5 + Vite 7 应用，已有 23 个本地工具（5 组）。本功能归入 `media`（图片与录屏）组，入口 `#/image-diff`。

## 目标

- 新增工具「图片找不同」，badge `DIFF`，描述「上传两张同尺寸图片，自动标出全部差异，可切换横版或竖版查看。」
- 两个本地图片槽（图片 A / 图片 B），都加载后自动比较。
- 两种布局：横版（左右并排，默认）、竖版（上下叠放）；切换只改排版，不重算。
- 两种比较方式：逐像素（默认）、分块均值（8×8 块）；可切换。
- 颜色容差滑块 0–255，默认 24；调整后自动重新比较。
- 两张图同时叠加同一组带编号的差异框；显示差异数量；0 处时显示「没有发现差异」。
- 全程本地处理：不上传、不保存、不写 URL；页头保持默认隐私提示「浏览器内处理，不上传」。
- 支持键盘操作；样式使用现有主题 token，在深色/亮色主题及 390px 窄屏下可用。

## 非目标

- 不做游戏化计时、计分、点选或提示。
- 不做自动对齐、透视校正或自动裁剪；两张图必须像素尺寸一致且内容对齐。
- 不导出差异图、不保存历史、不支持多图批量、不处理动图多帧（只读首帧）。
- 不引入第三方比较库或新的运行时依赖。

## 方案

### 核心算法：`src/core/imageDiff.mjs`

纯函数模块，不依赖 DOM。输入为两张图片的 RGBA 字节数组（`Uint8ClampedArray`）和宽高。读取像素时先在 canvas 铺白底再画图，因此比较按 RGB（不透明）进行。

导出：

- `DIFF_MODES`：`[{ id: 'pixel', label: '逐像素' }, { id: 'block', label: '分块均值' }]`
- `DEFAULT_DIFF_MODE = 'pixel'`
- `DEFAULT_DIFF_THRESHOLD = 24`
- `BLOCK_SIZE = 8`
- `MAX_DIFF_PIXELS = 16_000_000`
- `diffImages(a, b, width, height, { mode = DEFAULT_DIFF_MODE, threshold = DEFAULT_DIFF_THRESHOLD } = {})` → `{ regions, count }`

校验：width/height 为正整数；a、b 长度为 width×height×4；mode 合法；threshold 为 0–255 的有限数。非法参数抛出带中文说明的 `Error`。

差异定义（对 RGB 三通道取最大绝对差）：

- **逐像素**：像素差 `max(|r1−r2|, |g1−g2|, |b1−b2|) > threshold` 记为差异像素。
- **分块均值**：把图分成 8×8 块（边缘块按实际像素数平均），两块 R、G、B 的平均值最大绝对差 `> threshold` 记为差异块。

分组：

1. 差异像素/块按 8 邻接（含对角）做连通分量，得到各自包围框。
2. 反复合并间距 ≤6px 的包围框（横向、纵向间隙都不超过 6px），直到稳定。
3. 每框向外扩 4px 并裁剪到图像边界；按从上到下、从左到右排序，按 1..N 编号。
4. `count = regions.length`；相同图片或差异都不超过阈值时 `regions = []`。

上述阈值、块大小、合并间距与留白为常量，后续可按实际图片效果微调，但不改变交互。

### 图像读取与限制

- 支持 PNG、JPEG、WebP（沿用 `imageKind`）；单张非空且 ≤20 MiB；`createImageBitmap` 失败给出损坏提示。
- 每张最长边 ≤8192 且总像素 ≤16,000,000（16MP，可覆盖 4K 截图）；超过时提示缩小图片。
- 读取：离屏 canvas → 白底 `fillRect` → `drawImage` → `getImageData`。保留 `ImageData.data` 供阈值/模式变化时重算。
- 两图必须同宽高；否则显示「两张图片尺寸不一致（…×… 与 …×…），请使用同尺寸的图片。」并且不显示比较结果。
- 更换单张图片或清空时释放旧 `ImageBitmap` 和 object URL；异步读取用递增 token 防旧结果覆盖新图。清空后两槽、结果、错误全部重置。
- 比较可能耗时：先显示 `正在比较…`（`role=status`），再在下一帧计算；完成前避免用旧结果。

### 页面与状态：`src/components/ImageDiffTools.vue`

- `intro` 说明：上传两张同尺寸图片，自动找不同；仅在浏览器本地处理。
- 两个上传槽：`图片 A` / `图片 B`，带隐藏 file input、文件名与 `宽 × 高`。两张都加载后才进入结果区；只选一张时提示继续选择另一张。
- 工具条：
  - 布局切换按钮：横版 / 竖版，`aria-pressed` 表示当前选择；默认横版。
  - 比较方式选择：逐像素 / 分块均值，并显示一行说明（分块均值更抗压缩噪点，逐像素更敏感）。
  - 颜色容差 slider：0–255，显示当前值；默认 24，越小越敏感。
- 结果区：
  - `找到 N 处差异` 的 `role=status`；N=0 时显示「没有发现差异。」。
  - 两幅预览等大显示，各自叠加同一组编号框（绝对定位、百分比换算，随图片缩放），框使用主题 token（`--accent` / `--on-accent`）：2px 边框、圆角、数字徽标。
  - `prefers-reduced-motion` 下不做动画。
- 状态：`first/second`（name、url、width、height、pixels）、`layout`、`mode`、`threshold`、`result`、`error`、`busy`。
- 图片或设置改变后自动比较（滑块可短防抖）。组件卸载时撤销 URL、关闭 bitmap、取消定时器。
- 无新依赖；样式放在组件的 scoped CSS 中，沿用 `.pane`、`.hint`、`.error`、`.actions`、`button.secondary` 等全局类。

### 文件改动

- 新增 `src/core/imageDiff.mjs`、`src/components/ImageDiffTools.vue`、`test/imageDiff.test.mjs`。
- `src/tool-catalog.mjs` 的 media 组在 `/image-crop` 后加入：
  `{ path: '/image-diff', name: '图片找不同', badge: 'DIFF', description: '上传两张同尺寸图片，自动标出全部差异，可切换横版或竖版查看。', keywords: '找不同 差异 对比 diff compare spot difference' }`
- `src/App.vue`：import `ImageDiffTools`，`views` 加 `'/image-diff': ImageDiffTools`。
- `test/tool-catalog.test.mjs`：入口数 23 → 24、expected 加 `/image-diff`、media 组全量断言、`filterTools('找不同')` 返回 `['/image-diff']`。
- `README.md`：二十三个 → 二十四个；工具表在 `#/image-crop` 后加 `#/image-diff` 行，写明两种布局、两种比较方式、容差与本地处理。

## 验证

- 新增 `test/imageDiff.test.mjs`：相同图片返回 0 处；逐像素阈值边界；连通分量（含对角）与相邻框合并；框扩展/裁剪/排序；分块均值会忽略小于块级的孤立像素差异；无效参数报错；不修改输入。
- `pnpm test`（原 97 项 + 新测试）与 `pnpm build` 通过。
- 浏览器（Edge headless + CDP）用带已知差异的成对图片验证：两种模式、两种布局、容差变化、尺寸不一致、清空/换图、0 处差异提示、深浅主题、390px 无横向溢出、无网络请求/存储写入、无 console 错误。

## 已考虑未采用

- `pixelmatch` 等第三方像素 diff 库：成熟但偏向输出差异图，不直接给差异区域和数量，且增加依赖；本工具只需要区域框。
- 分块均值单独使用：快且抗噪，但会漏掉小块差异；与逐像素同时提供，用户可切换。
- 自动缩放/对齐不同尺寸的图片：缩放会制造大量伪差异，本轮明确要求同尺寸。
