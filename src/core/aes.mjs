const PREFIX = 'aesgcm-v1:'
const encoder = new TextEncoder()
const additionalData = encoder.encode(PREFIX)
const SALT_LEN = 16, IV_LEN = 12, TAG_LEN = 16
const OFFSET = SALT_LEN + IV_LEN
export const MAX_AES_BYTES = 1_048_576
export const MAX_AES_CIPHERTEXT_LENGTH = PREFIX.length + 4 * Math.ceil((OFFSET + MAX_AES_BYTES + TAG_LEN) / 3)
export const MAX_AES_PASSWORD_LENGTH = 1024

function base64(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}
function payload(input) {
  if (input.length > MAX_AES_CIPHERTEXT_LENGTH) throw Error('密文超过长度限制。')
  const s = input.trim()
  if (!s.startsWith(PREFIX)) throw Error('只支持此工具生成的 aesgcm-v1 密文。')
  const encoded = s.slice(PREFIX.length)
  if (encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw Error('密文格式无效。')
  const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
  if (bytes.length < OFFSET + TAG_LEN || bytes.length > OFFSET + TAG_LEN + MAX_AES_BYTES || base64(bytes) !== encoded) throw Error('密文格式或长度无效。')
  return bytes
}
async function keyFor(crypto, password, salt, usage) {
  if (!crypto?.subtle) throw Error('请在 HTTPS 或 localhost 环境打开此工具。')
  if (!password || password.length > MAX_AES_PASSWORD_LENGTH) throw Error('请输入密码，最多 1024 个 UTF-16 码元。')
  const passwordBytes = encoder.encode(password)
  try {
    const key = await crypto.subtle.importKey('raw', passwordBytes, 'PBKDF2', false, ['deriveKey'])
    return await crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt, iterations:600_000}, key,
      {name:'AES-GCM', length:256}, false, [usage])
  } finally { passwordBytes.fill(0) }
}
function params(iv) { return { name:'AES-GCM', iv, additionalData, tagLength:128 } }

export async function encryptAes(text, password, crypto = globalThis.crypto) {
  if (text.length > MAX_AES_BYTES) throw Error('明文超过 1 MiB。')
  if (!crypto?.subtle) throw Error('请在 HTTPS 或 localhost 环境打开此工具。')
  const clear = encoder.encode(text)
  try {
    if (clear.length > MAX_AES_BYTES) throw Error('明文超过 1 MiB。')
    const salt = crypto.getRandomValues(new Uint8Array(SALT_LEN))
    const iv = crypto.getRandomValues(new Uint8Array(IV_LEN))
    const key = await keyFor(crypto, password, salt, 'encrypt')
    const ct = new Uint8Array(await crypto.subtle.encrypt(params(iv), key, clear))
    const packed = new Uint8Array(OFFSET + ct.length)
    packed.set(salt); packed.set(iv, SALT_LEN); packed.set(ct, OFFSET)
    return PREFIX + base64(packed)
  } finally { clear.fill(0) }
}

export async function decryptAes(ciphertext, password, crypto = globalThis.crypto) {
  const packed = payload(ciphertext)
  const key = await keyFor(crypto, password, packed.subarray(0, SALT_LEN), 'decrypt')
  try {
    const clear = new Uint8Array(await crypto.subtle.decrypt(params(packed.subarray(SALT_LEN, OFFSET)), key, packed.subarray(OFFSET)))
    try { return new TextDecoder('utf-8', { fatal:true, ignoreBOM:true }).decode(clear) }
    finally { clear.fill(0) }
  } catch { throw Error('无法解密：密码错误或密文已损坏。') }
}
