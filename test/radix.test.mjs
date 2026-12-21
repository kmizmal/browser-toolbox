import test from 'node:test'
import assert from 'node:assert/strict'
import { convertRadix, MAX_RADIX_DIGITS, MAX_FRACTION_DIGITS } from '../src/core/radix.mjs'
const out = (input, from, to) => convertRadix(input, from, to).value

test('converts very large integers exactly and supports 2–36', () => {
  assert.equal(out('9007199254740993'), '20000000000001')
  for (const base of [2, 4, 8, 10, 16, 32, 36]) assert.equal(out(out('9007199254740993', 10, base), base, 10), '9007199254740993')
  assert.equal(out('z', 36, 10), '35')
  assert.equal(out(' -0XaF ', 16, 2), '-10101111')
  assert.equal(out('+0b01', 2, 10), '1')
  assert.equal(out('-0o00', 8, 2), '0')
})

test('uses exact rational arithmetic for terminating, repeating and tiny fractions', () => {
  assert.deepEqual(convertRadix('255.5'), { value:'ff.8', approximate:false })
  assert.equal(out('-0xA.8', 16, 10), '-10.5')
  assert.equal(out('0.z', 36, 36), '0.z')
  assert.deepEqual(convertRadix('0.1', 3, 10), { value:'0.' + '3'.repeat(MAX_FRACTION_DIGITS), approximate:true })
  assert.equal(convertRadix('0.1', 10, 2).value.length, MAX_FRACTION_DIGITS + 2)
  assert.equal(convertRadix('-1e-4096', 10, 2).approximate, true)
})

test('supports bounded decimal exponents and validates invalid inputs', () => {
  assert.equal(out('1.25e+2', 10, 10), '125')
  assert.equal(out('.125e-1', 10, 10), '0.0125')
  assert.equal(out('1e2', 16, 16), '1e2')
  for (const [value, base] of [['',10],['-',10],['0x',16],['0o14',16],['0x7',10],['1_2',10],['1 2',10],['9',8],['2',2],['2..2',10],['1e',10],['1e4097',10],['1e4096',10],['- 1',10],['1',37]]) assert.throws(() => convertRadix(value, base))
  assert.equal(out('f'.repeat(MAX_RADIX_DIGITS),16,2).length, MAX_RADIX_DIGITS * 4)
  assert.throws(() => convertRadix('f'.repeat(MAX_RADIX_DIGITS + 1),16))
})
