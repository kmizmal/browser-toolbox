import test from 'node:test'
import assert from 'node:assert/strict'
import { createMouseSampler, mouseEventSamples } from '../src/core/mousePolling.mjs'
test('estimates over a window, tolerates equal timestamps, ignores invalid times', () => {
  const sampler = createMouseSampler()
  for (const t of [0, 0, NaN, 100, -1, 200]) assert.equal(sampler.push(t), null)
  assert.deepEqual(sampler.push(300), { hz: 13, samples: 5, duration: 300 })
})
test('disconnect and long gaps break the sampling window', () => {
  const sampler = createMouseSampler()
  sampler.push(0); sampler.push(150)
  assert.equal(sampler.push(450), null)
  sampler.push(550); sampler.reset()
  for (const t of [600, 700, 800]) assert.equal(sampler.push(t), null)
  assert.deepEqual(sampler.push(900), { hz: 10, samples: 4, duration: 300 })
})
test('coalesced events replace rather than add to the parent event', () => {
  const points = [{ timeStamp: 15 }, { timeStamp: 16 }]
  const event = { timeStamp: 16, getCoalescedEvents: () => points }
  assert.deepEqual(mouseEventSamples(event), { points, coalesced: true })
  const fallback = { timeStamp: 17, getCoalescedEvents: () => [] }
  assert.deepEqual(mouseEventSamples(fallback), { points: [fallback], coalesced: false })
})
