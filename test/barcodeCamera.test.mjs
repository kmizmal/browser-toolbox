import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCameraScanner } from '../src/core/barcodeCamera.mjs'

const match = [{ format: 'QRCode', text: 'sample' }]

function camera({ scan = async () => match, request } = {}) {
  const track = Object.assign(new EventTarget(), {
    readyState: 'live',
    stop() { this.readyState = 'ended' },
  })
  const stream = { getTracks: () => [track] }
  const video = { srcObject: null, async play() {} }
  const results = [], errors = []
  const scanner = createCameraScanner({
    video, scan,
    mediaDevices: { getUserMedia: async constraints => {
      assert.equal(constraints.audio, false)
      assert.equal(constraints.video.facingMode.ideal, 'environment')
      return request ? request(stream) : stream
    } },
    onResult: codes => results.push(codes), onError: message => errors.push(message),
  })
  return { ...scanner, video, track, results, errors }
}

test('a successful scan stops the stream and reports one result', async () => {
  const c = camera()
  await c.start()
  assert.deepEqual(c.results, [match])
  assert.equal(c.track.readyState, 'ended')
  assert.equal(c.video.srcObject, null)
  assert.deepEqual(c.errors, [])
})

test('permission granted after cancellation releases the new stream immediately', async () => {
  const gate = Promise.withResolvers()
  const c = camera({ request: async stream => { await gate.promise; return stream } })
  const pending = c.start()
  c.stop()
  gate.resolve()
  await pending
  assert.equal(c.track.readyState, 'ended')
  assert.equal(c.video.srcObject, null)
  assert.deepEqual(c.results, [])
  assert.deepEqual(c.errors, [])
})

test('a frame finishing after stop cannot overwrite a newer result', async () => {
  const begun = Promise.withResolvers(), frame = Promise.withResolvers()
  const c = camera({ scan: () => { begun.resolve(); return frame.promise } })
  const pending = c.start()
  await begun.promise
  c.stop()
  assert.equal(c.track.readyState, 'ended')
  frame.resolve(match)
  await pending
  assert.deepEqual(c.results, [])
  assert.deepEqual(c.errors, [])
})

test('an empty frame keeps scanning until the camera disconnects', async () => {
  const c = camera({ scan: async () => [] })
  await c.start()
  assert.equal(c.track.readyState, 'live')
  c.track.dispatchEvent(new Event('ended'))
  assert.equal(c.video.srcObject, null)
  assert.match(c.errors[0], /中断|断开|已停止/)
  assert.deepEqual(c.results, [])
})

test('a denial is actionable and a decoding failure releases the camera', async () => {
  const denied = camera({ request: () => { throw new DOMException('no', 'NotAllowedError') } })
  await denied.start()
  assert.match(denied.errors[0], /权限|允许/)
  assert.equal(denied.video.srcObject, null)
  const failed = camera({ scan: async () => { throw new Error('decode') } })
  await failed.start()
  assert.equal(failed.track.readyState, 'ended')
  assert.equal(failed.errors.length, 1)
})
