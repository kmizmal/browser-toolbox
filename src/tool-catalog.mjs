export const toolGroups = [
  {
    id: 'data',
    label: '文本与数据',
    tools: [
      { path: '/json', name: 'JSON 格式化', badge: 'JSON', description: '调整缩进、压缩或校验，保留数字、转义与字段顺序。' },
      { path: '/encoding', name: '编码与解码', badge: 'UTF-8', description: '转换文本、Base64 与 URL 组件。', keywords: 'encode decode 编解码' },
      { path: '/text', name: '文本统计', badge: 'TEXT', description: '实时统计字符、非空白字符、行数与符号。', keywords: '字数 标点' },
      { path: '/radix', name: '进制转换', badge: 'RADIX', description: '在 2–36 进制之间转换整数与小数。', keywords: '二进制 十六进制 10 转 16' },
    ],
  },
  {
    id: 'development',
    label: '开发与时间',
    tools: [
      { path: '/timestamp', name: '时间戳', badge: 'TIME', description: '在日期与 Unix 时间戳之间转换，支持 UTC 与本地时区。', keywords: '秒 毫秒' },
      { path: '/cron', name: 'Cron 生成与解析', badge: 'CRON', description: '生成五字段表达式、校验语法并预览下次运行。', keywords: '定时 任务 调度' },
      { path: '/regex', name: '正则匹配测试', badge: 'REGEX', description: '测试正则表达式，并试用常见写法。', keywords: '手机号 邮箱 邮件 email phone regexp' },
      { path: '/uuid', name: 'UUID 生成', badge: 'UUID', description: '批量生成随机 UUID v4。', keywords: 'guid 标识符' },
      { path: '/openai-api', name: 'OpenAI 接口测试', badge: 'API', description: '手动直连兼容 API，测试模型列表或单轮对话。', keywords: 'OpenAI API Chat Completions 接口测试' },
    ],
  },
  {
    id: 'media',
    label: '图片与录屏',
    tools: [
      { path: '/image', name: '图片压缩与格式转换', badge: 'IMG', description: '调整尺寸和质量，转换为 PNG、JPEG 或 WebP。', keywords: 'jpg photo' },
      { path: '/image-crop', name: '图片在线裁剪', badge: 'CROP', description: '拖动或输入像素坐标裁剪图片，导出 PNG。', keywords: 'crop 剪切 截图' },
      { path: '/image-diff', name: '图片找不同', badge: 'DIFF', description: '上传两张同尺寸图片或一张正中等分的切分图，自动标出全部差异，可切换横版或竖版查看。', keywords: '找不同 差异 对比 diff compare spot difference 切分图 单张切分图 左右切分 上下切分' },
      { path: '/image-base64', name: '图片与 Base64 转换', badge: 'IMG64', description: '在图片、Base64 与 Data URL 之间转换，保留原始文件。' },
      { path: '/barcode', name: '二维码与条形码', badge: 'CODE', description: '生成二维码、Code 128 和商品条码，也可从图片或摄像头本地识别。', keywords: 'QR Code 二维码 barcode 条形码 扫码 摄像头 EAN-13 EAN-8 UPC-A Code128 图片' },
      { path: '/screen-record', name: '网页录屏', badge: 'REC', description: '录制获准共享的屏幕、窗口或标签页。', keywords: '屏幕录制 视频 screen recorder' },
    ],
  },
  {
    id: 'security',
    label: '加密与校验',
    tools: [
      { path: '/totp', name: 'TOTP 验证码', badge: 'TOTP', description: '临时查看 TOTP 或 Steam Guard 验证码，不保存密钥。', keywords: 'otp 二步验证 动态口令' },
      { path: '/md5', name: 'MD5 摘要', badge: 'MD5', description: '生成 UTF-8 文本的 MD5 摘要，不用于加密。', keywords: '散列 哈希 hash' },
      { path: '/aes', name: 'AES 加解密', badge: 'AES', description: '使用密码在浏览器本地加密或解密文本。', keywords: 'AES-GCM' },
      { path: '/password', name: '随机密码生成器', badge: 'PASS', description: '可自选长度和字符类型的本地安全随机密码。', keywords: 'password 随机密码 口令' },
      { path: '/crc', name: 'CRC 校验', badge: 'CRC', description: '计算文本或文件的 CRC 值，并对照期望值。', keywords: 'CRC32 CRC16 checksum' },
    ],
  },
  {
    id: 'device',
    label: '浏览器与输入',
    tools: [
      { path: '/ua', name: '浏览器 UA 检测', badge: 'UA', description: '解析 User-Agent，查看浏览器、系统与设备类型。' },
      { path: '/ip', name: '公网 IP 查询', badge: 'IP', description: '同时向四个 IP 查询服务查询公网出口 IP，并对照地址与附加信息。', keywords: '客户端 IP 地址 出口 IP ipify ip.sb ipwho.is api.ipapi.is' },
      { path: '/keyboard', name: '键盘检测与键码查询', badge: 'KEY', description: '测试多键输入，查看键值、物理键位与键码。', keywords: 'keyboard keycode' },
      { path: '/russian-keyboard', name: '俄语屏幕键盘', badge: 'RU', description: '用屏幕上的 ЙЦУКЕН 键或实体键盘输入并复制俄语文本。', keywords: '俄语 键盘 йцукен Russian keyboard 屏幕键盘 虚拟键盘' },
      { path: '/mouse', name: '鼠标回报率检测', badge: 'HZ', description: '估算浏览器收到的鼠标移动事件频率。', keywords: 'mouse polling rate' },
    ],
  },
]

const normalize = (value) => value.normalize('NFKC').toLowerCase().trim()

const directory = new Map(toolGroups.flatMap((group) => group.tools.map((tool) => [tool.path, {
  group,
  tool,
  search: normalize([tool.name, tool.badge, tool.path, tool.description, tool.keywords, group.label].filter(Boolean).join(' ')),
}])))

export const toolCount = directory.size

export function findTool(path) {
  return directory.get(path)
}

export function filterTools(query, groupId = '') {
  const tokens = normalize(query).split(/\s+/).filter(Boolean)
  const groups = groupId ? toolGroups.filter(({ id }) => id === groupId) : toolGroups
  return groups
    .map((group) => ({
      ...group,
      tools: group.tools.filter((tool) => tokens.every((token) => directory.get(tool.path).search.includes(token))),
    }))
    .filter(({ tools }) => tools.length)
}
