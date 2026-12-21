export const IP_LOOKUP_TIMEOUT_MS = 8000
export const IP_LOOKUP_FAILED_MESSAGE = '两个 IP 查询服务均未返回结果，请检查网络后重试。'

export const IP_SERVICES = [
  { id: 'ipify', name: 'ipify', url: 'https://api64.ipify.org?format=json' },
  { id: 'ip-sb', name: 'ip.sb', url: 'https://api.ip.sb/jsonip' },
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

export function readIpResponse(text) {
  let payload
  try {
    payload = JSON.parse(text)
  } catch {
    throw new Error('IP 查询服务返回的不是有效 JSON。')
  }
  const ip = payload?.ip
  if (typeof ip !== 'string' || !isIpAddress(ip)) throw new Error('IP 查询服务返回的地址无效。')
  return ip
}

function abortPromise(signal) {
  return new Promise((_, reject) => {
    if (signal.aborted) { reject(signal.reason); return }
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
}

export async function lookupPublicIp({ signal, fetcher = globalThis.fetch, timeoutMs = IP_LOOKUP_TIMEOUT_MS, services = IP_SERVICES } = {}) {
  let lastError
  for (const service of services) {
    if (signal?.aborted) throw signal.reason
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(new DOMException(`${service.name} 响应超时。`, 'TimeoutError')), timeoutMs)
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
      if (!response.ok) throw new Error(`${service.name} 返回 HTTP ${response.status}。`)
      return readIpResponse(await response.text())
    })()
    attempt.catch(() => {})
    try {
      const ip = await Promise.race([attempt, abortPromise(controller.signal)])
      if (signal?.aborted) throw signal.reason
      return { ip, service }
    } catch (error) {
      if (signal?.aborted) throw signal.reason
      lastError = error
    } finally {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', onAbort)
    }
  }
  throw new Error(IP_LOOKUP_FAILED_MESSAGE, { cause: lastError })
}
