export const MAX_RADIX_DIGITS = 4096
export const MAX_FRACTION_DIGITS = 32
const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'

function assertBase(base) {
  if (!Number.isInteger(base) || base < 2 || base > 36) throw Error('进制必须为 2–36 的整数。')
}
function parseDigits(value, base) {
  let number = 0n
  const radix = BigInt(base)
  for (const char of value) {
    const digit = alphabet.indexOf(char)
    if (digit < 0 || digit >= base) throw Error('输入包含不属于来源进制的字符。')
    number = number * radix + BigInt(digit)
  }
  return number
}

export function convertRadix(input, from = 10, to = 16) {
  assertBase(from); assertBase(to)
  let source = input.trim().toLowerCase()
  if (source.length > MAX_RADIX_DIGITS + 12) throw Error('输入过长。')
  const negative = source.startsWith('-')
  if (negative || source.startsWith('+')) source = source.slice(1)
  const prefix = { 2:'0b', 8:'0o', 16:'0x' }[from]
  if (prefix && source.startsWith(prefix)) source = source.slice(2)

  let exponent = 0
  if (from === 10 && source.includes('e')) {
    const match = /^(.*)e([+-]?[0-9]{1,4})$/.exec(source)
    if (!match || Math.abs(Number(match[2])) > MAX_RADIX_DIGITS) throw Error('十进制指数必须在 −4096 到 4096 之间。')
    source = match[1]; exponent = Number(match[2])
  }
  const [whole, fraction = '', ...extra] = source.split('.')
  if (extra.length || (!whole && !fraction)) throw Error('请输入有效整数或小数。')
  if (whole.length + fraction.length > MAX_RADIX_DIGITS) throw Error('最多输入 4096 位数字。')
  let number = parseDigits(whole + fraction, from)
  const scale = fraction.length - exponent
  if (scale < 0 && whole.length + fraction.length - scale > MAX_RADIX_DIGITS) throw Error('展开后的十进制整数超过 4096 位。')
  if (scale < 0) number *= BigInt(from) ** BigInt(-scale)
  const divisor = BigInt(from) ** BigInt(Math.max(scale, 0))

  const integer = number / divisor
  let remainder = number % divisor
  let tail = ''
  const target = BigInt(to)
  while (remainder && tail.length < MAX_FRACTION_DIGITS) {
    remainder *= target
    tail += alphabet[Number(remainder / divisor)]
    remainder %= divisor
  }
  const sign = negative && (integer !== 0n || /[^0]/.test(tail)) ? '-' : ''
  return { value: sign + integer.toString(to) + (tail ? '.' + tail : ''), approximate: remainder !== 0n }
}
