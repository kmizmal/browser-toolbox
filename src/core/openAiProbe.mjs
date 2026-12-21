const MAX_BYTES = 256 * 1024
export const API_TIMEOUT_MS = 30_000

export function apiTarget(input, operation, pageOrigin) {
  let base
  try { base = new URL(input.trim()) } catch { throw Error('请输入完整的 API Base URL。') }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
  if (base.protocol !== 'https:' && !(base.protocol === 'http:' && (loopback || base.origin === pageOrigin))) throw Error('请使用 HTTPS；HTTP 只允许当前页面同源或本机回环地址。')
  if (base.username || base.password || base.search || base.hash || /[?#]/.test(input)) throw Error('Base URL 不能含凭据、查询参数或片段。')
  const path = base.pathname.replace(/\/+$/, '')
  if (/(?:\/models|\/chat\/completions|\/responses)$/.test(path)) throw Error('请填写 Base URL（通常以 /v1 结尾），不要填写完整接口路径。')
  const suffix = operation === 'models' ? '/models' : operation === 'chat' ? '/chat/completions' : operation === 'responses' ? '/responses' : null
  if (!suffix) throw Error('不支持该请求。')
  base.pathname = path + suffix
  return base.href
}

async function bodyText(response, onChunk) {
  const reader = response.body?.getReader()
  if (!reader) return { text:'', truncated:false }
  const decoder = new TextDecoder()
  let text = '', size = 0, truncated = false, terminated = false
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const length = Math.min(value.length, MAX_BYTES - size)
      const piece = decoder.decode(value.subarray(0, length), {stream:true})
      text += piece
      if (onChunk?.(piece)) { terminated = true; break }
      size += length
      if (value.length > length) { truncated = true; break }
    }
    text += decoder.decode()
  } finally {
    if (truncated || terminated) void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  return { text, truncated }
}

function streamParser(operation, began) {
  let buffer = '', output = '', first = null, terminalError = ''
  function feed(piece) {
    buffer += piece
    for (;;) {
      const boundary = /(?:\r?\n){2}/.exec(buffer)
      if (!boundary) return false
      const event = buffer.slice(0, boundary.index)
      buffer = buffer.slice(boundary.index + boundary[0].length)
      const data = event.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).replace(/^ /, '')).join('\n')
      if (data === '[DONE]') return true
      let packet
      try { packet = JSON.parse(data) } catch { continue }
      const delta = operation === 'chat' ? packet?.choices?.[0]?.delta?.content : packet?.type === 'response.output_text.delta' ? packet.delta : null
      if (typeof delta === 'string') {
        if (first === null && delta.trim()) first = Math.round(performance.now()-began)
        output += delta
      }
      if (packet?.type === 'error' || packet?.type === 'response.failed' || packet?.type === 'response.incomplete' || packet?.error) {
        terminalError = packet?.error?.message || packet?.response?.error?.message || '生成未完成。'
        return true
      }
      if (packet?.type === 'response.completed') return true
    }
  }
  return { feed, result: () => ({ output, first, terminalError }) }
}

function responseContent(data) {
  if (typeof data?.output_text === 'string') return data.output_text
  if (!Array.isArray(data?.output)) return null
  const parts = data.output.filter(item => item?.type === 'message' && Array.isArray(item.content)).flatMap(item => item.content)
  const texts = parts.filter(item => item?.type === 'output_text' && typeof item.text === 'string').map(item => item.text)
  return texts.length ? texts.join('') : null
}

export async function probeOpenAi({base, operation, model, prompt, key, stream = false, pageOrigin, signal}, fetcher = globalThis.fetch) {
  const url = apiTarget(base, operation, pageOrigin)
  const headers = { Accept:'application/json' }
  const token = key.trim()
  const redact = text => token ? text.replaceAll(token, '[已隐藏]') : text
  if (token) {
    if (!/^[A-Za-z0-9._~+/=-]{1,2048}$/.test(token)) throw Error('API Key 格式无效。')
    headers.Authorization = 'Bearer ' + token
  }
  const init = {method:'GET', headers, credentials:'omit', redirect:'error', cache:'no-store', referrerPolicy:'no-referrer', signal}
  if (operation !== 'models') {
    if (!model.trim() || !prompt.trim()) throw Error('请输入模型和测试消息。')
    if (model.length > 256 || prompt.length > 16_384) throw Error('模型名或测试消息过长。')
    init.method = 'POST'
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(operation === 'responses'
      ? {model:model.trim(), input:prompt, stream}
      : {model:model.trim(), messages:[{role:'user', content:prompt}], stream})
    if (stream) headers.Accept = 'text/event-stream'
  }
  const began = performance.now()
  const response = await fetcher(url, init)
  const parser = stream && operation !== 'models' && response.ok && /^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '') ? streamParser(operation, began) : null
  const { text, truncated } = await bodyText(response, parser?.feed)
  const parsed = parser?.result()
  let data
  if (!truncated) { try { data = JSON.parse(text) } catch { /* not JSON */ } }
  const models = operation === 'models' && response.ok && !truncated && Array.isArray(data?.data)
    ? [...new Set(data.data.map(item => item?.id).filter(id => typeof id === 'string' && id.length <= 256 && id.trim() && id.trim() === id && !/[\u0000-\u001f\u007f]/.test(id) && (!token || !id.includes(token))))]
    : undefined
  let output = text
  if (parsed) output = parsed.terminalError ? [parsed.output, parsed.terminalError].filter(Boolean).join('\n') : parsed.output
  else if (response.ok && operation === 'responses' && responseContent(data) !== null) output = responseContent(data)
  else if (response.ok && operation === 'chat' && typeof data?.choices?.[0]?.message?.content === 'string') output = data.choices[0].message.content
  else if (!response.ok && typeof data?.error?.message === 'string') output = data.error.message
  else if (data !== undefined) output = JSON.stringify(data, null, 2)
  if (truncated && token) {
    for (let i = token.length - 1; i >= 4; i--) {
      if (output.endsWith(token.slice(0, i))) { output = output.slice(0, -i) + '[已隐藏]'; break }
    }
  }
  return { status:response.status, ok:response.ok && !parsed?.terminalError, first:parsed?.first ?? null, streamed:!!parser, ...(models ? { models } : {}), elapsed:Math.round(performance.now()-began), text:redact(output), truncated }
}

export function maskApiKey(input) {
  const key = Array.from(input.trim())
  if (!key.length) return ''
  const edge = Math.min(4, Math.floor(key.length / 4))
  return edge ? key.slice(0, edge).join('') + '••••' + key.slice(-edge).join('') : '••••'
}
