import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyTheme,
  nextTheme,
  readStoredTheme,
  resolveTheme,
  THEME_COLORS,
  THEME_STORAGE_KEY,
  writeStoredTheme,
} from '../src/core/theme.mjs'

test('stored theme wins and otherwise the system preference decides', () => {
  assert.equal(resolveTheme('light', false), 'light')
  assert.equal(resolveTheme('dark', true), 'dark')
  assert.equal(resolveTheme(null, true), 'light')
  assert.equal(resolveTheme(null, false), 'dark')
  assert.equal(resolveTheme('sepia', true), 'light')
  assert.equal(resolveTheme('', false), 'dark')
})

test('nextTheme toggles between dark and light', () => {
  assert.equal(nextTheme('dark'), 'light')
  assert.equal(nextTheme('light'), 'dark')
})

test('reads only a valid stored theme and tolerates storage failures', () => {
  assert.equal(readStoredTheme({ getItem: (key) => { assert.equal(key, THEME_STORAGE_KEY); return 'light' } }), 'light')
  assert.equal(readStoredTheme({ getItem: () => 'dark' }), 'dark')
  assert.equal(readStoredTheme({ getItem: () => 'sepia' }), null)
  assert.equal(readStoredTheme({ getItem: () => { throw new Error('blocked') } }), null)
  assert.equal(readStoredTheme(null), null)
})

test('writes a valid theme and reports storage failures without throwing', () => {
  let written
  const storage = { setItem: (key, value) => { written = [key, value] } }
  assert.equal(writeStoredTheme(storage, 'light'), true)
  assert.deepEqual(written, [THEME_STORAGE_KEY, 'light'])
  assert.equal(writeStoredTheme({ setItem: () => { throw new Error('blocked') } }, 'dark'), false)
  assert.equal(writeStoredTheme(storage, 'sepia'), false)
  assert.equal(writeStoredTheme(null, 'dark'), false)
})

test('applyTheme updates the document attribute and theme color', () => {
  const root = { dataset: {} }
  const attributes = {}
  const meta = { setAttribute: (name, value) => { attributes[name] = value } }
  assert.equal(applyTheme('light', { root, meta }), 'light')
  assert.equal(root.dataset.theme, 'light')
  assert.equal(attributes.content, THEME_COLORS.light)
  assert.equal(THEME_COLORS.dark, '#070b16')
  assert.equal(THEME_COLORS.light, '#f4f8ff')
  assert.equal(applyTheme('invalid', { root, meta }), 'dark')
  assert.equal(root.dataset.theme, 'dark')
  assert.equal(attributes.content, THEME_COLORS.dark)
})
