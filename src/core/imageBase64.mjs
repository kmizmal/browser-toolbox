import { imageKind } from './image.mjs'

export const LIMIT = 4 * 1024 * 1024
export const TEXT_LIMIT = Math.ceil(LIMIT / 3) * 4 + 128 * 1024
const formats = { JPEG: 'jpeg', PNG: 'png', WebP: 'webp', GIF: 'gif', BMP: 'bmp' }

export function describe(bytes) {
  if (!bytes.length || bytes.length > LIMIT) throw Error('图片不能为空或超过 4 MiB。')
  const ext = formats[imageKind(bytes)]
  if (!ext) throw Error('仅支持 PNG、JPEG、WebP、GIF、BMP 图片。')
  return { bytes, mime: 'image/' + ext, ext: ext === 'jpeg' ? 'jpg' : ext }
}

export function encode(bytes) {
  const { mime } = describe(bytes)
  const blocks = []
  for (let i = 0; i < bytes.length; i += 24576)
    blocks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))))
  const raw = blocks.join('')
  return { raw, dataUrl: 'data:' + mime + ';base64,' + raw }
}

export function decode(text) {
  if (text.length > TEXT_LIMIT) throw Error('输入过长，图片上限为 4 MiB。')
  let input = text.trim(), declared
  if (/^data:/i.test(input)) {
    const header = /^data:(image\/(?:jpeg|png|gif|webp|bmp));base64,/i.exec(input)
    if (!header) throw Error('不是支持的图片 Data URL。')
    declared = header[1].toLowerCase()
    input = input.slice(header[0].length)
  }
  input = input.replace(/[\t\n\r ]/g, '')
  if (input.length > Math.ceil(LIMIT / 3) * 4) throw Error('图片超过 4 MiB。')
  let bin
  try { bin = atob(input) } catch { throw Error('Base64 格式无效。') }
  const result = describe(Uint8Array.from(bin, c => c.charCodeAt(0)))
  if (declared && declared !== result.mime) throw Error('声明格式与图片内容不一致。')
  return result
}
