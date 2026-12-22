import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  RUSSIAN_KEYBOARD_ROWS,
  RUSSIAN_PHYSICAL_KEY_MAP,
  deleteBackward,
  insertAtSelection,
  russianCharForCode,
} from '../src/core/russianKeyboard.mjs'

test('the on-screen rows contain all 33 Russian letters once', () => {
  assert.deepEqual(RUSSIAN_KEYBOARD_ROWS, [
    ['ё', 'й', 'ц', 'у', 'к', 'е', 'н', 'г', 'ш', 'щ', 'з', 'х', 'ъ'],
    ['ф', 'ы', 'в', 'а', 'п', 'р', 'о', 'л', 'д', 'ж', 'э'],
    ['я', 'ч', 'с', 'м', 'и', 'т', 'ь', 'б', 'ю'],
  ])
  const letters = RUSSIAN_KEYBOARD_ROWS.flat()
  assert.equal(letters.length, 33)
  assert.equal(new Set(letters).size, 33)
})

test('the physical key map covers every letter by KeyboardEvent.code', () => {
  assert.deepEqual(RUSSIAN_PHYSICAL_KEY_MAP, {
    KeyQ: 'й', KeyW: 'ц', KeyE: 'у', KeyR: 'к', KeyT: 'е', KeyY: 'н', KeyU: 'г', KeyI: 'ш', KeyO: 'щ', KeyP: 'з',
    BracketLeft: 'х', BracketRight: 'ъ',
    KeyA: 'ф', KeyS: 'ы', KeyD: 'в', KeyF: 'а', KeyG: 'п', KeyH: 'р', KeyJ: 'о', KeyK: 'л', KeyL: 'д',
    Semicolon: 'ж', Quote: 'э',
    KeyZ: 'я', KeyX: 'ч', KeyC: 'с', KeyV: 'м', KeyB: 'и', KeyN: 'т', KeyM: 'ь',
    Comma: 'б', Period: 'ю', Backquote: 'ё',
  })
  const mapped = Object.values(RUSSIAN_PHYSICAL_KEY_MAP)
  assert.equal(mapped.length, 33)
  assert.equal(new Set(mapped).size, 33)
  for (const [code, letter] of Object.entries(RUSSIAN_PHYSICAL_KEY_MAP)) {
    assert.equal(russianCharForCode(code), letter)
  }
})

test('Shift and Caps Lock choose the case of the mapped letter', () => {
  assert.equal(russianCharForCode('KeyQ', { shiftKey: true }), 'Й')
  assert.equal(russianCharForCode('KeyQ', { capsLock: true }), 'Й')
  assert.equal(russianCharForCode('KeyQ', { shiftKey: true, capsLock: true }), 'й')
  assert.equal(russianCharForCode('Backquote', { shiftKey: true }), 'Ё')
  assert.equal(russianCharForCode('Comma', { shiftKey: true }), 'Б')
})

test('keys outside the map return null, including Object prototype names', () => {
  for (const code of ['Space', 'Enter', 'Digit1', 'Slash', 'Backslash', 'ShiftLeft', 'ArrowLeft', 'toString', '__proto__', 'constructor', '']) {
    assert.equal(russianCharForCode(code), null)
  }
})

test('insertAtSelection replaces the selection and moves the caret after the text', () => {
  assert.deepEqual(insertAtSelection('привет', 1, 4, 'И'), { text: 'пИет', caret: 2 })
  assert.deepEqual(insertAtSelection('привет', 6, 6, '!'), { text: 'привет!', caret: 7 })
  assert.deepEqual(insertAtSelection('привет', 1, 1, '😀'), { text: 'п😀ривет', caret: 3 })
  assert.deepEqual(insertAtSelection('', 0, 0, 'ё'), { text: 'ё', caret: 1 })
})

test('deleteBackward removes the selection or one full Unicode code point', () => {
  assert.deepEqual(deleteBackward('привет', 1, 4), { text: 'пет', caret: 1 })
  assert.deepEqual(deleteBackward('привет', 4, 4), { text: 'приет', caret: 3 })
  assert.deepEqual(deleteBackward('привет', 0, 0), { text: 'привет', caret: 0 })
  assert.deepEqual(deleteBackward('a😀b', 3, 3), { text: 'ab', caret: 1 })
  assert.deepEqual(deleteBackward('a😀b', 1, 3), { text: 'ab', caret: 1 })
})
