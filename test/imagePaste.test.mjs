import test from 'node:test'
import assert from 'node:assert/strict'
import { pastedImage, listenForImagePaste } from '../src/core/imagePaste.mjs'

const image = new File(['bytes'], 'clipboard.png', { type:'image/png' })
const pdf = new File(['bytes'], 'test.pdf', { type:'application/pdf' })
const item = (file, kind = 'file') => ({ kind, getAsFile: () => file })

test('paste finds the first actual image File, using data files as fallback', () => {
  assert.equal(pastedImage({ clipboardData:{ items:[item(null),item(pdf),item(image)] } }), image)
  assert.equal(pastedImage({ clipboardData:{ files:[pdf,image] } }), image)
  assert.equal(pastedImage({ clipboardData:{ items:[item(image,'string')] } }), null)
  assert.equal(pastedImage({ clipboardData:{ files:[{type:'image/png'}] } }), null)
})
test('paste never intercepts text editors, handled events, or text/HTML only', () => {
  const clipboardData = { files:[image] }
  for (const target of [{isContentEditable:true}, {closest:() => true}])
    assert.equal(pastedImage({ target, clipboardData }), null)
  assert.equal(pastedImage({ defaultPrevented:true,clipboardData }), null)
  assert.equal(pastedImage({ clipboardData:{ types:['text/plain','text/html'] } }), null)
})
test('listener handles only enabled image pastes and detaches on cleanup', () => {
  const target = new EventTarget()
  const loaded = []
  let enabled = false
  const stop = listenForImagePaste(target, file => loaded.push(file), () => enabled)
  const paste = () => {
    const event = new Event('paste', { cancelable:true })
    Object.defineProperty(event,'clipboardData',{ value:{ files:[image] } })
    return target.dispatchEvent(event)
  }
  assert.equal(paste(), true)
  enabled = true
  assert.equal(paste(), false)
  stop()
  assert.equal(paste(), true)
  assert.deepEqual(loaded, [image])
})
