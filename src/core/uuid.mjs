export const MAX_UUID_COUNT = 1000

export function generateUuids(count, webCrypto = globalThis.crypto) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_UUID_COUNT) {
    throw new RangeError(`数量必须是 1–${MAX_UUID_COUNT} 的整数。`)
  }
  if (typeof webCrypto?.randomUUID === 'function') {
    return Array.from({ length: count }, () => webCrypto.randomUUID())
  }
  if (typeof webCrypto?.getRandomValues !== 'function') {
    throw new Error('浏览器不支持安全随机数生成。')
  }
  const bytes = webCrypto.getRandomValues(new Uint8Array(count * 16))
  return Array.from({ length: count }, (_, i) => {
    const offset = i * 16
    bytes[offset + 6] = (bytes[offset + 6] & 15) | 64
    bytes[offset + 8] = (bytes[offset + 8] & 63) | 128
    const hex = Array.from(bytes.subarray(offset, offset + 16), x => x.toString(16).padStart(2, '0')).join('')
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
  })
}
