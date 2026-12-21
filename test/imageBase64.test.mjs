import test from 'node:test'
import assert from 'node:assert/strict'
import { encode, decode, LIMIT, TEXT_LIMIT } from '../src/core/imageBase64.mjs'

test('PNG round trip through raw Base64 or Data URL is byte-exact across chunks', () => {
  const bytes = Uint8Array.from({ length: 60001 }, (_, i) => i % 256)
  bytes.set([137,80,78,71,13,10,26,10])
  const { raw, dataUrl } = encode(bytes)
  assert.equal(raw, Buffer.from(bytes).toString('base64'))
  for (const text of [raw, dataUrl, raw.slice(0, 80) + '\n' + raw.slice(80)]) assert.deepEqual(decode(text).bytes, bytes)
})
test('rejects SVG, mismatches, bad encoding and oversized inputs', () => {
  for (const text of [btoa('<svg/>'), '???', 'data:image/svg+xml;base64,QQ==', 'data:image/jpeg;base64,R0lGODlh','A'.repeat(TEXT_LIMIT + 1)]) assert.throws(() => decode(text))
  assert.throws(() => encode(new Uint8Array(LIMIT + 1)))
})
