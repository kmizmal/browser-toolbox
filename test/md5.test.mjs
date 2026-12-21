import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { md5, md5Text } from '../src/core/md5.mjs'

test('MD5 uses known RFC 1321 text vectors', () => {
  for (const [input, expected] of [
    ['', 'd41d8cd98f00b204e9800998ecf8427e'],
    ['a', '0cc175b9c0f1b6a831c399e269772661'],
    ['abc', '900150983cd24fb0d6963f7d28e17f72'],
    ['message digest', 'f96b697d7cb7938d525a2f31aaf161d0'],
    ['abcdefghijklmnopqrstuvwxyz', 'c3fcd3d76192e4007dfb496cca67e13b'],
    ['ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', 'd174ab98d277d9f5a5611c2c9f419d9f']
  ]) assert.equal(md5Text(input), expected)
})

test('MD5 matches Node for padding boundaries, UTF-8, and binary data', () => {
  for (const n of [55,56,57,63,64,65,120,128]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => i * 237)
    assert.equal(md5(bytes), createHash('md5').update(bytes).digest('hex'))
  }
  for (const input of ['你好🌏', '\uFEFF UTF-8 \n', 'x'.repeat(100_000)]) {
    assert.equal(md5Text(input), createHash('md5').update(input).digest('hex'))
  }
})
