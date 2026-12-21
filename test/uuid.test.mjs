import test from 'node:test'
import assert from 'node:assert/strict'
import { generateUuids, MAX_UUID_COUNT } from '../src/core/uuid.mjs'

test('generates the requested number of lowercase UUID v4 values', () => {
  const values = generateUuids(12)
  assert.equal(values.length, 12)
  for (const uuid of values) assert.match(uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

test('fallback sets version and variant bits in each value', () => {
  const fakeCrypto = { getRandomValues: bytes => bytes.fill(255) }
  assert.deepEqual(generateUuids(2, fakeCrypto), Array(2).fill('ffffffff-ffff-4fff-bfff-ffffffffffff'))
  assert.equal(generateUuids(MAX_UUID_COUNT, fakeCrypto).length, MAX_UUID_COUNT)
})

test('rejects invalid counts and does not fall back to insecure randomness', () => {
  for (const count of [0, -1, 1.5, '2', NaN, MAX_UUID_COUNT + 1]) assert.throws(() => generateUuids(count, {}), RangeError)
  assert.throws(() => generateUuids(1, {}))
})
