import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeImage, fitImage, imageKind, outputName } from '../src/core/image.mjs'

test('image size keeps aspect ratio, caps output, and does not upscale', () => {
  assert.deepEqual(fitImage(4000, 3000, 1000), { width: 1000, height: 750 })
  assert.deepEqual(fitImage(99, 200, 300), { width: 99, height: 200 })
  assert.deepEqual(fitImage(2000, 1, 1), { width: 1, height: 1 })
  assert.throws(() => fitImage(9000, 400, ''), /尺寸过大/)
  assert.throws(() => fitImage(1, 1, 0), /整数/)
  assert.throws(() => fitImage(1, 1, 1.5), /整数/)
})

test('only supported raster signatures are accepted and names reflect output format', () => {
  assert.equal(imageKind([137,80,78,71,13,10,26,10]), 'PNG')
  assert.equal(imageKind([255,216,255]), 'JPEG')
  assert.equal(imageKind(Buffer.from('RIFF0000WEBP')), 'WebP')
  assert.equal(imageKind(Buffer.from('GIF89a')), 'GIF')
  assert.equal(imageKind(Buffer.from('BM')), 'BMP')
  assert.equal(imageKind(Buffer.from('<svg')), null)
  assert.equal(outputName('cat.test.png', 'image/jpeg'), 'cat.test-converted.jpg')
  assert.equal(outputName('海报.jpeg', 'image/webp'), '海报-converted.webp')
})

test('JPEG gets a white background; lossless PNG omits quality; fallback blobs are rejected', async () => {
  let ops = []
  const ctx = { fillRect: (...args) => ops.push(['fill', ctx.fillStyle, ...args]), drawImage: (...args) => ops.push(['draw', ...args]) }
  const canvas = { getContext: () => ctx, toBlob: (cb, type, q) => { ops.push(['encode', type, q]); cb(new Blob(['x'], { type })) } }
  const bmp = { width: 200, height: 100 }
  const jpeg = await encodeImage(bmp, { mime: 'image/jpeg', maxEdge: 50, quality: 72 }, () => canvas)
  assert.equal(jpeg.width, 50)
  assert.deepEqual(ops, [['fill', '#fff', 0, 0, 50, 25], ['draw', bmp, 0, 0, 50, 25], ['encode', 'image/jpeg', 0.72]])
  assert.equal(canvas.width, 0)
  ops = []
  await encodeImage(bmp, { mime: 'image/png', maxEdge: '' }, () => canvas)
  assert.deepEqual(ops, [['draw', bmp, 0, 0, 200, 100], ['encode', 'image/png', undefined]])
  canvas.toBlob = (cb) => cb(new Blob(['x'], { type: 'image/png' }))
  await assert.rejects(encodeImage(bmp, { mime: 'image/webp', quality: 82 }, () => canvas), /不能导出 WebP/)
})

test('JPEG and WebP use a maximum of 90 percent quality', async () => {
  const bmp = { width: 10, height: 10 }
  for (const mime of ['image/jpeg', 'image/webp']) {
    let encodedQuality
    const makeCanvas = () => ({
      getContext: () => ({ fillRect() {}, drawImage() {} }),
      toBlob(cb, type, quality) {
        encodedQuality = quality
        cb(new Blob(['image'], { type }))
      },
    })
    await encodeImage(bmp, { mime, quality: 90 }, makeCanvas)
    assert.equal(encodedQuality, 0.9)
    await assert.rejects(encodeImage(bmp, { mime, quality: 91 }, makeCanvas), /90/)
    await assert.rejects(encodeImage(bmp, { mime, quality: 100 }, makeCanvas), /90/)
  }
})
