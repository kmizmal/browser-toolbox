const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const algorithms = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' }

export function decodeBase32(value) {
  const clean = value.toUpperCase().replace(/\s/g, '')
  if (clean.length > 1024 || !/^[A-Z2-7]+=*$/.test(clean)) throw Error('密钥不是有效的 Base32。')
  const raw = clean.replace(/=+$/, '')
  const mod = raw.length % 8
  if (![0, 2, 4, 5, 7].includes(mod) || (raw !== clean && clean.length - raw.length !== 8 - mod) || (mod === 0 && raw !== clean)) throw Error('Base32 长度或填充无效。')
  const out = []; let buf = 0, bits = 0
  for (const c of raw) {
    buf = (buf << 5) | alphabet.indexOf(c)
    bits += 5
    if (bits >= 8) { bits -= 8; out.push(buf >> bits); buf &= (1 << bits) - 1 }
  }
  if (buf !== 0 || !out.length) throw Error('Base32 末尾无效。')
  return Uint8Array.from(out)
}

export function parseTotpAccount(input, note = '') {
  let secret = input.trim(), label = note.trim(), issuer = '', algorithm = 'SHA1', digits = 6, period = 30
  if (/^steam:/i.test(secret)) {
    const match = /^steam:\/\/([A-Z2-7]+=*)$/i.exec(secret)
    if (!match) throw Error('Steam 格式应为 steam://<Base32 密钥>，不接受客户端链接。')
    return { algorithm: 'SHA1', digits: 5, period: 30, steam: true, secret: decodeBase32(match[1]) }
  }
  if (/^otpauth:/i.test(secret)) {
    let uri
    try { uri = new URL(secret) } catch { throw Error('otpauth URI 格式无效。') }
    if (uri.hostname !== 'totp' || uri.protocol !== 'otpauth:' || uri.username || uri.password || uri.port || uri.hash) throw Error('仅支持 otpauth://totp URI。')
    for (const key of ['secret', 'issuer', 'algorithm', 'digits', 'period', 'counter']) {
      if (uri.searchParams.getAll(key).length > 1) throw Error('URI 参数重复。')
    }
    let path
    try { path = decodeURIComponent(uri.pathname.slice(1)).trim() } catch { throw Error('URI 账户名称编码无效。') }
    if (!path || uri.searchParams.has('counter')) throw Error('TOTP URI 账户名称缺失或含计数器。')
    const separator = path.indexOf(':')
    const prefix = separator < 0 ? '' : path.slice(0, separator).trim()
    const account = separator < 0 ? path : path.slice(separator + 1).trim()
    issuer = uri.searchParams.get('issuer')?.trim() || prefix
    if (!account || (prefix && issuer !== prefix)) throw Error('URI 的账户或发行方无效。')
    label ||= account
    secret = uri.searchParams.get('secret') || ''
    algorithm = (uri.searchParams.get('algorithm') ?? 'SHA1').toUpperCase()
    const d = uri.searchParams.get('digits') ?? '6'
    const p = uri.searchParams.get('period') ?? '30'
    if (!/^[68]$/.test(d) || !/^[1-9][0-9]{0,3}$/.test(p) || Number(p) > 3600) throw Error('仅支持 6/8 位，周期 1–3600 秒。')
    digits = Number(d); period = Number(p)
  }
  if (!Object.hasOwn(algorithms, algorithm)) throw Error('仅支持 SHA-1、SHA-256、SHA-512。')
  if (label.length > 120 || issuer.length > 120) throw Error('账户备注或发行方太长。')
  return { label: label || '未命名账户', issuer, algorithm, digits, period, secret: decodeBase32(secret) }
}

export async function importTotpKey(account, subtle = globalThis.crypto?.subtle) {
  if (!subtle) throw Error('请使用 HTTPS 或 localhost 打开此工具。')
  return subtle.importKey('raw', account.secret, { name: 'HMAC', hash: algorithms[account.algorithm] }, false, ['sign'])
}

async function deriveOtp(key, period, epochMs, subtle) {
  const counter = new DataView(new ArrayBuffer(8))
  counter.setBigUint64(0, BigInt(Math.floor(epochMs / 1000 / period)))
  const mac = new Uint8Array(await subtle.sign('HMAC', key, counter))
  const offset = mac.at(-1) & 15
  return new DataView(mac.buffer).getUint32(offset) & 0x7fffffff
}

export async function generateTotp(key, digits, period, epochMs, subtle = globalThis.crypto?.subtle) {
  const value = await deriveOtp(key, period, epochMs, subtle)
  return String(value % 10 ** digits).padStart(digits, '0')
}

export async function generateSteamCode(key, epochMs, subtle = globalThis.crypto?.subtle) {
  const alphabet = '23456789BCDFGHJKMNPQRTVWXY'
  let value = await deriveOtp(key, 30, epochMs, subtle)
  let code = ''
  for (let i = 0; i < 5; i++) {
    code += alphabet[value % alphabet.length]
    value = Math.floor(value / alphabet.length)
  }
  return code
}
