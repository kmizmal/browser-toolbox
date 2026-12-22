export const RUSSIAN_KEYBOARD_ROWS = [
  ['ё', 'й', 'ц', 'у', 'к', 'е', 'н', 'г', 'ш', 'щ', 'з', 'х', 'ъ'],
  ['ф', 'ы', 'в', 'а', 'п', 'р', 'о', 'л', 'д', 'ж', 'э'],
  ['я', 'ч', 'с', 'м', 'и', 'т', 'ь', 'б', 'ю'],
]

export const RUSSIAN_PHYSICAL_KEY_MAP = Object.freeze({
  KeyQ: 'й', KeyW: 'ц', KeyE: 'у', KeyR: 'к', KeyT: 'е', KeyY: 'н', KeyU: 'г', KeyI: 'ш', KeyO: 'щ', KeyP: 'з',
  BracketLeft: 'х', BracketRight: 'ъ',
  KeyA: 'ф', KeyS: 'ы', KeyD: 'в', KeyF: 'а', KeyG: 'п', KeyH: 'р', KeyJ: 'о', KeyK: 'л', KeyL: 'д',
  Semicolon: 'ж', Quote: 'э',
  KeyZ: 'я', KeyX: 'ч', KeyC: 'с', KeyV: 'м', KeyB: 'и', KeyN: 'т', KeyM: 'ь',
  Comma: 'б', Period: 'ю', Backquote: 'ё',
})

export function russianCharForCode(code, { shiftKey = false, capsLock = false } = {}) {
  if (!Object.hasOwn(RUSSIAN_PHYSICAL_KEY_MAP, code)) return null
  const letter = RUSSIAN_PHYSICAL_KEY_MAP[code]
  return Boolean(shiftKey) !== Boolean(capsLock) ? letter.toUpperCase() : letter
}

const clampIndex = (value, length) => Math.max(0, Math.min(value, length))

export function insertAtSelection(text, start, end, insertion) {
  const from = clampIndex(start, text.length)
  const to = Math.max(from, clampIndex(end, text.length))
  return {
    text: text.slice(0, from) + insertion + text.slice(to),
    caret: from + insertion.length,
  }
}

export function deleteBackward(text, start, end) {
  const from = clampIndex(start, text.length)
  const to = Math.max(from, clampIndex(end, text.length))
  if (from !== to) return { text: text.slice(0, from) + text.slice(to), caret: from }
  if (from === 0) return { text, caret: 0 }

  const before = Array.from(text.slice(0, from))
  before.pop()
  const prefix = before.join('')
  return { text: prefix + text.slice(from), caret: prefix.length }
}
