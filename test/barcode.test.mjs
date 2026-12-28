import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { prepareZXingModule, readBarcodes } from 'zxing-wasm'
import { generateCode, normalizeCode, scanCandidates, createRevisionGuard, scanCodes } from '../src/core/barcode.mjs'
import { qrDefaults, qrColorWarning } from '../src/core/qrOptions.mjs'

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

// Node has no canvas. Capture only the drawing surface; ZXing encodes and reads real pixels.
async function drawQr(text, options) {
  let frame
  const canvas = {
    getContext() {
      const { width, height } = this
      const data = new Uint8ClampedArray(width * height * 4)
      frame = { width, height, data }
      return {
        fillRect(x, y, w, h) {
          const rgba = this.fillStyle.slice(1).match(/../g).map(pair => parseInt(pair, 16))
          rgba.push(255)
          for (let row = y; row < y + h; row++) {
            for (let col = x; col < x + w; col++) data.set(rgba, (row * width + col) * 4)
          }
        },
      }
    },
    toBlob(done, type) { done(new Blob([], { type })) },
  }
  globalThis.document = { createElement: () => canvas }
  try {
    const blob = await generateCode('QRCode', text, options)
    assert.equal(blob.type, 'image/png')
    assert.ok(frame, 'configured QR must use the requested drawing surface')
    return frame
  } finally {
    delete globalThis.document
  }
}

const qrText = 'cross-check QR settings 0123456789'

test('QR defaults generate a 512 px M symbol; close colors warn but remain usable', async () => {
  assert.deepEqual(qrDefaults, { size: 512, ecLevel: 'M', margin: 4, foreground: '#000000', background: '#ffffff' })
  assert.equal(qrColorWarning('#000000', '#ffffff'), '')
  assert.match(qrColorWarning('#aabbcc', '#aabbcd'), /对比度/)
  const frame = await drawQr(qrText, {})
  assert.equal(frame.width, 512)
  assert.equal((await readBarcodes(frame))[0].ecLevel, 'M')
  await drawQr('close', { foreground: '#aabbcc', background: '#aabbcd' })
})

test('QR sizes and margins accept both inclusive limits', async () => {
  for (const [size, margin] of [[128, 4], [2048, 16]]) {
    const { width, height } = await drawQr('limits', { size, margin })
    assert.deepEqual([width, height], [size, size])
  }
})

test('invalid QR settings are rejected rather than rounded, coerced or silently replaced', async () => {
  for (const [key, invalid, message] of [
    ['size', [127, 2049, 512.5, '', null, '512', NaN], /尺寸/],
    ['margin', [3, 17, 4.5, '', null, '4', NaN], /边距/],
    ['ecLevel', ['X', 'h', '', null], /纠错/],
    ['foreground', ['#fff', '#12345678', '', null], /颜色/],
    ['background', ['#ggffff', 'ffffff', '', null], /颜色/],
  ]) {
    for (const value of invalid) {
      await assert.rejects(generateCode('QRCode', 'x', { [key]: value }), message, `${key}=${value}`)
    }
  }
  await assert.rejects(generateCode('QRCode', 'x', { foreground: '#aabbcc', background: '#AABBCC' }), /相同/)
})

test('the selected QR correction level survives a round trip through the rendered pixels', async () => {
  for (const ecLevel of ['L', 'M', 'Q', 'H']) {
    const [code] = await readBarcodes(await drawQr(qrText, { ecLevel }))
    assert.equal(code.text, qrText)
    assert.equal(code.ecLevel, ecLevel)
  }
})

test('odd-size QR snapshots colors and centers whole modules inside the quiet zone', async () => {
  const options = { size: 301, margin: 6, ecLevel: 'H', foreground: '#123456', background: '#F0F8FF' }
  const pending = drawQr(qrText, options)
  Object.assign(options, { size: 128, margin: 4, ecLevel: 'L', foreground: '#000000' })
  const { width, height, data } = await pending
  assert.deepEqual([width, height], [301, 301])
  // The H fixture has 33 modules. Six pixels per module leave 51 px on top/left and 52 on bottom/right.
  const pixels = new DataView(data.buffer)
  const ink = 0x123456ff, paper = 0xf0f8ffff
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pixel = pixels.getUint32((y * width + x) * 4)
      assert.ok(pixel === ink || pixel === paper)
      if (x < 51 || y < 51 || x >= 249 || y >= 249) assert.equal(pixel, paper)
    }
  }
  const at = (x, y) => pixels.getUint32((y * width + x) * 4)
  assert.equal(at(51, 51), ink)
  assert.equal(at(248, 51), ink)
  assert.equal(at(51, 248), ink)
  assert.equal(at(56, 56), ink)
  assert.equal(at(57, 57), paper)
})

test('payloads beyond the selected correction capacity suggest reducing content or correction', async () => {
  await assert.rejects(generateCode('QRCode', 'a'.repeat(1500), { ecLevel: 'H' }), /缩短内容.*纠错/)
})

test('a dense QR fails clearly when even one pixel per module cannot fit', async () => {
  await assert.rejects(generateCode('QRCode', 'a'.repeat(1000), { size: 128, margin: 4 }), /尺寸.*小/)
})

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
