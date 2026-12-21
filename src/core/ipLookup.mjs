export const IP_LOOKUP_TIMEOUT_MS = 8000
export const IP_LOOKUP_FAILED_MESSAGE = '四个 IP 查询服务均未返回结果，请检查网络后重试。'

export const IP_SERVICES = [
  { id: 'ipify', name: 'ipify', url: 'https://api64.ipify.org?format=json' },
  { id: 'ip-sb', name: 'ip.sb', url: 'https://api.ip.sb/jsonip' },
  { id: 'ipwho-is', name: 'ipwho.is', url: 'https://ipwho.is/' },
  { id: 'ipapi-is', name: 'api.ipapi.is', url: 'https://api.ipapi.is/' },
]

function isIPv4(value) {
  const parts = value.split('.')
  return parts.length === 4 && parts.every((part) => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
}

function isIPv6(value) {
  if (!value.includes(':') || !/^[0-9a-f:.]+$/i.test(value)) return false
  try {
    return new URL(`http://[${value}]/`).protocol === 'http:'
  } catch {
    return false
  }
}

export function isIpAddress(value) {
  return typeof value === 'string' && (isIPv4(value) || isIPv6(value))
}

function addDetail(details, label, value) {
  if (value === undefined || value === null || value === '') return
  details.push({ label, value: typeof value === 'boolean' ? (value ? '是' : '否') : String(value) })
}

function readIpwhoDetails(payload) {
  const details = []
  const connection = payload.connection ?? {}
  const timezone = payload.timezone ?? {}
  addDetail(details, 'IP 类型', payload.type)
  addDetail(details, '国家/地区', [payload.flag?.emoji, payload.country].filter(Boolean).join(' '))
  addDetail(details, '州/省', payload.region)
  addDetail(details, '城市', payload.city)
  addDetail(details, '大陆', payload.continent)
  addDetail(details, 'ASN', connection.asn == null ? '' : `AS${connection.asn}`)
  addDetail(details, '组织', connection.org)
  addDetail(details, 'ISP', connection.isp)
  addDetail(details, '域名', connection.domain)
  addDetail(details, '时区', timezone.id)
  addDetail(details, 'UTC 偏移', timezone.utc ? `UTC${timezone.utc}` : '')
  if (Number.isFinite(payload.latitude) && Number.isFinite(payload.longitude)) {
    addDetail(details, '坐标', `${payload.latitude}, ${payload.longitude}`)
  }
  addDetail(details, '邮编', payload.postal)
  addDetail(details, '区号', payload.calling_code ? `+${payload.calling_code}` : '')
  addDetail(details, '首都', payload.capital)
  if (typeof payload.is_eu === 'boolean') addDetail(details, '欧盟', payload.is_eu)
  addDetail(details, '接壤国家', payload.borders)
  return details
}

function readIpapiDetails(payload) {
  const details = []
  addDetail(details, '主机名', payload.hostname)
  addDetail(details, '公司', payload.company)
  addDetail(details, 'ASN', payload.asn)
  addDetail(details, '国家', payload.country)
  addDetail(details, '州/省', payload.region)
  addDetail(details, '城市', payload.city)
  addDetail(details, '时区', payload.timezone)
  if (Number.isFinite(payload.lat) && Number.isFinite(payload.lon)) {
    addDetail(details, '坐标', `${payload.lat}, ${payload.lon}`)
  }
  if (typeof payload.is_bogon === 'boolean') addDetail(details, '保留地址', payload.is_bogon)
  return details
}

const DETAIL_BUILDERS = {
  'ipwho-is': readIpwhoDetails,
  'ipapi-is': readIpapiDetails,
}

export function readIpResponse(text, serviceId) {
  let payload
  try {
    payload = JSON.parse(text)
  } catch {
    throw new Error('IP 查询服务返回的不是有效 JSON。')
  }
  if (payload?.success === false) {
    throw new Error(typeof payload.message === 'string' && payload.message ? payload.message : 'IP 查询服务报告查询失败。')
  }
  const ip = payload?.ip
  if (typeof ip !== 'string' || !isIpAddress(ip)) throw new Error('IP 查询服务返回的地址无效。')
  const details = DETAIL_BUILDERS[serviceId]?.(payload) ?? []
  return { ip, details, raw: payload }
}

function abortPromise(signal) {
  return new Promise((_, reject) => {
    if (signal.aborted) { reject(signal.reason); return }
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
}

function errorMessage(error) {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  return '查询失败，请稍后重试。'
}

async function lookupService(service, { signal, fetcher, timeoutMs }) {
  if (signal?.aborted) throw signal.reason
  const controller = new AbortController()
  const timeout = setTimeout(() => {
    controller.abort(new DOMException(`${service.name} 响应超时。`, 'TimeoutError'))
  }, timeoutMs)
  const onAbort = () => controller.abort(signal.reason)
  signal?.addEventListener('abort', onAbort, { once: true })

  const attempt = (async () => {
    const response = await fetcher(service.url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    const text = await response.text()
    if (!response.ok) {
      let detail = ''
      try {
        const payload = JSON.parse(text)
        detail = typeof payload?.error === 'string' ? payload.error : typeof payload?.message === 'string' ? payload.message : ''
      } catch {}
      throw new Error(`${service.name} 返回 HTTP ${response.status}${detail ? `：${detail}` : ''}。`)
    }
    return readIpResponse(text, service.id)
  })()
  attempt.catch(() => {})

  try {
    const { ip, details, raw } = await Promise.race([attempt, abortPromise(controller.signal)])
    if (signal?.aborted) throw signal.reason
    return { ...service, status: 'success', ip, details, raw }
  } catch (error) {
    if (signal?.aborted) throw signal.reason
    return { ...service, status: 'error', error: errorMessage(error) }
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', onAbort)
  }
}

export async function lookupPublicIps({ signal, fetcher = globalThis.fetch, timeoutMs = IP_LOOKUP_TIMEOUT_MS, services = IP_SERVICES, onResult } = {}) {
  if (signal?.aborted) throw signal.reason
  return Promise.all(services.map(async (service) => {
    const result = await lookupService(service, { signal, fetcher, timeoutMs })
    onResult?.(result)
    return result
  }))
}
