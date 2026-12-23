import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BLOCK_SIZE,
  DEFAULT_DIFF_MODE,
  DEFAULT_DIFF_THRESHOLD,
  DEFAULT_SPLIT_DIRECTION,
  DIFF_MODES,
  MAX_DIFF_PIXELS,
  SPLIT_DIRECTIONS,
  diffImages,
  splitImagePair,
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

const reds = (data) => Array.from(data).filter((_, index) => index % 4 === 0)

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

test('exports split direction metadata and default', () => {
  assert.equal(DEFAULT_SPLIT_DIRECTION, 'columns')
  assert.deepEqual(SPLIT_DIRECTIONS, [
    { id: 'columns', label: '左右切分' },
    { id: 'rows', label: '上下切分' },
  ])
  assert.ok(Object.isFrozen(SPLIT_DIRECTIONS))
})

test('splitImagePair splits columns and rows into equal halves', () => {
  const pixels = solid(4, 2)
  for (let i = 0; i < 8; i++) pixels.set([i, i + 10, i + 20, 255], i * 4)
  const snapshot = pixels.slice()

  const columns = splitImagePair(pixels, 4, 2)
  assert.equal(columns.width, 2)
  assert.equal(columns.height, 2)
  assert.deepEqual(reds(columns.a), [0, 1, 4, 5])
  assert.deepEqual(reds(columns.b), [2, 3, 6, 7])
  assert.deepEqual(Array.from(columns.a.slice(0, 4)), [0, 10, 20, 255])
  assert.deepEqual(Array.from(columns.b.slice(0, 4)), [2, 12, 22, 255])

  const rows = splitImagePair(pixels, 4, 2, 'rows')
  assert.equal(rows.width, 4)
  assert.equal(rows.height, 1)
  assert.deepEqual(reds(rows.a), [0, 1, 2, 3])
  assert.deepEqual(reds(rows.b), [4, 5, 6, 7])
  assert.deepEqual(pixels, snapshot)
})

test('splitImagePair drops the center row or column for odd sizes', () => {
  const pixels = solid(5, 5)
  for (let i = 0; i < 25; i++) pixels.set([i, i, i, 255], i * 4)

  const columns = splitImagePair(pixels, 5, 5, 'columns')
  assert.equal(columns.width, 2)
  assert.equal(columns.height, 5)
  assert.deepEqual(reds(columns.a), [0, 1, 5, 6, 10, 11, 15, 16, 20, 21])
  assert.deepEqual(reds(columns.b), [3, 4, 8, 9, 13, 14, 18, 19, 23, 24])

  const rows = splitImagePair(pixels, 5, 5, 'rows')
  assert.equal(rows.width, 5)
  assert.equal(rows.height, 2)
  assert.deepEqual(reds(rows.a), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  assert.deepEqual(reds(rows.b), [15, 16, 17, 18, 19, 20, 21, 22, 23, 24])
})

test('splitImagePair rejects invalid sizes and directions', () => {
  const pixels = solid(2, 2)
  assert.throws(() => splitImagePair(pixels, 0, 2), /尺寸/)
  assert.throws(() => splitImagePair(new Uint8ClampedArray(4), 2, 2), /像素数据/)
  assert.throws(() => splitImagePair(pixels, 2, 2, 'diagonal'), /切分方向/)
  assert.throws(() => splitImagePair(solid(1, 2), 1, 2, 'columns'), /太小/)
  assert.throws(() => splitImagePair(solid(2, 1), 2, 1, 'rows'), /太小/)
  const snapshot = pixels.slice()
  splitImagePair(pixels, 2, 2)
  assert.deepEqual(pixels, snapshot)
})
