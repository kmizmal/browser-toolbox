<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { apiTarget, API_TIMEOUT_MS, maskApiKey, probeOpenAi } from '../core/openAiProbe.mjs'

const base = ref('https://api.openai.com/v1'), operation = ref('models'), model = ref(''), prompt = ref(''), key = ref('')
const stream = ref(true), keyVisible = ref(false)
const models = ref([])
const error = ref(''), result = ref(null), busy = ref(false)
const pageOrigin = location.origin
let pending
const target = computed(() => {
  try { return { url:apiTarget(base.value, operation.value, pageOrigin) } }
  catch (e) { return { error:e.message } }
})
function cancel() { if (pending) { pending.abort(); pending = null }; busy.value = false }
function cancelByUser() {
  const request = pending
  cancel()
  if (request) error.value = '已取消请求 · 总耗时 ' + elapsed(request) + ' ms'
}
const elapsed = request => Math.round(performance.now() - request.startedAt)
function resetTarget() { cancel(); models.value = []; result.value = null; error.value = '' }
watch(base, () => { keyVisible.value = false; resetTarget() }, {flush:'sync'})
watch(key, resetTarget, {flush:'sync'})
function pickModel(event) {
  const value = event.target.value
  if (models.value.includes(value)) model.value = value
  event.target.value = ''
}
watch([operation, stream], () => { cancel(); result.value = null; error.value = '' }, {flush:'sync'})
onBeforeUnmount(() => { cancel(); key.value = ''; prompt.value = ''; result.value = null })
async function send() {
  if (busy.value) return
  result.value = null; error.value = ''
  if (target.value.error) { error.value = target.value.error; return }
  const request = new AbortController()
  request.startedAt = performance.now()
  pending = request; busy.value = true
  const timer = setTimeout(() => request.abort(), API_TIMEOUT_MS)
  try {
    const data = await probeOpenAi({base:base.value, operation:operation.value, model:model.value, prompt:prompt.value, key:key.value, stream:stream.value, pageOrigin, signal:request.signal})
    if (pending === request) {
      result.value = data
      if (data.models) models.value = data.models
    }
  } catch (e) {
    if (pending === request) error.value = request.signal.aborted
      ? '请求超时，已取消。总耗时 ' + elapsed(request) + ' ms'
      : e instanceof TypeError ? '请求未完成。请检查网络、CORS 或服务是否返回了重定向。'
      : '请求未完成，请检查 API Key、模型和消息的格式。'
  } finally {
    clearTimeout(timer)
    if (pending === request) { pending = null; busy.value = false }
  }
}
</script>

<template>
  <p class="intro">仅在点击发送后，从浏览器直连下方显示的服务。API Key（若填写）和测试消息会发给该服务，工具不会保存或使用第三方代理。只使用信任的地址，不要在公开网页输入生产密钥。</p>
  <section class="pane">
    <form @submit.prevent="send" autocomplete="off">
      <label for="openai-base">API Base URL（例如 https://api.openai.com/v1）</label>
      <input id="openai-base" v-model="base" maxlength="2048" spellcheck="false" required>
      <label for="openai-operation">请求类型</label>
      <select id="openai-operation" v-model="operation">
        <option value="models">GET /models</option>
        <option value="chat">POST /chat/completions</option>
        <option value="responses">POST /responses</option>
      </select>
      <label for="openai-key">API Key（可选）</label>
      <div class="key-field">
        <input id="openai-key" v-model="key" :type="keyVisible ? 'text' : 'password'" maxlength="2048" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off">
        <label class="key-switch">
          <input v-model="keyVisible" type="checkbox" role="switch" aria-controls="openai-key">
          <span class="key-switch-track" aria-hidden="true"></span>
          <span>显示 Key</span>
        </label>
      </div>
      <p v-if="key && !keyVisible" class="hint">Key 预览：<code>{{ maskApiKey(key) }}</code></p>
      <template v-if="operation !== 'models'">
        <template v-if="models.length">
          <label for="openai-model-menu">选择已获取的模型</label>
          <select id="openai-model-menu" value="" @change="pickModel">
            <option value="">选择模型…</option>
            <option v-for="name in models" :key="name" :value="name">{{ name }}</option>
          </select>
        </template>
        <label for="openai-model">模型名称（可手动输入）</label>
        <input id="openai-model" v-model="model" maxlength="256" spellcheck="false" required>
        <label for="openai-prompt">单轮测试消息</label>
        <textarea id="openai-prompt" v-model="prompt" rows="4" maxlength="16384" spellcheck="false" required></textarea>
        <label class="stream-switch"><input v-model="stream" type="checkbox"> 使用流式响应（测首字延迟）</label>
      </template>
      <p v-if="target.url" class="hint">目标：<code class="target">{{ target.url }}</code>。发送前请确认地址，换地址不会清空 Key。</p>
      <p v-else class="hint">{{ target.error }}</p>
      <p class="hint">服务必须允许浏览器跨域访问（CORS）；对话和 Responses 请求可能产生 API 费用，不计入 ChatGPT 订阅额度。</p>
      <div class="actions">
        <button type="submit" :disabled="busy || !target.url">发送测试请求</button>
        <button v-if="busy" type="button" class="secondary" @click="cancelByUser">取消</button>
      </div>
      <p v-if="busy" role="status">请求中…</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
  </section>
  <section v-if="result" class="pane result">
    <p role="status">HTTP {{ result.status }}{{ result.ok ? '' : ' · 服务返回错误' }} · 总耗时 {{ result.elapsed }} ms · 首字延迟 {{ result.first !== null ? result.first + ' ms' : result.streamed ? '未收到答案文本' : '不适用（仅流式）' }}</p>
    <p v-if="result.models" role="status">已获取 {{ result.models.length }} 个模型，可在生成请求中选择。</p>
    <p v-if="result.truncated">响应超过 256 KiB，仅显示开头。</p>
    <label for="openai-result">响应内容</label>
    <textarea id="openai-result" :value="result.text" rows="8" readonly spellcheck="false"></textarea>
  </section>
</template>

<style scoped>
.result { margin-top:1rem }
label { display:block; margin-top:.5rem }
input, textarea { width:100%; min-width:0; box-sizing:border-box }
.key-field { display:flex; gap:.4rem; align-items:stretch }
.key-switch { position:relative; flex-shrink:0; display:flex; align-items:center; gap:.35rem; margin:0; cursor:pointer; white-space:nowrap; font-size:.875rem }
.key-switch input { position:absolute; width:1px; height:1px; opacity:0 }
.key-switch-track { width:2.25rem; height:1.3rem; box-sizing:border-box; border:1px solid currentColor; border-radius:1rem; display:flex; align-items:center; padding:.14rem }
.key-switch-track::before { content:""; display:block; width:.82rem; height:.82rem; border-radius:50%; background:currentColor; transition:transform 150ms }
.key-switch input:checked + .key-switch-track { background:#12634d; color:#fff; border-color:#12634d }
.key-switch input:checked + .key-switch-track::before { transform:translateX(.92rem) }
.key-switch input:focus-visible + .key-switch-track { outline:2px solid currentColor; outline-offset:3px }
@media (prefers-reduced-motion: reduce) { .key-switch-track::before { transition:none } }
.stream-switch input { width:auto }
.target { overflow-wrap:anywhere }
</style>
