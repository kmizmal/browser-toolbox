export const MAX_TEXT = 32768
export const MAX_PATTERN = 2048
export const MAX_MATCHES = 100
const MAX_GROUPS = 24
const preview = value => value == null ? null : value.length > 120 ? value.slice(0, 120) + '…' : value

export function matchRegex({pattern, flags, text}) {
  if (typeof pattern !== 'string' || typeof flags !== 'string' || typeof text !== 'string') throw new Error('输入必须为文本')
  if (pattern.length > MAX_PATTERN || text.length > MAX_TEXT || flags.length > 16) throw new Error('输入超过长度限制')
  const re = new RegExp(pattern, flags)
  const matches = []
  let m
  while ((m = re.exec(text)) !== null) {
    if (matches.length === MAX_MATCHES) return { matches, truncated: true }
    const names = Object.entries(m.groups || {})
    matches.push({start:m.index, end:m.index + m[0].length, value:preview(m[0]),
      groups:m.slice(1, MAX_GROUPS + 1).map(preview), named:names.slice(0, MAX_GROUPS).map(([key,v]) => [key,preview(v)]),
      groupsTruncated:m.length - 1 > MAX_GROUPS || names.length > MAX_GROUPS})
    if (!re.global) break
    if (!m[0].length) {
      const i = re.lastIndex
      re.lastIndex = i + ((re.unicode || re.unicodeSets) && text.codePointAt(i) > 0xffff ? 2 : 1)
    }
  }
  return { matches, truncated: false }
}
