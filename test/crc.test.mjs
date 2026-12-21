import test from 'node:test'
import assert from 'node:assert/strict'
import { createCrc, crcText, createCrcAll, crcTextAll, normalizeCrcExpected } from '../src/core/crc.mjs'

test('known catalog check values for ASCII 123456789', () => {
  assert.equal(crcText('123456789'), 'CBF43926')
  assert.equal(crcText('123456789', 'crc32c'), 'E3069283')
  assert.equal(crcText('123456789', 'modbus'), '4B37')
  assert.equal(crcText(''), '00000000')
  assert.equal(crcText('', 'modbus'), 'FFFF')
})
test('using raw UTF-8 bytes and splitting chunks yields the same checksum', () => {
  const chunks = [Uint8Array.of(0xe4,0xbd), Uint8Array.of(0xa0,0x0a)]
  for (const algorithm of ['crc32','crc32c','modbus']) {
    const crc = createCrc(algorithm)
    assert.equal(crc.hex().length, algorithm === 'modbus' ? 4 : 8)
    for (const chunk of chunks) crc.update(chunk)
    assert.equal(crc.hex(), crcText('你\n', algorithm))
  }
})
test('expected values are normalized, but malformed and oversized values are rejected', () => {
  assert.equal(normalizeCrcExpected(' 0xCbF43926 ', 'crc32'), 'CBF43926')
  assert.equal(normalizeCrcExpected('a', 'modbus'), '000A')
  assert.throws(() => normalizeCrcExpected('0xABCDD', 'modbus'))
  assert.throws(() => normalizeCrcExpected('0x', 'crc32'))
  assert.throws(() => normalizeCrcExpected('XYZ', 'crc32'))
  assert.throws(() => createCrc('invalid'))
})

test('all algorithms share each supplied chunk but keep independent states', () => {
  const crc = createCrcAll()
  const encode = new TextEncoder()
  crc.update(encode.encode('123'))
  crc.update(encode.encode('456789'))
  const expected = {crc32:'CBF43926',crc32c:'E3069283',modbus:'4B37'}
  assert.deepEqual(crc.hex(), expected)
  assert.deepEqual(crcTextAll('123456789'), expected)
})
