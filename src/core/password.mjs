export const MAX_PASSWORD_LENGTH = 256
export const PASSWORD_GROUPS = Object.freeze({
  upper:'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower:'abcdefghijklmnopqrstuvwxyz',
  digits:'0123456789',
  symbols:'!@#$%^&*'
})
export const AMBIGUOUS_PASSWORD_CHARS = '0O1lI'

export function generatePassword(length, enabled, crypto = globalThis.crypto) {
  const minimum = {
    upper:1, lower:1,
    digits:enabled?.minDigits ?? 1, symbols:enabled?.minSymbols ?? 1
  }
  const groups = Object.entries(PASSWORD_GROUPS)
    .filter(([name]) => enabled?.[name])
    .map(([name, alphabet]) => {
      const count = minimum[name]
      if (!Number.isInteger(count) || count < 0 || count > MAX_PASSWORD_LENGTH) throw Error('最少个数需是 0–256 的整数。')
      return {
        alphabet:enabled.avoidAmbiguous ? [...alphabet].filter(char => !AMBIGUOUS_PASSWORD_CHARS.includes(char)).join('') : alphabet,
        // A selected type always contributes at least one character.
        count:Math.max(1, count)
      }
    })
  if (!groups.length) throw Error('请至少选择一种字符。')
  const required = groups.reduce((sum, group) => sum + group.count, 0)
  if (required > MAX_PASSWORD_LENGTH) throw Error('各类最少个数之和不能超过 256。')
  if (!Number.isInteger(length) || length < required || length > MAX_PASSWORD_LENGTH) throw Error(`密码长度应为 ${required}–${MAX_PASSWORD_LENGTH} 的整数，以满足所选字符数量。`)
  if (typeof crypto?.getRandomValues !== 'function') throw Error('当前浏览器不支持安全随机数。')

  const buffer = new Uint8Array(256)
  let index = buffer.length
  function uniform(range) {
    const limit = 256 - 256 % range
    for (;;) {
      if (index === buffer.length) { crypto.getRandomValues(buffer); index = 0 }
      const n = buffer[index++]
      if (n < limit) return n % range
    }
  }
  const pool = groups.map(group => group.alphabet).join('')
  const password = []
  for (const {alphabet, count} of groups) {
    for (let i = 0; i < count; i++) password.push(alphabet[uniform(alphabet.length)])
  }
  while (password.length < length) password.push(pool[uniform(pool.length)])
  for (let i = password.length - 1; i > 0; i--) {
    const j = uniform(i + 1)
    ;[password[i], password[j]] = [password[j], password[i]]
  }
  return password.join('')
}

export const MAX_PASSWORD_COUNT = 100

export function generatePasswords(count, length, enabled, crypto = globalThis.crypto) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_PASSWORD_COUNT) throw Error(`生成数量应为 1–${MAX_PASSWORD_COUNT} 的整数。`)
  return Array.from({length:count}, () => generatePassword(length, enabled, crypto))
}
