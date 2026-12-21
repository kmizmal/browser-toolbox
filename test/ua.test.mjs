import test from 'node:test'
import assert from 'node:assert/strict'
import { parseUa } from '../src/core/ua.mjs'

test('UA: browser-specific tokens win over compatibility tokens', () => {
  assert.deepEqual(parseUa('Mozilla/5.0 (Windows NT 10.0) Chrome/133.0.0.0 Safari/537.36 Edg/133.0'), { browser: 'Microsoft Edge 133.0', os: 'Windows', device: '桌面类 UA' })
  assert.equal(parseUa('(Linux; Android 10; K) Chrome/131.0 Mobile Safari/537.36 SamsungBrowser/28.0').browser, 'Samsung Internet 28.0')
})

test('UA: recognizes iPhone, Android and Safari without treating arbitrary Safari compatibility tags as Safari', () => {
  assert.deepEqual(parseUa('(iPhone; CPU iPhone OS 17_0 like Mac OS X) CriOS/120.0 Mobile Safari/604.1'), { browser: 'Chrome 120.0', os: 'iOS', device: '移动设备' })
  assert.deepEqual(parseUa('(iPad; CPU OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/605.1'), { browser: 'Safari 17.0', os: 'iPadOS / iOS', device: '平板' })
  assert.equal(parseUa('(Linux; Android 10) Chrome/130.0 Safari/537.36').device, '平板或其他 Android 设备')
  assert.equal(parseUa('Safari/123').browser, '未识别')
  assert.deepEqual(parseUa(''), { browser: '未识别', os: '未识别', device: '未识别' })
})
