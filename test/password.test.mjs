import test from 'node:test'
import assert from 'node:assert/strict'
import { generatePassword, generatePasswords, MAX_PASSWORD_COUNT, MAX_PASSWORD_LENGTH, PASSWORD_GROUPS } from '../src/core/password.mjs'

test('password has requested length and all selected character groups', () => {
  const enabled = { lower:true, upper:true, digits:true, symbols:true }
  const value = generatePassword(MAX_PASSWORD_LENGTH, enabled)
  assert.equal(value.length, MAX_PASSWORD_LENGTH)
  for (const group of Object.values(PASSWORD_GROUPS)) assert.ok([...value].some(c => group.includes(c)))
  assert.match(generatePassword(12, {digits:true}), /^\d{12}$/)
})

test('rejects biased bytes and applies an unbiased shuffle', () => {
  const rng = { getRandomValues(out) { out.fill(0); out.set([255, 7]); return out } }
  assert.equal(generatePassword(1, { digits:true }, rng), '7')
})

test('rejects no-selection, impossible lengths and insecure fallback', () => {
  assert.throws(() => generatePassword(12, {}))
  for (const length of [0, 1, 1.5, '2', MAX_PASSWORD_LENGTH+1]) assert.throws(() => generatePassword(length, {upper:true,lower:true}))
  assert.throws(() => generatePassword(10, {lower:true}, {}))
})

test('enforces extreme quota combinations, ignores disabled quotas, excludes ambiguous characters', () => {
  const value = generatePassword(256, { upper:true, lower:true, digits:true, symbols:true, minDigits:126, minSymbols:128, avoidAmbiguous:true });
  assert.equal((value.match(/[0-9]/g) || []).length, 126);
  assert.equal((value.match(/[!@#$%^&*]/g) || []).length, 128);
  assert.doesNotMatch(value, /[0O1lI]/);
  assert.match(generatePassword(8, { lower:true, minDigits:999, minSymbols:-1, avoidAmbiguous:true }), /^[a-km-z]{8}$/);
  assert.throws(() => generatePassword(20, { digits:true, symbols:true, minDigits:20, minSymbols:1 }));
  assert.throws(() => generatePassword(20, { digits:true, minDigits:1.5 }));
});

test('bulk generation applies identical options independently with bounded output', () => {
  let calls = 0;
  const rng = { getRandomValues(out) { out.fill(calls++); return out } };
  assert.deepEqual(generatePasswords(3, 5, {digits:true}, rng), ['00000', '11111', '22222']);
  const values = generatePasswords(MAX_PASSWORD_COUNT, MAX_PASSWORD_LENGTH, {digits:true, minDigits:256});
  assert.equal(values.length, MAX_PASSWORD_COUNT);
  assert.ok(values.every(value => /^\d{256}$/.test(value)));
  for (const n of [0, 101, 2.5, '2']) assert.throws(() => generatePasswords(n, 5, {digits:true}), /数量/);
});
