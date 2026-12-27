import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { prepareZXingModule } from 'zxing-wasm'
import { generateCode, normalizeCode, scanCandidates, createRevisionGuard, scanCodes } from '../src/core/barcode.mjs'

const wasm = new URL(import.meta.resolve('zxing-wasm/full/zxing_full.wasm'))
prepareZXingModule({ overrides: { wasmBinary: readFileSync(wasm) } })

test('retail codes preserve leading zeros and verify or supply the check digit', () => {
  for (const [format, code] of [['EAN13', '4006381333931'], ['EAN8', '96385074'], ['UPCA', '036000291452']]) {
    assert.equal(normalizeCode(format, code.slice(0, -1)), code)
    assert.equal(normalizeCode(format, code), code)
    assert.throws(() => normalizeCode(format, code.slice(0, -1) + '0'), /校验位/)
    assert.throws(() => normalizeCode(format, code.slice(2)), /位数字/)
    assert.throws(() => normalizeCode(format, 'x' + code.slice(1)), /位数字/)
  }
})

test('invalid or oversized values are rejected, never silently trimmed or truncated', () => {
  assert.throws(() => normalizeCode('QRCode', ''), /内容/)
  assert.throws(() => normalizeCode('QRCode', '中'.repeat(1000)), /过长/)
  assert.throws(() => normalizeCode('QRCode', 'a\0b'), /空字符/)
  assert.throws(() => normalizeCode('Code128', '中文'), /ASCII/)
  assert.throws(() => normalizeCode('Code128', 'A\nB'), /ASCII/)
  assert.throws(() => normalizeCode('Code128', 'A'.repeat(81)), /80/)
  assert.throws(() => normalizeCode('unknown', 'anything'), /不支持/)
})

for (const [format, text, expected = text] of [
  ['QRCode', ' 中文\nhttps://example.com/?a=1&b=2 🧭 '],
  ['Code128', ' BOX-42/004 '],
  ['EAN13', '400638133393', '4006381333931'],
  ['EAN8', '96385074'],
  ['UPCA', '03600029145', '036000291452'],
]) {
  test(`${format}: the downloadable PNG scans back to the original content`, async () => {
    const png = await generateCode(format, text)
    assert.equal(png.type, 'image/png')
    const code = { format, text: expected }
    const expectedCodes = format === 'UPCA'
      ? [code, { format: 'EAN13', text: '0036000291452' }]
      : [code]
    assert.deepEqual(await scanCodes(png), expectedCodes)
  })
}

test('revision guards invalidate stale output without affecting a later task', () => {
  const guard = createRevisionGuard()
  const oldTask = guard.next()
  guard.invalidate()
  assert.equal(guard.isCurrent(oldTask), false)
  const newTask = guard.next()
  assert.equal(guard.isCurrent(newTask), true)
  assert.equal(guard.isCurrent(oldTask), false)
})

test('ambiguous UPC-A results expose both copyable number candidates', () => {
  assert.deepEqual(scanCandidates({ format: 'UPCA', text: '036000291452', ean13: '0036000291452' }), [
    { format: 'UPCA', text: '036000291452' },
    { format: 'EAN13', text: '0036000291452' },
  ])
})


test('a blank camera frame does not produce a result', async () => {
  const frame = { width: 100, height: 80, data: new Uint8ClampedArray(100 * 80 * 4).fill(255) }
  assert.deepEqual(await scanCodes(frame), [])
})
