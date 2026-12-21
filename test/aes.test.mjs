import test from 'node:test'
import assert from 'node:assert/strict'
import { createDecipheriv, pbkdf2Sync } from 'node:crypto'
import { encryptAes, decryptAes, MAX_AES_BYTES } from '../src/core/aes.mjs'
const password = 'public-test-password'

test('AES handles UTF-8, BOM and empty plaintext and emits independently random salt and IV', async () => {
  const plain = '\uFEFF你好 🌏\n'
  const first = await encryptAes(plain, password)
  const second = await encryptAes(plain, password)
  assert.match(first, /^aesgcm-v1:/)
  const a = Buffer.from(first.split(':')[1], 'base64'), b = Buffer.from(second.split(':')[1], 'base64')
  assert.notDeepEqual(a.subarray(0,16), b.subarray(0,16))
  assert.notDeepEqual(a.subarray(16,28), b.subarray(16,28))
  assert.equal(await decryptAes(first, password), plain)
  const key = pbkdf2Sync(password, a.subarray(0,16), 600_000, 32, 'sha256')
  const decipher = createDecipheriv('aes-256-gcm', key, a.subarray(16,28))
  decipher.setAAD(Buffer.from('aesgcm-v1:'))
  decipher.setAuthTag(a.subarray(-16))
  assert.equal(Buffer.concat([decipher.update(a.subarray(28,-16)), decipher.final()]).toString(), plain)
  assert.equal(await decryptAes(await encryptAes('', password), password), '')
})

test('AES rejects wrong passwords, tampering and malformed or oversized inputs', async () => {
  const value = await encryptAes('abc', password)
  const [version, data] = value.split(':')
  const bytes = Buffer.from(data, 'base64')
  bytes[bytes.length - 1] ^= 1
  await assert.rejects(decryptAes(version + ':' + bytes.toString('base64'), password), /无法解密/)
  await assert.rejects(decryptAes(value, 'different'), /无法解密/)
  await assert.rejects(decryptAes('aesgcm-v2:' + data, password), /只支持/)
  await assert.rejects(decryptAes('aesgcm-v1:AA==', password), /格式/)
  await assert.rejects(decryptAes('aesgcm-v1:' + data + '?', password), /格式/)
  await assert.rejects(encryptAes('A'.repeat(MAX_AES_BYTES + 1), password), /超过/)
  await assert.rejects(encryptAes('abc', ''), /密码/)
})
