export const qrDefaults = Object.freeze({
  size: 512, ecLevel: 'M', margin: 4, foreground: '#000000', background: '#ffffff',
})

function isColor(value) {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
}

export function normalizeQrOptions(options) {
  const settings = { ...qrDefaults, ...options }
  const { size, margin, ecLevel, foreground, background } = settings
  if (!Number.isInteger(size) || size < 128 || size > 2048) throw new Error('尺寸必须是 128–2048 之间的整数。')
  if (!Number.isInteger(margin) || margin < 4 || margin > 16) throw new Error('边距必须是 4–16 之间的整数。')
  if (!['L', 'M', 'Q', 'H'].includes(ecLevel)) throw new Error('纠错等级请选择 L、M、Q 或 H。')
  if (!isColor(foreground) || !isColor(background)) throw new Error('颜色必须使用六位十六进制格式 #RRGGBB。')
  if (foreground.toLowerCase() === background.toLowerCase()) throw new Error('前景色和背景色不能相同。')
  return settings
}

function luminance(color) {
  const [r, g, b] = color.slice(1).match(/../g).map(pair => {
    const channel = parseInt(pair, 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function qrColorWarning(foreground, background) {
  if (!isColor(foreground) || !isColor(background)) return ''
  const a = luminance(foreground), b = luminance(background)
  const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  return contrast < 3 ? '前景色和背景色对比度较低，可能难以扫码。' : ''
}
