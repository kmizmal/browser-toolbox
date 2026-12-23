import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BLOCK_SIZE,
  DEFAULT_DIFF_MODE,
  DEFAULT_DIFF_THRESHOLD,
  DIFF_MODES,
  MAX_DIFF_PIXELS,
  diffImages,
} from '../src/core/imageDiff.mjs'

function solid(width, height, rgb = [0, 0, 0]) {
  const [r, g, b] = rgb
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
    data[i + 3] = 255
  }
  return data
}

function setPixel(data, width, x, y, [r, g, b]) {
  const i = (y * width + x) * 4
  data[i] = r
  data[i + 1] = g
  data[i + 2] = b
  data[i + 3] = 255
}

test('exports mode metadata and the documented limits', () => {
  assert.equal(DEFAULT_DIFF_MODE, 'pixel')
  assert.equal(DEFAULT_DIFF_THRESHOLD, 24)
  assert.equal(BLOCK_SIZE, 8)
  assert.equal(MAX_DIFF_PIXELS, 16_000_000)
  assert.deepEqual(DIFF_MODES, [
    { id: 'pixel', label: '逐像素' },
    { id: 'block', label: '分块均值' },
  ])
  assert.ok(Object.isFrozen(DIFF_MODES))
})

test('identical images produce no regions', () => {
  const a = solid(20, 20)
  const result = diffImages(a, a.slice(), 20, 20)
  assert.equal(result.count, 0)
  assert.deepEqual(result.regions, [])
})

test('pixel mode uses the largest RGB channel delta and strict threshold', () => {
  const a = solid(30, 30), b = a.slice()
  setPixel(b, 30, 10, 10, [24, 0, 0])
  assert.equal(diffImages(a, b, 30, 30).count, 0)
  setPixel(b, 30, 10, 10, [25, 0, 0])
  const result = diffImages(a, b, 30, 30)
  assert.equal(result.count, 1)
  assert.deepEqual(result.regions[0], { x: 6, y: 6, width: 9, height: 9 })
  assert.equal(diffImages(a, b, 30, 30, { threshold: 0 }).count, 1)
  assert.equal(diffImages(a, b, 30, 30, { threshold: 255 }).count, 0)

  const transparent = a.slice()
  transparent[(10 * 30 + 10) * 4 + 3] = 0
  assert.equal(diffImages(a, transparent, 30, 30).count, 0)
})

test('diagonal pixels join, nearby boxes merge and regions are sorted', () => {
  const a = solid(48, 48)
  let b = a.slice(); setPixel(b, 48, 5, 5, [255, 0, 0]); setPixel(b, 48, 6, 6, [255, 0, 0])
  let result = diffImages(a, b, 48, 48)
  assert.equal(result.count, 1)
  assert.deepEqual(result.regions[0], { x: 1, y: 1, width: 10, height: 10 })

  b = a.slice(); setPixel(b, 48, 20, 20, [255, 0, 0]); setPixel(b, 48, 27, 20, [255, 0, 0])
  result = diffImages(a, b, 48, 48)
  assert.equal(result.count, 1)
  assert.deepEqual(result.regions[0], { x: 16, y: 16, width: 16, height: 9 })

  b = a.slice(); setPixel(b, 48, 40, 30, [255, 0, 0]); setPixel(b, 48, 2, 2, [255, 0, 0])
  result = diffImages(a, b, 48, 48)
  assert.equal(result.count, 2)
  assert.ok(result.regions[0].y < result.regions[1].y)
})

test('block mode compares 8x8 average colors and ignores canceling noise', () => {
  const a = solid(32, 32), b = a.slice()
  setPixel(b, 32, 1, 1, [255, 0, 0])
  assert.equal(diffImages(a, b, 32, 32).count, 1)
  assert.equal(diffImages(a, b, 32, 32, { mode: 'block' }).count, 0)
  const result = diffImages(a, b, 32, 32, { mode: 'block', threshold: 3 })
  assert.equal(result.count, 1)
  assert.deepEqual(result.regions[0], { x: 0, y: 0, width: 12, height: 12 })

  const c = solid(16, 16, [100, 100, 100]), d = c.slice()
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = 100 + (x < 4 ? 60 : -60)
    d.set([v, v, v, 255], (y * 16 + x) * 4)
  }
  assert.equal(diffImages(c, d, 16, 16).count, 1)
  assert.equal(diffImages(c, d, 16, 16, { mode: 'block' }).count, 0)
})

test('invalid inputs throw and inputs are not mutated', () => {
  const a = solid(2, 2), b = a.slice()
  assert.throws(() => diffImages(a, b, 0, 2), /尺寸/)
  assert.throws(() => diffImages(a, new Uint8ClampedArray(4), 2, 2), /像素数据/)
  assert.throws(() => diffImages(a, b, 2, 2, { mode: 'other' }), /比较方式/)
  assert.throws(() => diffImages(a, b, 2, 2, { threshold: 256 }), /容差/)
  const snapshotA = a.slice(), snapshotB = b.slice()
  diffImages(a, b, 2, 2)
  assert.deepEqual(a, snapshotA)
  assert.deepEqual(b, snapshotB)
})
