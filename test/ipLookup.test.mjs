import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  IP_LOOKUP_FAILED_MESSAGE, IP_LOOKUP_TIMEOUT_MS, IP_SERVICES,
  isIpAddress, lookupPublicIp, readIpResponse,
} from '../src/core/ipLookup.mjs'

test('queries ipify first and ip.sb as backup with an 8 second timeout', () => {
  assert.deepEqual(IP_SERVICES.map(({ id, name, url }) => ({ id, name, url })), [
    { id: 'ipify', name: 'ipify', url: 'https://api64.ipify.org?format=json' },
    { id: 'ip-sb', name: 'ip.sb', url: 'https://api.ip.sb/jsonip' },
  ])
  assert.equal(IP_LOOKUP_TIMEOUT_MS, 8000)
})

test('accepts IPv4 and IPv6 literals only', () => {
  assert.equal(isIpAddress('203.0.113.5'), true)
  assert.equal(isIpAddress('2001:db8::1'), true)
  assert.equal(isIpAddress('::ffff:192.0.2.128'), true)
  assert.equal(isIpAddress('256.0.0.1'), false)
  assert.equal(isIpAddress('01.2.3.4'), false)
  assert.equal(isIpAddress('example.com'), false)
  assert.equal(isIpAddress('203.0.113.5\n'), false)
  assert.equal(isIpAddress(''), false)
})

test('reads the ip field from a JSON response', () => {
  assert.equal(readIpResponse('{"ip":"198.51.100.7"}'), '198.51.100.7')
  assert.throws(() => readIpResponse('not json'), /不是有效 JSON/)
  assert.throws(() => readIpResponse('{"ip":"localhost"}'), /地址无效/)
})

test('returns the IP and service from the primary without contacting the backup', async () => {
  const calls = []
  const fetcher = async (url, options) => {
    calls.push({ url, options })
    return new Response('{"ip":"198.51.100.7"}', { status: 200 })
  }
  const result = await lookupPublicIp({ fetcher })
  assert.deepEqual(result, { ip: '198.51.100.7', service: IP_SERVICES[0] })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, IP_SERVICES[0].url)
  assert.equal(calls[0].options.headers.Accept, 'application/json')
  assert.equal(calls[0].options.cache, 'no-store')
})

test('falls back to ip.sb after an HTTP error from the primary', async () => {
  const calls = []
  const fetcher = async (url) => {
    calls.push(url)
    return calls.length === 1
      ? new Response('unavailable', { status: 503 })
      : new Response('{"ip":"2001:db8::9"}', { status: 200 })
  }
  const result = await lookupPublicIp({ fetcher })
  assert.deepEqual(calls, IP_SERVICES.map((service) => service.url))
  assert.deepEqual(result, { ip: '2001:db8::9', service: IP_SERVICES[1] })
})

test('falls back when the primary returns invalid JSON or a non-IP value', async () => {
  let calls = 0
  const fetcher = async () => {
    calls++
    return new Response(calls === 1 ? '<html>' : '{"ip":"not-an-ip"}', { status: 200 })
  }
  await assert.rejects(lookupPublicIp({ fetcher }), { message: IP_LOOKUP_FAILED_MESSAGE })
  assert.equal(calls, 2)
})

test('reports one clear failure after both services fail', async () => {
  let calls = 0
  const fetcher = async () => { calls++; throw new TypeError('network down') }
  await assert.rejects(lookupPublicIp({ fetcher }), { message: IP_LOOKUP_FAILED_MESSAGE })
  assert.equal(calls, 2)
})

test('times out a stalled service and asks the next one', async () => {
  const calls = []
  const fetcher = (url, { signal }) => {
    calls.push(url)
    if (calls.length === 1) {
      return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    }
    return Promise.resolve(new Response('{"ip":"198.51.100.8"}', { status: 200 }))
  }
  const result = await lookupPublicIp({ fetcher, timeoutMs: 10 })
  assert.equal(result.ip, '198.51.100.8')
  assert.equal(calls.length, 2)
})

test('stops trying services when the caller aborts', async () => {
  const controller = new AbortController()
  let calls = 0
  const fetcher = (url, { signal }) => {
    calls++
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  }
  const pending = lookupPublicIp({ fetcher, signal: controller.signal })
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.equal(calls, 1)
})
