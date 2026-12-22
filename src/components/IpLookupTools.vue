<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import CopyResult from './CopyResult.vue'
import { IP_LOOKUP_FAILED_MESSAGE, IP_SERVICES, lookupPublicIps } from '../core/ipLookup.mjs'

const results = ref([])
const busy = ref(false)
const error = ref('')
let pending = null

const successes = computed(() => results.value.filter((result) => result.status === 'success'))
const distinctIps = computed(() => new Set(successes.value.map((result) => result.ip)))
const allFailed = computed(() => !busy.value && results.value.length > 0 && successes.value.length === 0)
const finishedCount = computed(() => results.value.filter((result) => result.status !== 'pending').length)
const progressText = computed(() => busy.value
  ? `正在同时查询 ${results.value.length} 个服务，已完成 ${finishedCount.value} 个…`
  : '')
const summary = computed(() => {
  if (busy.value || !successes.value.length) return ''
  if (distinctIps.value.size === 1) return `${successes.value.length} 个服务返回的 IP 一致。`
  return `${successes.value.length} 个服务返回了 ${distinctIps.value.size} 个不同的 IP，请对照判断。`
})

function statusLabel(status) {
  if (status === 'success') return '成功'
  if (status === 'error') return '失败'
  return '请求中'
}

async function run() {
  if (busy.value) return
  const controller = new AbortController()
  pending = controller
  busy.value = true
  error.value = ''
  results.value = IP_SERVICES.map(({ id, name, url }) => ({ id, name, url, status: 'pending' }))
  try {
    await lookupPublicIps({
      signal: controller.signal,
      onResult(result) {
        if (pending !== controller) return
        results.value = results.value.map((item) => item.id === result.id ? result : item)
      },
    })
  } catch (err) {
    if (pending === controller && !controller.signal.aborted) {
      error.value = err instanceof Error ? err.message : '查询失败，请稍后重试。'
    }
  } finally {
    if (pending === controller) {
      pending = null
      busy.value = false
    }
  }
}

onBeforeUnmount(() => {
  pending?.abort()
  pending = null
})
</script>

<template>
  <p class="intro">同时向四个 IP 查询服务查询当前网络的公网出口 IP，并对照各服务返回的地址和附加信息。浏览器不能直接读取公网 IP，只有点击查询时才会发送请求。</p>
  <section class="pane">
    <p class="hint">点击后同时请求 ipify、ip.sb、ipwho.is 和 api.ipapi.is。你的 IP 地址会发送给这四个服务；结果只显示在本页，不保存，也不写入网址。</p>
    <div class="actions">
      <button type="button" :disabled="busy" @click="run">{{ busy ? '正在查询…' : '查询公网 IP' }}</button>
    </div>
    <p v-if="busy" role="status">{{ progressText }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
  <section v-if="results.length" class="pane comparison">
    <div class="comparison-head">
      <h2>查询结果对照</h2>
      <p v-if="summary" class="summary" role="status">{{ summary }}</p>
    </div>
    <p v-if="allFailed" class="error" role="alert">{{ IP_LOOKUP_FAILED_MESSAGE }}</p>
    <div class="result-grid">
      <article v-for="result in results" :key="result.id" class="result-card" :class="result.status">
        <header class="card-head">
          <h3>{{ result.name }}</h3>
          <span class="status">{{ statusLabel(result.status) }}</span>
        </header>
        <template v-if="result.status === 'success'">
          <p class="ip-value"><code>{{ result.ip }}</code></p>
          <dl v-if="result.details.length" class="details">
            <div v-for="detail in result.details" :key="detail.label">
              <dt>{{ detail.label }}</dt>
              <dd>{{ detail.value }}</dd>
            </div>
          </dl>
          <p v-else class="hint">该服务未提供附加信息。</p>
          <details v-if="result.raw" class="raw">
            <summary>完整响应</summary>
            <pre>{{ JSON.stringify(result.raw, null, 2) }}</pre>
          </details>
          <CopyResult :value="result.ip" />
        </template>
        <p v-else-if="result.status === 'error'" class="error">{{ result.error }}</p>
        <p v-else class="hint">请求中…</p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.comparison { margin-top: 1rem }
.comparison-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: .35rem .8rem; margin-bottom: .65rem }
.comparison-head h2 { margin: 0; font-size: 1.05rem }
.summary { margin: 0; font-weight: 600 }
.result-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); align-items: start; gap: .75rem }
.result-card { min-width: 0; padding: .8rem .9rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface-soft) }
.result-card.success { border-color: var(--accent-line) }
.card-head { display: flex; align-items: center; justify-content: space-between; gap: .5rem }
.card-head h3 { margin: 0; font-size: 1rem }
.status { flex: none; padding: .1rem .45rem; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-size: .78rem; font-weight: 650 }
.result-card.error .status { background: var(--error-soft); color: var(--error) }
.result-card.pending .status { background: var(--surface); color: var(--muted) }
.ip-value { margin: .55rem 0; font-size: 1.2rem; font-weight: 600 }
.details { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .2rem .6rem; margin: .55rem 0; font-size: .84rem }
.details > div { display: contents }
.details dt { color: var(--muted); white-space: nowrap }
.details dd { margin: 0; min-width: 0; overflow-wrap: anywhere }
.raw { margin: .5rem 0 }
.raw summary { cursor: pointer; color: var(--accent); font-size: .84rem }
.raw pre { max-height: 16rem; margin: .4rem 0 0; padding: .5rem; overflow: auto; border-radius: .3rem; background: var(--surface); font-size: .78rem; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere }
.result-card .copy { margin-top: .5rem }
</style>
