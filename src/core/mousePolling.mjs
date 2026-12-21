export function createMouseSampler() {
  let first = null
  let last = null
  let count = 0
  function reset() { first = null; last = null; count = 0 }
  function push(t) {
    if (!Number.isFinite(t) || (last !== null && t < last)) return null
    if (last !== null && t - last > 200) reset()
    first ??= t
    last = t
    count++
    const elapsed = t - first
    if (elapsed < 300) return null
    const result = { hz: Math.round((count - 1) * 1000 / elapsed), samples: count, duration: Math.round(elapsed) }
    first = t
    count = 1
    return result
  }
  return { push, reset }
}

export function mouseEventSamples(event) {
  const batch = event.getCoalescedEvents?.() || []
  return { points: batch.length ? batch : [event], coalesced: batch.length > 0 }
}
