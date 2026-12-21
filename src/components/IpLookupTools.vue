<script setup>
import { onBeforeUnmount, ref } from 'vue'
import CopyResult from './CopyResult.vue'
import { lookupPublicIp } from '../core/ipLookup.mjs'

const ip = ref('')
const source = ref('')
const error = ref('')
const busy = ref(false)
let pending = null

async function run() {
  if (busy.value) return
  const controller = new AbortController()
  pending = controller
  busy.value = true
  error.value = ''
  ip.value = ''
  source.value = ''
  try {
    const result = await lookupPublicIp({ signal: controller.signal })
    if (pending === controller) {
      ip.value = result.ip
      source.value = result.service.name
    }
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
  <p class="intro">查询当前网络的公网出口 IP。浏览器不能直接读取公网 IP，只有点击查询时才会向外部服务发送请求。</p>
  <section class="pane">
    <p class="hint">点击查询后先请求 ipify，失败时再请求 ip.sb。你的 IP 地址会发送给这两个服务之一；结果只显示在本页，不保存，也不写入网址。</p>
    <div class="actions">
      <button type="button" :disabled="busy" @click="run">{{ busy ? '正在查询…' : '查询公网 IP' }}</button>
    </div>
    <p v-if="busy" role="status">正在向 IP 查询服务请求…</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
  <section v-if="ip" class="pane result">
    <h2>公网出口 IP</h2>
    <p class="ip-value"><code>{{ ip }}</code></p>
    <p class="hint">结果来自 {{ source }}。使用代理、VPN 或 IPv6 时，显示的地址可能不同。</p>
    <CopyResult :value="ip" />
  </section>
</template>

<style scoped>
.result { margin-top:1rem }
.ip-value { font-size:1.35rem; font-weight:600; margin:.5rem 0 }
</style>
