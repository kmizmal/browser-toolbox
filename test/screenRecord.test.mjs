import test from 'node:test'
import assert from 'node:assert/strict'
import { createRecordBuffer, recorderOptions, recordExtension } from '../src/core/screenRecord.mjs'

test('recording format prefers WebM and allows browser default', () => {
  const supported = (...types) => ({isTypeSupported: t => types.includes(t)})
  assert.deepEqual(recorderOptions(supported('video/webm','video/mp4'), false), {mimeType:'video/webm'})
  assert.deepEqual(recorderOptions(supported('video/webm;codecs=vp8,opus'), true), {mimeType:'video/webm;codecs=vp8,opus'})
  assert.deepEqual(recorderOptions(supported('video/mp4'), true), {mimeType:'video/mp4'})
  assert.equal(recorderOptions({}, true), undefined)
  assert.equal(recordExtension('video/webm;codecs=vp8'), 'webm')
  assert.equal(recordExtension('video/mp4'), 'mp4')
  assert.equal(recordExtension(''), 'bin')
})

test('bounded chunks preserve order and actual MIME; oversized recordings are discarded', async () => {
  const sink = createRecordBuffer(4)
  assert.equal(sink.finish(), null)
  assert.equal(sink.add(new Blob([], {type:'video/mp4'})), true)
  assert.equal(sink.add(new Blob(['ab'], {type:'video/webm'})), true)
  assert.equal(sink.add(new Blob(['cd'])), true)
  assert.equal(sink.finish('video/mp4').type, 'video/webm')
  assert.equal(await sink.finish().text(), 'abcd')
  assert.equal(sink.add(new Blob(['e'])), false)
  assert.equal(sink.exceeded, true)
  assert.equal(sink.finish(), null)
  assert.equal(sink.add(new Blob(['a'])), false)
})

import { readFileSync } from 'node:fs'
import * as core from '../src/core/screenRecord.mjs'

function screenHarness() {
  const script = readFileSync(new URL('../src/components/ScreenRecordTools.vue', import.meta.url), 'utf8')
    .split('<script setup>')[1].split('</script>')[0].replace(/^import .*$/gm, '')
  const revoked = []
  const calls = []
  const track = { readyState:'live', stops:0, stop() { this.stops++; this.readyState = 'ended' }, addEventListener(_event, cb) { this.ended = cb } }
  const stream = { getTracks:() => [track], getVideoTracks:() => [track], getAudioTracks:() => [] }
  let onUnmount
  let recorder
  let nextRejection
  let pendingResolve
  let usePending = false
  class FakeRecorder {
    static isTypeSupported = () => true
    mimeType = 'video/webm'
    state = 'inactive'
    constructor() { recorder = this }
    start() { this.state = 'recording' }
    stop() {
      this.state = 'inactive'
      queueMicrotask(() => {
        this.ondataavailable?.({ data:new Blob(['demo'], {type:this.mimeType}) })
        this.onstop?.()
      })
    }
  }
  const globals = {
    ...core, ref: value => ({ value }), computed: fn => ({ get value() { return fn() } }),
    onBeforeUnmount: cb => { onUnmount = cb },
    window: { isSecureContext: true },
    navigator: { mediaDevices: { getDisplayMedia: () => { throw Error('not initialized') } } },
    MediaRecorder: FakeRecorder,
    URL: { createObjectURL(blob) { calls.push(blob); return 'blob:fake' }, revokeObjectURL(value) { revoked.push(value) } },
  }
  globals.navigator.mediaDevices.getDisplayMedia = options => {
    calls.push(options)
    if (usePending) return new Promise(resolve => { pendingResolve = resolve })
    return nextRejection ? Promise.reject(nextRejection) : Promise.resolve(stream)
  }
  const view = new Function(...Object.keys(globals), script + '\nreturn { start, stop, audio, state, note, error, url, download }')(...Object.values(globals))
  return { view, track, calls, revoked, unmount:() => onUnmount(), error:() => recorder.onerror(),
    reject: value => { nextRejection = value },
    defer:() => { usePending = true }, resolve:() => pendingResolve(stream) }
}

test('recorder starts only on click; browser stop sharing finalizes preview and unmount releases it', async () => {
  const h = screenHarness()
  assert.equal(h.calls.length, 0)
  assert.equal(h.view.audio.value, false)
  await h.view.start()
  assert.deepEqual(h.calls[0], { video:true, audio:false })
  assert.equal(h.view.state.value, 'recording')
  h.track.ended()
  await Promise.resolve()
  assert.equal(h.track.stops > 0, true)
  assert.equal(h.view.download.value, 'screen-recording.webm')
  assert.equal(await h.calls[1].text(), 'demo')
  h.unmount()
  assert.deepEqual(h.revoked, ['blob:fake'])
})

test('recorder reports missing audio, discards failures, and closes late permission after leaving', async () => {
  const h = screenHarness()
  h.view.audio.value = true
  await h.view.start()
  assert.deepEqual(h.calls[0], { video:true, audio:true })
  assert.match(h.view.note.value, /仅录制画面/)
  h.error()
  await Promise.resolve()
  assert.equal(h.view.state.value, 'idle')
  assert.equal(h.view.url.value, '')
  assert.match(h.view.error.value, /录制失败/)
  h.unmount()

  const denied = screenHarness()
  denied.reject({ name:'NotAllowedError' })
  await denied.view.start()
  assert.match(denied.view.error.value, /取消共享/)
  denied.unmount()

  const late = screenHarness()
  late.defer()
  const request = late.view.start()
  late.unmount()
  late.resolve()
  await request
  assert.equal(late.track.stops, 1)
  assert.equal(late.view.url.value, '')
})

test('manual stop flushes recorder output and stops the screen track', async () => {
  const h = screenHarness()
  await h.view.start()
  h.view.stop()
  await Promise.resolve()
  assert.equal(h.view.state.value, 'idle')
  assert.equal(h.track.stops > 0, true)
  assert.equal(h.view.url.value, 'blob:fake')
  h.unmount()
})
