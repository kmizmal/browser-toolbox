import test from 'node:test'
import assert from 'node:assert/strict'
import { apiTarget, maskApiKey, probeOpenAi } from '../src/core/openAiProbe.mjs'
const defaults = {base:'https://example.test/gateway/v1/', operation:'models', model:'model', prompt:'hello', key:'', pageOrigin:'http://app.test'}

test('forms only permitted target URLs, rejects ambiguous URLs', () => {
  assert.equal(apiTarget(defaults.base, 'chat'), 'https://example.test/gateway/v1/chat/completions')
  assert.equal(apiTarget('http://127.0.0.1:8080/v1', 'models'), 'http://127.0.0.1:8080/v1/models')
  assert.equal(apiTarget('http://app.test/v1', 'models', defaults.pageOrigin), 'http://app.test/v1/models')
  for (const url of ['http://example.test', 'https://foo@example.test/v1', 'https://example.test/v1?', 'https://example.test/v1#x', 'https://example.test/v1/models', 'javascript:alert(1)']) assert.throws(() => apiTarget(url, 'models'))
})

test('mock model and chat requests send no cookies or redirects and redact a reflected test key', async () => {
  const signal = new AbortController().signal
  let calls = 0
  const models = await probeOpenAi({...defaults, signal}, async (url, init) => {
    calls++
    assert.equal(url, 'https://example.test/gateway/v1/models')
    assert.equal(init.method, 'GET')
    assert.equal(init.headers.Authorization, undefined)
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'error')
    assert.equal(init.signal, signal)
    return Response.json({data:[{id:'sample'}]})
  })
  assert.match(models.text, /sample/)
  const mockKey = 'dummy-public-test-key'
  const chat = await probeOpenAi({...defaults, operation:'chat', key:mockKey}, async (_url, init) => {
    calls++
    assert.equal(init.method, 'POST')
    assert.equal(init.headers.Authorization, 'Bearer ' + mockKey)
    assert.deepEqual(JSON.parse(init.body), {model:'model', messages:[{role:'user', content:'hello'}], stream:false})
    return Response.json({choices:[{message:{content:'echo: ' + mockKey}}]})
  })
  assert.equal(calls, 2)
  assert.equal(chat.text, 'echo: [已隐藏]')
  assert.equal(chat.status, 200)
})

test('shows HTTP errors, truncates bounded response, and avoids fetch for malformed fields', async () => {
  const failure = await probeOpenAi(defaults, async () => Response.json({error:{message:'unavailable'}}, {status:503}))
  assert.equal(failure.status, 503)
  assert.equal(failure.text, 'unavailable')
  const large = await probeOpenAi(defaults, async () => new Response('a'.repeat(300_000)))
  assert.equal(large.truncated, true)
  assert.equal(large.text.length, 262_144)
  await assert.rejects(probeOpenAi({...defaults, operation:'chat', prompt:''}, () => assert.fail('should not fetch')), /模型和测试消息/)
})

test('Responses route uses native input payload; non-streaming has no first-text measurement', async () => {
  const result = await probeOpenAi({...defaults, operation:'responses'}, async (url, init) => {
    assert.equal(url, 'https://example.test/gateway/v1/responses')
    assert.deepEqual(JSON.parse(init.body), {model:'model',input:'hello',stream:false})
    return Response.json({output:[{type:'reasoning'}, {type:'message',content:[{type:'output_text',text:'回答'}]}]})
  })
  assert.equal(result.text, '回答')
  assert.equal(result.first, null)
  assert.equal(result.streamed, false)
  assert.throws(() => apiTarget('https://example.test/v1/responses', 'responses'))
})

function mockSse(chunks) {
  const encoder = new TextEncoder()
  return new Response(new ReadableStream({
    async pull(controller) {
      if (!chunks.length) { controller.close(); return }
      const [text, pause] = chunks.shift()
      if (pause) await new Promise(resolve => setTimeout(resolve, pause))
      controller.enqueue(encoder.encode(text))
    }
  }), {headers:{'Content-Type':'text/event-stream; charset=utf-8'}})
}
test('Chat streams ignore role, reasoning and whitespace; assemble split SSE frames with first and total latency', async () => {
  const data = await probeOpenAi({...defaults, operation:'chat', stream:true}, async (_url, init) => {
    assert.equal(init.headers.Accept, 'text/event-stream')
    return mockSse([
      [': keepalive\r\n\r\ndata: {"choices":[{"delta":{"role":"assistant"}}]}\r\n\r\n'],
      ['data: {"choices":[{"delta":{"reasoning_content":"hidden","content":" "}}]}\n\ndata: {"choices":[{"del'],
      ['ta":{"content":"答案"}}]}\n\n', 18],
      ['data: {"choices":[{"delta":{"content":"。"}}]}\n\ndata: [DONE]\n\n', 18]
    ])
  })
  assert.equal(data.text, ' 答案。')
  assert.equal(data.streamed, true)
  assert.equal(typeof data.first, 'number')
  assert.ok(data.first < data.elapsed)
})
test('Responses stream ignores reasoning and handles completed / failed streams', async () => {
  const noAnswer = await probeOpenAi({...defaults, operation:'responses', stream:true}, async () =>
    mockSse([['event: response.reasoning_text.delta\ndata: {"type":"response.reasoning_text.delta","delta":"hidden"}\n\n'], ['data: {"type":"response.completed"}\n\n']]))
  assert.equal(noAnswer.first, null)
  assert.equal(noAnswer.streamed, true)
  const failure = await probeOpenAi({...defaults, operation:'responses', stream:true}, async () =>
    mockSse([['data: {"type":"response.output_text.delta","delta":"partial"}\n\n'], ['data: {"type":"response.failed","response":{"error":{"message":"failed"}}}\n\n']]))
  assert.equal(failure.ok, false)
  assert.equal(failure.text, 'partial\nfailed')
  assert.equal(typeof failure.first, 'number')
})

test('key preview retains at most half of short keys and hides very short ones', () => {
  assert.equal(maskApiKey(''), '')
  assert.equal(maskApiKey('ab'), '••••')
  assert.equal(maskApiKey('abcd'), 'a••••d')
  assert.equal(maskApiKey('  sk-dummy-loopback-123456  '), 'sk-d••••3456')
})

test('model IDs deduplicate, omit malformed and reflected keys, and require successful complete JSON', async () => {
  const key = 'dummy-public-model-key';
  const data = [{id:'m1'},{id:'m1'},{id:'m2'},{id:key},{id:'reflected-' + key},{id:''},{id:' padded '},{id:4},{id:'a'.repeat(257)},null];
  const ok = await probeOpenAi({...defaults,key}, async () => Response.json({data}));
  assert.deepEqual(ok.models, ['m1','m2']);
  assert.ok(!ok.text.includes(key));
  const error = await probeOpenAi(defaults, async () => Response.json({data}, {status:400}));
  assert.equal(error.models, undefined);
  const partial = await probeOpenAi(defaults, async () => Response.json({data,padding:'x'.repeat(300_000)}));
  assert.equal(partial.truncated, true);
  assert.equal(partial.models, undefined);
});
