import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeBase32, parseTotpAccount, importTotpKey, generateTotp, generateSteamCode } from '../src/core/totp.mjs'

test('RFC 6238 Appendix B public test vectors', async () => {
  const seeds = ['12345678901234567890', '12345678901234567890123456789012', '1234567890123456789012345678901234567890123456789012345678901234']
  const rows = [[59,'94287082','46119246','90693936'],[1111111109,'07081804','68084774','25091201'],[1111111111,'14050471','67062674','99943326'],[1234567890,'89005924','91819424','93441116'],[2000000000,'69279037','90698825','38618901'],[20000000000,'65353130','77737706','47863826']]
  for (const [i,algorithm] of ['SHA1','SHA256','SHA512'].entries()) {
    const key = await importTotpKey({ secret: new TextEncoder().encode(seeds[i]), algorithm })
    for (const [seconds, ...expected] of rows) assert.equal(await generateTotp(key, 8, 30, seconds * 1000), expected[i])
  }
})
test('Base32 validation, defaults, and otpauth metadata', () => {
  assert.deepEqual(decodeBase32('my======'), Uint8Array.of(102))
  for (const secret of ['A','MZ','MY=','MY0','MZXW6YTB========']) assert.throws(() => decodeBase32(secret))
  const raw = parseTotpAccount('MY', 'test')
  assert.deepEqual([raw.label, raw.digits, raw.period, raw.algorithm], ['test', 6, 30, 'SHA1'])
  const uri = parseTotpAccount('otpauth://totp/Example:alice?secret=MY&issuer=Example&digits=8&period=60&algorithm=SHA512')
  assert.deepEqual([uri.label, uri.issuer, uri.digits, uri.period, uri.algorithm], ['alice','Example',8,60,'SHA512'])
  for (const input of ['otpauth://hotp/a?secret=MY','otpauth://totp/a?secret=MY&secret=MY','otpauth://totp/a?secret=MY&digits=7','otpauth://totp/a?secret=MY&period=0','otpauth://totp/a?secret=MY&algorithm=MD5']) assert.throws(() => parseTotpAccount(input))
})

test('Steam Guard matches the public Bitwarden vector and rejects deep links', async () => {
  const account = parseTotpAccount('StEam://HXDMVJECJJWSRB3HWIZR4IFUGFTMXBOZ');
  assert.deepEqual([account.steam, account.period, account.algorithm], [true, 30, 'SHA1']);
  const key = await importTotpKey(account);
  assert.equal(await generateSteamCode(key, Date.parse('2023-01-01T00:00:00Z')), '7W6CJ');
  for (const uri of ['steam://rungameid/123', 'steam://MY?foo=bar', 'steam://MY#code', 'steam://M Y', 'steam://MY/', 'steam://', 'steam://ABCD123']) assert.throws(() => parseTotpAccount(uri));
})
