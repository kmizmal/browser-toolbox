import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  IP_LOOKUP_FAILED_MESSAGE, IP_LOOKUP_TIMEOUT_MS, IP_SERVICES,
  isIpAddress, lookupPublicIps, readIpResponse,
} from '../src/core/ipLookup.mjs'

const urls = IP_SERVICES.map((service) => service.url)
const jsonResponse = (body) => new Response(JSON.stringify(body), { status: 200 })
const detailMap = (details) => Object.fromEntries(details.map(({ label, value }) => [label, value]))

const IPWHO_PAYLOAD = {
  ip: '198.51.100.7',
  success: true,
  type: 'IPv4',
  continent: 'Europe',
  continent_code: 'EU',
  country: 'Germany',
  country_code: 'DE',
  region: 'Bavaria',
  region_code: 'BY',
  city: 'Nuremberg',
  latitude: 49.4542065,
  longitude: 11.0775162,
  is_eu: true,
  postal: '90331',
  calling_code: '49',
  capital: 'Berlin',
  borders: 'AT,BE,CH,CZ,DK,FR,LU,NL,PL',
  flag: { img: 'https://cdn.ipwhois.io/flags/de.svg', emoji: '🇩🇪', emoji_unicode: 'U+1F1E9 U+1F1EA' },
  connection: { asn: 197540, org: 'netcup GmbH', isp: 'netcup GmbH', domain: 'netcup.de' },
  timezone: { id: 'Europe/Berlin', abbr: 'CET', is_dst: false, offset: 3600, utc: '+01:00' },
  readme: 'https://ipwhois.io/docs',
}

const IPAPI_PAYLOAD = {
  ip: '198.51.100.7',
  hostname: 'host.example',
  is_bogon: false,
  company: 'Example Networks',
  asn: 'AS64500 Example Networks',
  city: 'Nuremberg',
  region: 'Bavaria',
  country: 'Germany',
  lat: 49.4527,
  lon: 11.0783,
  timezone: 'Europe/Berlin',
  docs: 'https://ipapi.is/free-tier.html?ref=api',
}

test('defines four IP services and an 8 second timeout', () => {
  assert.deepEqual(IP_SERVICES.map(({ id, name, url }) => ({ id, name, url })), [
    { id: 'ipify', name: 'ipify', url: 'https://api64.ipify.org?format=json' },
    { id: 'ip-sb', name: 'ip.sb', url: 'https://api.ip.sb/jsonip' },
    { id: 'ipwho-is', name: 'ipwho.is', url: 'https://ipwho.is/' },
    { id: 'ipapi-is', name: 'api.ipapi.is', url: 'https://api.ipapi.is/' },
  ])
  assert.equal(IP_LOOKUP_TIMEOUT_MS, 8000)
  assert.match(IP_LOOKUP_FAILED_MESSAGE, /四个 IP 查询服务/)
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

test('reads an IP and keeps the raw response', () => {
  const parsed = readIpResponse('{"ip":"198.51.100.7"}', 'ipify')
  assert.equal(parsed.ip, '198.51.100.7')
  assert.deepEqual(parsed.details, [])
  assert.deepEqual(parsed.raw, { ip: '198.51.100.7' })
})

test('rejects invalid JSON, invalid IP values and API-level failures', () => {
  assert.throws(() => readIpResponse('not json', 'ipify'), /不是有效 JSON/)
  assert.throws(() => readIpResponse('{"ip":"localhost"}', 'ipify'), /地址无效/)
  assert.throws(
    () => readIpResponse('{"success":false,"message":"Rate limit exceeded"}', 'ipwho-is'),
    /Rate limit exceeded/,
  )
})

test('turns ipwho.is fields into readable details', () => {
  const parsed = readIpResponse(JSON.stringify(IPWHO_PAYLOAD), 'ipwho-is')
  assert.equal(parsed.ip, '198.51.100.7')
  assert.deepEqual(detailMap(parsed.details), {
    'IP 类型': 'IPv4',
    '国家/地区': '🇩🇪 Germany',
    '州/省': 'Bavaria',
    '城市': 'Nuremberg',
    '大陆': 'Europe',
    'ASN': 'AS197540',
    '组织': 'netcup GmbH',
    'ISP': 'netcup GmbH',
    '域名': 'netcup.de',
    '时区': 'Europe/Berlin',
    'UTC 偏移': 'UTC+01:00',
    '坐标': '49.4542065, 11.0775162',
    '邮编': '90331',
    '区号': '+49',
    '首都': 'Berlin',
    '欧盟': '是',
    '接壤国家': 'AT,BE,CH,CZ,DK,FR,LU,NL,PL',
  })
  assert.deepEqual(parsed.raw, IPWHO_PAYLOAD)
})

test('turns api.ipapi.is fields into readable details', () => {
  const parsed = readIpResponse(JSON.stringify(IPAPI_PAYLOAD), 'ipapi-is')
  assert.equal(parsed.ip, '198.51.100.7')
  assert.deepEqual(detailMap(parsed.details), {
    '主机名': 'host.example',
    '公司': 'Example Networks',
    'ASN': 'AS64500 Example Networks',
    '国家': 'Germany',
    '州/省': 'Bavaria',
    '城市': 'Nuremberg',
    '时区': 'Europe/Berlin',
    '坐标': '49.4527, 11.0783',
    '保留地址': '否',
  })
  assert.deepEqual(parsed.raw, IPAPI_PAYLOAD)
})

test('starts all four requests together with JSON-accepting no-store requests', async () => {
  const calls = []
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const fetcher = async (url, options) => {
    calls.push({ url, options })
    await gate
    return jsonResponse({ ip: '198.51.100.7' })
  }
  const pending = lookupPublicIps({ fetcher })
  assert.deepEqual(calls.map(({ url }) => url), urls)
  assert.equal(new Set(calls.map(({ options }) => options.signal)).size, 4)
  assert.ok(calls.every(({ options }) => options.headers.Accept === 'application/json' && options.cache === 'no-store'))
  release()
  const results = await pending
  assert.equal(results.length, 4)
  assert.ok(results.every(({ status }) => status === 'success'))
})

test('keeps each service result independent when some services fail', async () => {
  const fetcher = async (url) => {
    if (url === urls[1]) throw new TypeError('network down')
    if (url === urls[2]) return jsonResponse(IPWHO_PAYLOAD)
    if (url === urls[3]) return jsonResponse(IPAPI_PAYLOAD)
    return jsonResponse({ ip: '198.51.100.7' })
  }
  const results = await lookupPublicIps({ fetcher })
  assert.deepEqual(results.map(({ status }) => status), ['success', 'error', 'success', 'success'])
  assert.equal(results[1].error, 'network down')
  assert.equal(detailMap(results[2].details)['国家/地区'], '🇩🇪 Germany')
  assert.equal(detailMap(results[3].details)['主机名'], 'host.example')
  assert.equal(results[0].details.length, 0)
})

test('reports the HTTP status and API error text from a failing service', async () => {
  const fetcher = async (url) => url === urls[3]
    ? new Response('{"error":"quota exhausted"}', { status: 429 })
    : jsonResponse({ ip: '198.51.100.7' })
  const results = await lookupPublicIps({ fetcher })
  assert.equal(results[3].status, 'error')
  assert.match(results[3].error, /HTTP 429/)
  assert.match(results[3].error, /quota exhausted/)
  assert.equal(results[0].status, 'success')
})

test('returns a failure result for every service instead of throwing', async () => {
  const fetcher = async () => { throw new TypeError('network down') }
  const results = await lookupPublicIps({ fetcher })
  assert.equal(results.length, 4)
  assert.ok(results.every(({ status, error }) => status === 'error' && error === 'network down'))
})

test('times out a stalled service without blocking the other three', async () => {
  const fetcher = (url) => {
    if (url === urls[0]) return new Promise(() => {})
    return Promise.resolve(jsonResponse({ ip: '198.51.100.8' }))
  }
  const results = await lookupPublicIps({ fetcher, timeoutMs: 10 })
  assert.equal(results[0].status, 'error')
  assert.match(results[0].error, /超时/)
  assert.deepEqual(results.slice(1).map(({ status }) => status), ['success', 'success', 'success'])
})

test('aborts every in-flight request when the caller aborts', async () => {
  const controller = new AbortController()
  const signals = []
  const fetcher = (url, { signal }) => {
    signals.push(signal)
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
  }
  const pending = lookupPublicIps({ fetcher, signal: controller.signal })
  assert.equal(signals.length, 4)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  assert.ok(signals.every((signal) => signal.aborted))
})

test('reports each service result as it settles', async () => {
  const seen = []
  const results = await lookupPublicIps({
    fetcher: async () => jsonResponse({ ip: '198.51.100.7' }),
    onResult: (result) => seen.push(result.id),
  })
  assert.equal(seen.length, 4)
  assert.deepEqual(seen.slice().sort(), ['ip-sb', 'ipapi-is', 'ipify', 'ipwho-is'])
  assert.equal(results.length, 4)
})
