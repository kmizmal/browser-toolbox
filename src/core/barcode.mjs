import { prepareZXingModule, readBarcodes, writeBarcode } from 'zxing-wasm'

const zxingReady = typeof window === 'undefined'
  ? Promise.resolve()
  : import('zxing-wasm/full/zxing_full.wasm?url').then(({ default: wasmUrl }) => {
    prepareZXingModule({ overrides: { locateFile: path => path.endsWith('.wasm') ? wasmUrl : path } })
  })

export const codeLabels = {
  QRCode: '二维码（QR Code）',
  Code128: 'Code 128',
  EAN13: 'EAN-13',
  EAN8: 'EAN-8',
  UPCA: 'UPC-A',
}

const retailLengths = { EAN13: 13, EAN8: 8, UPCA: 12 }

export function normalizeCode(format, text) {
  if (!text) throw new Error('请输入要生成的内容。')
  if (format === 'QRCode') {
    if (text.includes('\0')) throw new Error('内容中不能含有空字符。')
    if (new TextEncoder().encode(text).length > 2300) throw new Error('内容过长，请缩短至 2300 个 UTF-8 字节以内。')
    return text
  }
  if (format === 'Code128') {
    if (!/^[\x20-\x7e]{1,80}$/.test(text)) throw new Error('Code 128 仅支持 1–80 个可打印 ASCII 字符。')
    return text
  }
  if (!Object.hasOwn(retailLengths, format)) throw new Error('不支持该码制。')
  const length = retailLengths[format]
  if (!/^\d+$/.test(text) || (text.length !== length - 1 && text.length !== length)) {
    throw new Error(`${codeLabels[format]} 需要 ${length - 1} 或 ${length} 位数字。`)
  }
  // 商品码从校验位左边起，按 3、1 交替加权。
  const body = text.slice(0, length - 1)
  let sum = 0
  for (let i = 0; i < body.length; i++) sum += Number(body[i]) * ((body.length - i) % 2 ? 3 : 1)
  const digit = (10 - sum % 10) % 10
  if (text.length === length && text !== body + digit) throw new Error(`校验位不正确，末位应为 ${digit}。`)
  return body + digit
}

export async function generateCode(format, text) {
  await zxingReady
  const content = normalizeCode(format, text)
  const qr = format === 'QRCode'
  const result = await writeBarcode(content, { format, scale: qr ? 10 : 3, addHRT: !qr, addQuietZones: true })
  if (result.error || !result.image) throw new Error('无法生成，请缩短内容或检查所选码制。')
  return result.image
}

export function createRevisionGuard() {
  let revision = 0
  return {
    next() { return ++revision },
    invalidate() { revision++ },
    isCurrent(token) { return token === revision },
  }
}

export function scanCandidates(code) {
  if (code.format === 'UPCA' && code.ean13) {
    return [
      { format: 'UPCA', text: code.text },
      { format: 'EAN13', text: code.ean13 },
    ]
  }
  return [code]
}

export async function scanCodes(image) {
  await zxingReady
  const codes = await readBarcodes(image, {
    formats: ['QRCode', 'AllLinear'], textMode: 'Plain', maxNumberOfSymbols: 16,
  })
  return codes.filter(code => code.isValid).flatMap(({ format, text }) => {
    // UPC-A 和起始为 0 的 EAN-13 图案相同，不能仅凭图像判断原始编号。
    if (format === 'EAN13' && /^0\d{12}$/.test(text)) {
      return scanCandidates({ format: 'UPCA', text: text.slice(1), ean13: text })
    }
    return [{ format, text }]
  })
}
