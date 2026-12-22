export const THEME_STORAGE_KEY = 'browser-toolbox-theme'

export const THEME_COLORS = {
  dark: '#070b16',
  light: '#f4f8ff',
}

export function isTheme(value) {
  return value === 'dark' || value === 'light'
}

export function resolveTheme(saved, prefersLight = false) {
  if (isTheme(saved)) return saved
  return prefersLight ? 'light' : 'dark'
}

export function nextTheme(theme) {
  return theme === 'light' ? 'dark' : 'light'
}

export function readStoredTheme(storage) {
  if (!storage || typeof storage.getItem !== 'function') return null
  try {
    const saved = storage.getItem(THEME_STORAGE_KEY)
    return isTheme(saved) ? saved : null
  } catch {
    return null
  }
}

export function writeStoredTheme(storage, theme) {
  if (!isTheme(theme) || !storage || typeof storage.setItem !== 'function') return false
  try {
    storage.setItem(THEME_STORAGE_KEY, theme)
    return true
  } catch {
    return false
  }
}

export function applyTheme(theme, { root, meta } = {}) {
  const resolved = isTheme(theme) ? theme : 'dark'
  const document = globalThis.document
  const html = root ?? document?.documentElement
  if (html) html.dataset.theme = resolved
  const tag = meta ?? document?.querySelector?.('meta[name="theme-color"]')
  if (tag) tag.setAttribute('content', THEME_COLORS[resolved])
  return resolved
}
