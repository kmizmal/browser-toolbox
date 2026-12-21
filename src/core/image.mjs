export const MAX_IMAGE_QUALITY = 90
export const MAX_INPUT_BYTES = 30 * 1024 * 1024
export const FORMATS = Object.freeze({
  'image/webp': { label: 'WebP', ext: 'webp', lossy: true },
  'image/jpeg': { label: 'JPEG', ext: 'jpg', lossy: true },
  'image/png': { label: 'PNG', ext: 'png', lossy: false },
})

export function imageKind(bytes) {
  const starts = (...signature) => signature.every((byte, i) => bytes[i] === byte)
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'PNG'
  if (starts(255, 216, 255)) return 'JPEG'
  if (starts(82, 73, 70, 70) && [87, 69, 66, 80].every((n, i) => bytes[i + 8] === n)) return 'WebP'
  if (starts(71, 73, 70, 56, 55, 97) || starts(71, 73, 70, 56, 57, 97)) return 'GIF'
  if (starts(66, 77)) return 'BMP'
  return null
}

export function fitImage(width, height, maxEdge) {
  if (![width, height].every((size) => Number.isSafeInteger(size) && size > 0)) throw new Error('图片尺寸无效。')
  const limit = maxEdge === '' || maxEdge == null ? Infinity : Number(maxEdge)
  if (limit !== Infinity && (!Number.isSafeInteger(limit) || limit < 1 || limit > 8192)) {
    throw new Error('最长边请输入 1 到 8192 之间的整数。')
  }
  if (Number(maxEdge) === Infinity) throw new Error('最长边请输入 1 到 8192 之间的整数。')
  const ratio = Math.min(1, limit / Math.max(width, height))
  const size = { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)) }
  if (Math.max(size.width, size.height) > 8192 || size.width * size.height > 32_000_000) {
    throw new Error('输出尺寸过大，请缩短最长边后重试。')
  }
  return size
}

export function outputName(name, mime) {
  const format = FORMATS[mime]
  if (!format) throw new Error('不支持该输出格式。')
  const stem = String(name).replace(/\.[^.]+$/, '').trim().replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
  return (stem || 'image') + '-converted.' + format.ext
}

export async function encodeImage(bitmap, { mime, maxEdge, quality }, createCanvas = () => document.createElement('canvas')) {
  const format = FORMATS[mime]
  if (!format) throw new Error('不支持该输出格式。')
  if (format.lossy && (!Number.isInteger(quality) || quality < 1 || quality > MAX_IMAGE_QUALITY)) throw new Error('质量须为 1 到 ' + MAX_IMAGE_QUALITY + ' 的整数。')
  const size = fitImage(bitmap.width, bitmap.height, maxEdge)
  const canvas = createCanvas()
  try {
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('浏览器无法创建图像画布。')
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, size.width, size.height)
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bitmap, 0, 0, size.width, size.height)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, format.lossy ? quality / 100 : undefined))
    if (!blob?.size) throw new Error('编码失败，请尝试缩小尺寸。')
    if (blob.type !== mime) throw new Error('当前浏览器不能导出 ' + format.label + '，请选择其他格式。')
    return { blob, ...size }
  } finally {
    canvas.width = canvas.height = 0
  }
}
