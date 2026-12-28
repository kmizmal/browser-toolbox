import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBarcodeController } from '../src/core/barcodeController.mjs'

test('scan result textareas expose an accessible label for screen readers', () => {
  const source = readFileSync(new URL('../src/components/BarcodeTools.vue', import.meta.url), 'utf8')
  assert.match(source, /<textarea readonly[^>]*:aria-label=/)
})

const image = new File(['png'], 'label.png', { type: 'image/png' })
const codes = [{ format: 'QRCode', text: 'local-only' }]

function setup(overrides = {}) {
  const state = { result: null, results: [], error: '', scanBusy: false, cameraBusy: false }
  const urls = []
  const revoked = []
  const controller = createBarcodeController({
    state,
    createImage: async () => new Blob(['png'], { type: 'image/png' }),
    scanFile: async () => codes,
    openCamera: () => null,
    createUrl: blob => {
      const url = `blob:test-${urls.length + 1}`
      urls.push(url)
      return url
    },
    revokeUrl: url => revoked.push(url),
    ...overrides,
  })
  return { state, controller, urls, revoked }
}

test('generation snapshots QR settings without passing any options to linear barcodes', async () => {
  const requests = []
  const { controller } = setup({
    createImage: async (...args) => {
      await Promise.resolve()
      requests.push(args)
      return new Blob(['image'])
    },
  })
  const options = { size: 257, ecLevel: 'Q' }
  const pending = controller.generate('QRCode', 'first', options)
  options.size = 128
  await pending
  await controller.generate('Code128', 'BOX-42', options)
  await controller.generate('QRCode', 'legacy')
  assert.deepEqual(requests, [
    ['QRCode', 'first', { size: 257, ecLevel: 'Q' }],
    ['Code128', 'BOX-42'],
    ['QRCode', 'legacy'],
  ])
})

test('invalidating a configured QR suppresses late success and failure without cancelling a scan', async () => {
  const scanGate = Promise.withResolvers()
  let imageGate
  const { state, controller, urls, revoked } = setup({
    createImage: () => imageGate ? imageGate.promise : new Blob(['ready']),
    scanFile: () => scanGate.promise,
  })
  const scan = controller.scanImage(image)
  await controller.generate('QRCode', 'ready', { size: 512 })
  controller.invalidateGeneration()
  assert.deepEqual(revoked, ['blob:test-1'])
  for (const outcome of ['resolve', 'reject']) {
    imageGate = Promise.withResolvers()
    const task = controller.generate('QRCode', 'old', { size: 257 })
    controller.invalidateGeneration()
    if (outcome === 'resolve') imageGate.resolve(new Blob(['late']))
    else imageGate.reject(new Error('late failure'))
    await task
    assert.equal(state.error, '')
    assert.equal(state.result, null)
    assert.deepEqual(urls, ['blob:test-1'])
    assert.equal(state.scanBusy, true)
  }
  scanGate.resolve(codes)
  await scan
  assert.deepEqual(state.results, codes)
  assert.equal(state.scanBusy, false)
})

test('editing revokes an existing PNG and a pending generation cannot install it', async () => {
  const gate = Promise.withResolvers()
  let created = 0
  const { state, controller, revoked } = setup({
    createImage: () => gate.promise,
    createUrl: () => { created++; return 'blob:late' },
  })
  const pending = controller.generate('QRCode', 'old')
  controller.invalidateGeneration()
  gate.resolve(new Blob(['old']))
  await pending
  assert.equal(state.result, null)
  assert.equal(created, 0)

  const ready = setup()
  await ready.controller.generate('QRCode', 'first')
  assert.equal(ready.state.result.filename, 'barcode-qrcode.png')
  ready.controller.invalidateGeneration()
  assert.equal(ready.state.result, null)
  assert.deepEqual(ready.revoked, ['blob:test-1'])
})

test('a newer generation supersedes an earlier pending result without using the new format', async () => {
  const first = Promise.withResolvers(), second = Promise.withResolvers()
  let call = 0
  const { state, controller, revoked } = setup({ createImage: () => (++call === 1 ? first.promise : second.promise) })
  const old = controller.generate('QRCode', 'old')
  const fresh = controller.generate('Code128', 'new')
  second.resolve(new Blob(['new']))
  await fresh
  first.resolve(new Blob(['old']))
  await old
  assert.equal(state.result.filename, 'barcode-code128.png')
  assert.equal(revoked.length, 0)

  await controller.generate('QRCode', 'again')
  assert.deepEqual(revoked, ['blob:test-1'])
})

test('generating does not cancel an image scan or leave scanBusy stuck', async () => {
  const pending = Promise.withResolvers()
  const { state, controller } = setup({ scanFile: () => pending.promise })
  const scan = controller.scanImage(image)
  assert.equal(state.scanBusy, true)
  await controller.generate('QRCode', 'independent')
  assert.equal(state.scanBusy, true)
  assert.ok(state.result.url)
  pending.resolve(codes)
  await scan
  assert.equal(state.scanBusy, false)
  assert.deepEqual(state.results, codes)
  assert.ok(state.result.url)
})

test('starting the camera cancels a slow image decode so it cannot replace camera output', async () => {
  const pending = Promise.withResolvers()
  let callbacks
  const scanner = { stopped: 0, stop() { this.stopped++ }, async start() {} }
  const { state, controller } = setup({
    scanFile: () => pending.promise,
    openCamera: value => { callbacks = value; return scanner },
  })
  const scan = controller.scanImage(image)
  await controller.startCamera()
  assert.equal(state.cameraBusy, true)
  assert.equal(state.scanBusy, false)
  pending.resolve(codes)
  await scan
  assert.deepEqual(state.results, [])
  assert.equal(state.error, '')

  const cameraCodes = [{ format: 'EAN13', text: '4006381333931' }]
  callbacks.onResult(cameraCodes)
  assert.equal(state.cameraBusy, false)
  assert.deepEqual(state.results, cameraCodes)
  assert.equal(scanner.stopped, 1)
})

test('stopping or clearing makes late camera callbacks inert and releases the active scanner', async () => {
  let callbacks
  const scanner = { stopped: 0, stop() { this.stopped++ }, async start() {} }
  const { state, controller, revoked } = setup({ openCamera: value => { callbacks = value; return scanner } })
  await controller.generate('QRCode', 'shown')
  await controller.startCamera()
  controller.clearAll()
  assert.equal(scanner.stopped, 1)
  assert.equal(state.cameraBusy, false)
  callbacks.onResult(codes)
  callbacks.onError('late error')
  assert.deepEqual(state.results, [])
  assert.equal(state.error, '')
  assert.equal(state.result, null)
  assert.deepEqual(revoked, ['blob:test-1'])
})

test('camera errors are shown and release the busy state', async () => {
  let callbacks
  const scanner = { stop() {}, async start() { callbacks.onError('没有摄像头权限，请选择图片。') } }
  const { state, controller } = setup({ openCamera: value => { callbacks = value; return scanner } })
  await controller.startCamera()
  assert.equal(state.cameraBusy, false)
  assert.match(state.error, /权限/)
})
