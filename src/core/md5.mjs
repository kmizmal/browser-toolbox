const rotations = [[7,12,17,22], [5,9,14,20], [4,11,16,23], [6,10,15,21]]
const constants = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32))
const hexBytes = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')

export function md5(bytes) {
  const size = Math.ceil((bytes.length + 9) / 64) * 64
  const buffer = new Uint8Array(size)
  buffer.set(bytes)
  buffer[bytes.length] = 128
  const view = new DataView(buffer.buffer)
  view.setBigUint64(size - 8, BigInt(bytes.length) * 8n, true)
  let A = 0x67452301, B = 0xefcdab89, C = 0x98badcfe, D = 0x10325476
  const words = new Int32Array(16)
  for (let offset = 0; offset < size; offset += 64) {
    for (let i = 0; i < 16; i++) words[i] = view.getInt32(offset + i * 4, true)
    let [a,b,c,d] = [A,B,C,D]
    for (let i = 0; i < 64; i++) {
      const round = i >>> 4
      let f, g
      if (round === 0) { f = (b & c) | (~b & d); g = i }
      else if (round === 1) { f = (d & b) | (~d & c); g = (5 * i + 1) & 15 }
      else if (round === 2) { f = b ^ c ^ d; g = (3 * i + 5) & 15 }
      else { f = c ^ (b | ~d); g = (7 * i) & 15 }
      const x = (a + f + constants[i] + words[g]) | 0
      const shift = rotations[round][i & 3]
      const next = (b + ((x << shift) | (x >>> (32 - shift)))) | 0
      a = d; d = c; c = b; b = next
    }
    A = (A + a) | 0; B = (B + b) | 0; C = (C + c) | 0; D = (D + d) | 0
  }
  const digest = new DataView(new ArrayBuffer(16))
  ;[A,B,C,D].forEach((word, i) => digest.setInt32(i * 4, word, true))
  return hexBytes(new Uint8Array(digest.buffer))
}

export function md5Text(value) { return md5(new TextEncoder().encode(value)) }
