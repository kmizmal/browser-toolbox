import test from 'node:test'
import assert from 'node:assert/strict'
import {matchRegex, MAX_TEXT, MAX_MATCHES} from '../src/core/regex.mjs'
const run = (pattern, flags, text) => matchRegex({pattern, flags, text})
test('global, first match and zero results', () => {
  assert.deepEqual(run('a','gi','bAa').matches.map(m => [m.start,m.end]), [[1,2],[2,3]])
  assert.equal(run('a','i','bAa').matches.length,1)
  assert.deepEqual(run('z','g','abc'),{matches:[],truncated:false})
})
test('zero-width matches advance by Unicode code point when requested', () => {
  assert.deepEqual(run('','gu','😀a').matches.map(m=>m.start),[0,2,3])
  assert.deepEqual(run('','g','😀').matches.map(m=>m.start),[0,1,2])
  assert.equal(run('','g','').matches.length,1)
})
test('capture groups distinguish missing and empty', () => {
  const [m] = run('(?<letter>a)(b)?()','','a').matches
  assert.deepEqual(m.groups,['a',null,''])
  assert.deepEqual(m.named,[['letter','a']])
})
test('invalid input and result bounds', () => {
  assert.throws(()=>run('[','g','a'), SyntaxError)
  assert.throws(()=>run('a','gg','a'), SyntaxError)
  assert.throws(()=>run('.','g','a'.repeat(MAX_TEXT+1)))
  assert.equal(run('.','g','a'.repeat(MAX_MATCHES)).truncated,false)
  const result = run('.','g','a'.repeat(MAX_MATCHES+1))
  assert.equal(result.matches.length,MAX_MATCHES)
  assert.equal(result.truncated,true)
})
