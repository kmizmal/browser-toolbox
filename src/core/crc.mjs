export const CRC_ALGORITHMS = Object.freeze({
  crc32: { name:'CRC-32/ISO-HDLC', polynomial:0xedb88320, init:0xffffffff, xor:0xffffffff, width:8 },
  crc32c: { name:'CRC-32C', polynomial:0x82f63b78, init:0xffffffff, xor:0xffffffff, width:8 },
  modbus: { name:'CRC-16/MODBUS', polynomial:0xa001, init:0xffff, xor:0, width:4 }
})
const tables = new Map()
const encoder = new TextEncoder()

export function createCrc(algorithm = 'crc32') {
  if (!Object.hasOwn(CRC_ALGORITHMS, algorithm)) throw Error('不支持该 CRC 算法。')
  const { polynomial, init, xor, width } = CRC_ALGORITHMS[algorithm]
  if (!tables.has(algorithm)) {
    const table = new Uint32Array(256)
    for (let i = 0; i < table.length; i++) {
      let state = i
      for (let bit = 0; bit < 8; bit++) state = (state >>> 1) ^ ((state & 1) ? polynomial : 0)
      table[i] = state
    }
    tables.set(algorithm, table)
  }
  const table = tables.get(algorithm)
  let state = init
  return {
    update(bytes) { for (const byte of bytes) state = (state >>> 8) ^ table[(state ^ byte) & 255] },
    hex() { return ((state ^ xor) >>> 0).toString(16).toUpperCase().padStart(width, '0') }
  }
}

export function crcText(text, algorithm) {
  const crc = createCrc(algorithm)
  crc.update(encoder.encode(text))
  return crc.hex()
}

export function normalizeCrcExpected(input, algorithm) {
  const width = CRC_ALGORITHMS[algorithm]?.width
  if (!width) throw Error('不支持该 CRC 算法。')
  const value = input.trim().replace(/^0x/i, '')
  if (value.length < 1 || value.length > width || !/^[0-9a-f]+$/i.test(value)) throw Error(`期望值需为 1–${width} 个十六进制字符（可带 0x）。`)
  return value.toUpperCase().padStart(width, '0')
}

export function createCrcAll() {
  const states = Object.entries(CRC_ALGORITHMS).map(([id]) => [id, createCrc(id)])
  return {
    update(bytes) { for (const [, state] of states) state.update(bytes) },
    hex() { return Object.fromEntries(states.map(([id, state]) => [id, state.hex()])) }
  }
}

export function crcTextAll(text) {
  const crc = createCrcAll()
  crc.update(encoder.encode(text))
  return crc.hex()
}
