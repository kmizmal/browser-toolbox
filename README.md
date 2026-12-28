# 浏览器工具箱

二十五个在浏览器本地运行的小工具。输入与结果不上传、不写入浏览器存储，也不进入网址（界面仅在本机记住明暗主题偏好）；复制操作需要手动点击。分享工具链接不会分享输入内容。条码工具仅在用户点击时申请摄像头权限，识别成功、停止或离开页面时释放视频流。有两个例外：OpenAI 接口测试页仅在手动发送时直连所填的 API 服务；公网 IP 查询仅在点击查询时同时向 ipify、ip.sb、ipwho.is 和 api.ipapi.is 发送请求。

## 启动与测试

需要 Node.js 22.12 或更高版本，以及 pnpm 12.14.0。在含有 `package.json` 的项目目录运行：

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开终端打印的本地地址。运行转换逻辑测试：`pnpm test`。

## 二十五个工具

| 入口 | 行为与限制 |
| --- | --- |
| `#/json` | 校验、压缩或按 2/4 空格缩进；保留长整数、重复键及字符串中的转义。顶层可为原始值，空输入不是 JSON。 |
| `#/encoding` | 按 UTF-8 处理标准 Base64（不支持 Base64URL），接受省略尾部填充；URL 编解码针对单个组件，`+` 不是空格。 |
| `#/timestamp` | 显式选择秒或毫秒及 UTC 或设备本地时区。支持负值。秒最多三位小数，毫秒须为整数。日期格式 `YYYY-MM-DD HH:mm[:ss[.SSS]]`，空格可换成 `T`。仅支持四位年份；本地夏令时跳过的时间无效，重复时间取较早的时刻。 |
| `#/text` | 按 Unicode 码点统计，不是视觉字形数；非空白字符排除 JavaScript 的 `\s`；符号统计 Unicode 标点与符号类别，不计字母、数字或空白。CRLF 算一次换行，单独 CR 和 LF 也算换行。空文本为 0 行，末尾换行保留最后一个空行。 |
| `#/image` | 在浏览器中压缩或转换图片，支持 PNG、JPEG、WebP、GIF、BMP 输入和 PNG、JPEG、WebP 输出。可调最长边，JPEG / WebP 可调质量（最高 90%），显示尺寸和体积变化，并提供预览和下载。JPEG 透明区域填白，动图只输出首帧。单张输入最大 30 MiB。 支持 Ctrl+V 粘贴图片。 |
| `#/image-crop` | 本地裁剪 PNG、JPEG 或 WebP。拖动框选、移动和调整，或按像素输入坐标；支持自由、1:1、4:3、16:9。预览后按原像素尺寸生成透明 PNG，动图仅首帧。输入不超过 20 MiB、3200 万像素，最长边不超过 8192 像素。 支持 Ctrl+V 粘贴图片。 |
| `#/image-diff` | 上传两张同尺寸的 PNG、JPEG 或 WebP 图片，或上传一张按正中等分的切分图（左右或上下切分，奇数宽高丢弃中央 1 列/行），自动找出并标出全部差异。支持左右并排的横版与上下叠放的竖版，可选逐像素或 8×8 分块均值比较，并调整颜色容差（0–255）。单张不超过 20 MiB、1600 万像素、最长边 8192 像素；只读首帧，全程本地处理、不上传、不保存。 |
| `#/cron` | 生成、校验和解析五字段 Cron。五个字段可通过页签配置任意值、范围、间隔或指定值，表达式实时同步。支持常用预设和 UTC / UTC+08:00 未来 10 次运行预览。只计算表达式，不创建任务；不支持 Quartz 秒字段。 |
| `#/regex` | 测试 JavaScript 正则表达式，查看匹配结果。页面提供可直接载入的常用示例，讲解标记、字符类、量词、行首行尾和捕获组，并可试用手机号与邮箱格式校验。 |
| `#/keyboard` | 聚焦测试区后查看多键状态及最近按键的 key、code、location 和旧版 keyCode，离开测试区不记录输入。系统或浏览器拦截的快捷键不保证可测。 |
| `#/russian-keyboard` | 用屏幕上的 ЙЦУКЕН 字母键或实体键盘输入、编辑并复制俄语文本；实体键盘可切换为按 ЙЦУКЕН 物理键位映射，支持 Shift 与 CapsLock。内容仅在本页内存中，不上传、不保存。 |
| `#/mouse` | 点击开始后在测试区持续移动鼠标，估算浏览器收到的移动事件频率（Hz），并非 USB 硬件回报率。浏览器合并事件或降低时间精度时结果会受影响。 |
| `#/uuid` | 在浏览器本地批量生成随机 UUID v4（1–1000 个），每行一个，支持复制结果。 |
| `#/totp` | 在 HTTPS 或 localhost 上使用 Web Crypto 临时查看 TOTP，支持 Base32、otpauth URI 和 Bitwarden 的 steam://Base32 密钥格式（不打开 Steam 客户端），不添加账户、不上传、不保存。编辑、清空、离开或刷新即结束查看。 |
| `#/radix` | 在 2–36 进制间实时转换整数和小数，默认十转十六。支持正负号、对应进制前缀和十进制科学计数法。输入最多 4096 位数字，非终止展开等超过 32 位的小数结果截断并标记为近似。 |
| `#/ua` | 读取当前 User-Agent 或粘贴解析其他 UA。结果是浏览器声明的信息，不代表真实设备。 |
| `#/ip` | 同时请求 ipify、ip.sb、ipwho.is 和 api.ipapi.is，对照四个服务返回的 IP 与附加信息（可展开完整响应）。结果不保存，可能显示 IPv4 或 IPv6。 |
| `#/md5` | 计算 UTF-8 文本的 MD5 摘要，可复制。它不是加密，不应用于密码或验证恶意篡改。 |
| `#/image-base64` | 图片与纯 Base64 或 Data URL 双向转换，保留原始字节，可预览并下载。支持 PNG、JPEG、WebP、GIF、BMP，最大 4 MiB。图片转 Base64 支持 Ctrl+V 粘贴图片，反向仍可粘贴文本。 |
| `#/aes` | 在 HTTPS 或 localhost 上使用 Web Crypto 加解密 UTF-8 文本（最多 1 MiB），采用 AES-256-GCM 和 PBKDF2-SHA-256（600,000 次）。密文为 aesgcm-v1: 加 Base64 的随机盐（16 字节）、随机 IV（12 字节）和认证密文（含 16 字节标签）；只解该工具的格式。不会上传或保存。 |
| `#/password` | 使用 Web Crypto 生成随机密码，默认 20 位，每次可生成 1–100 条，可选大小写字母、数字和符号，可设置数字及符号的最少个数并排除易混淆字符；仅在本地使用，不自动复制。 |
| `#/crc` | 文本或文件一次计算 CRC-32/ISO-HDLC、CRC-32C 和 CRC-16/MODBUS，分区显示、复制及比对。文件最大 512 MiB，在本地分块读取。CRC 不用于防篡改。 |
| `#/barcode` | 在浏览器本地生成二维码、Code 128、EAN-13、EAN-8 或 UPC-A PNG，也可从 PNG、JPEG、WebP、剪贴板截图或摄像头识别；不保存、不自动打开识别出的地址。生成的 UPC-A 图案可能同时识别为对应的 EAN-13（前面补 0）。摄像头仅在点击后申请权限，成功或离开时释放；图片最大 20 MiB、1600 万像素、最长边 8192。 |
| `#/screen-record` | 在 HTTPS 或 localhost 上使用浏览器原生选择器录制获准画面，可选共享源音频（不使用麦克风）。本地预览与下载，优先 WebM 或使用浏览器支持的格式。最长 5 分钟；超过 128 MiB 停止并丢弃，离开工具结束共享并释放录制。部分移动端不支持。 |
| `#/openai-api` | 手动发送 GET /models、POST /chat/completions 或 POST /responses，显示目标地址、HTTP 状态和总耗时；生成请求可选流式，首字延迟仅以流式的第一个非空白答案文本为准。成功获取的模型列表可供两种生成请求手动选用，同时保留自定义输入。API Key 不保存，但会随请求发给所填服务；请用可信地址，注意 CORS 和 API 计费。 |

### 二维码设置

`#/barcode` 默认填入本站的 HTTPS 根地址，可改为任意文本或网址。以下设置仅用于二维码：

- **尺寸与边距**：正方形 PNG 的边长为 128–2048 px（默认 512），四边的最小边距可设为 4–16 个模块（默认 4）。一个模块就是二维码中的一个小方格。两项均填整数。
- **纠错等级**：从低到高为 L、M、Q、H，默认 M。等级越高，能容忍的局部破损越多，但可容纳的内容越少。
- **配色**：前景色默认 `#000000`，背景色默认 `#ffffff`。建议深色码配浅色底；对比度过低时会提醒但仍可生成，两色相同则不能生成。

修改内容或设置后请重新生成。“恢复默认”只重置上述五项，保留输入内容。打印或分享前请用手机试扫，勿裁掉四周的留边。

## 目录导览

- `index.html`：单页入口。
- `src/`：Vue 界面和转换逻辑。
- `package.json`：依赖和开发、测试、构建命令。
- `vite.config.js`：Vue 插件及相对资源路径。
- `wrangler.jsonc`：Cloudflare Workers 静态资源配置。
- `.github/workflows/deploy.yml`：GitHub Actions 自动部署工作流。
- `THIRD_PARTY_NOTICES.md`：内置第三方界面组件的许可与署名。
- `dist/`：生产构建输出，不是源码。

## 界面与第三方组件

界面提供两套主题：深色极光（暗色模式）与暖纸晨光（亮色模式，暖白纸感、墨色文字与柿橙强调），共用同一套布局、卡片追光与文字模糊入场。首次打开时跟随系统的 `prefers-color-scheme`，顶栏的太阳/月亮按钮可随时切换；手动选择后仅在本机 `localStorage` 的 `browser-toolbox-theme` 键中保存，并在页面绘制前恢复，同时更新浏览器的 `theme-color`。界面支持键盘操作，并在 `prefers-reduced-motion: reduce` 下关闭装饰性动画与入场效果。

工具卡片的指针追光使用 [Vue Bits](https://github.com/davidhdev/vue-bits) 的 `SpotlightCard` 组件源码，直接内置在 `src/components/SpotlightCard.vue`。许可证为 MIT + Commons Clause：可在网站或产品中作为应用的一部分使用，但不得单独转售或再分发组件本体，完整许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。首页标题的逐字模糊入场与背景极光以纯 CSS 实现（参考 Vue Bits `BlurText` 的视觉效果，未引入其 `motion-v` 依赖或 Tailwind）。应用不加载外部字体；条码工具的 ZXing WASM 随静态产物一起分发，不依赖外部 CDN。

## 静态部署

### Cloudflare Workers（Wrangler）

[wrangler.jsonc](wrangler.jsonc) 只发布 Vite 的 `dist/` 静态产物。找不到静态文件的页面导航回退到 `index.html`，原有的 Hash 路由（如 `/#/json`）不变。不包含 Worker 脚本、API 代理或账户绑定。

本地验证不需要登录 Cloudflare：

```sh
pnpm run build:workers
pnpm run preview:workers
```

预览只监听本机，默认打开 `http://127.0.0.1:8787/`。端口冲突可用 `pnpm run preview:workers --port 8788`。改过源码后重新构建再预览。

可用 `pnpm exec wrangler deploy --dry-run` 检查已生成的静态产物配置，不会上传。要正式发布，先在自己的终端为目标 Cloudflare 账户登录 Wrangler，确认 `wrangler.jsonc` 中的 Worker 名称，再运行：

```sh
pnpm run deploy:workers
```

该命令会重新构建并上传。同一账户中的同名 Worker 会被更新。Workers 版构建使用根路径资源地址，因此浏览器访问回退路径时也能加载 JS 和 CSS。

### GitHub Actions 自动部署

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 在 `main` 分支的 `src/**` 有改动时自动运行：安装依赖、构建 Workers 版 `dist/`，再通过 `wrangler deploy` 使用 Cloudflare API 上传到 `wrangler.jsonc` 指定的 Worker 与路由。也可以在 GitHub 的 Actions 页面手动触发（`workflow_dispatch`）。

先在仓库的 **Settings → Secrets and variables → Actions** 中添加两个 repository secrets：

- `CLOUDFLARE_API_TOKEN`：Cloudflare API Token。需要目标账户的 Workers 部署权限（Workers Scripts 编辑 / Developer Platform Editor）；因为 `wrangler.jsonc` 配置了 `tool.zmal.top` 的自定义路由，还需要对应 zone 的 Workers Routes 编辑权限。
- `CLOUDFLARE_ACCOUNT_ID`：该 Worker 所在 Cloudflare 账户的 ID。

未配置这两个 secret 时，工作流会提前报错退出，不会请求 Cloudflare。自动触发只会在 `main` 分支的 `src/**` 变更时发生，不会在 pull request 或其他分支上自动运行。

### 其他静态 HTTP(S) 主机

运行 `pnpm install --frozen-lockfile`、`pnpm test` 和 `pnpm build`，将 **`dist/` 目录内容**发布到静态 HTTP(S) 主机。生产环境不需要运行 Node.js。普通构建仍使用相对资源路径，支持域名根目录或子目录，例如 `/tools/#/json`。Hash 路由不需要服务器为每个工具配置重写。建议 HTTPS，以使用浏览器剪贴板；权限被拒绝或接口不可用时可手动复制。
