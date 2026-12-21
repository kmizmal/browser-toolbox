<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { generateSteamCode, generateTotp, importTotpKey, parseTotpAccount } from '../core/totp.mjs'

const input = ref(''), error = ref(''), busy = ref(false)
const code = ref(''), remaining = ref(null)
let timer, revision = 0, current

function reset() {
  revision++
  current = null
  code.value = ''
  remaining.value = null
  error.value = ''
  busy.value = false
}
watch(input, reset, { flush: 'sync' })
function clear() { input.value = ''; reset() }

function tick() {
  const view = current
  if (!view) return
  const now = Date.now()
  const seconds = Math.floor(now / 1000)
  const step = Math.floor(seconds / view.period)
  remaining.value = view.period - seconds % view.period
  if (view.step === step) return
  view.step = step
  code.value = ''
  const request = ++view.request
  const pending = view.steam ? generateSteamCode(view.key, now) : generateTotp(view.key, view.digits, view.period, now)
  pending.then(
    value => { if (current === view && view.request === request) code.value = value },
    () => { if (current === view && view.request === request) error.value = '验证码生成失败。' }
  )
}
async function viewCode() {
  reset()
  const ticket = revision
  busy.value = true
  let config
  try {
    config = parseTotpAccount(input.value)
    const key = await importTotpKey(config)
    if (ticket !== revision) return
    current = { key, digits: config.digits, period: config.period, steam: config.steam, request: 0 }
    tick()
  } catch (e) {
    if (ticket === revision) error.value = e instanceof Error ? e.message : '无法查看验证码。'
  } finally {
    config?.secret.fill(0)
    if (ticket === revision) busy.value = false
  }
}
onMounted(() => { timer = setInterval(tick, 200) })
onBeforeUnmount(() => { clearInterval(timer); clear() })
</script>

<template>
  <p class="intro">临时查看 TOTP 验证码。密钥只在此页面本地处理，不上传、不保存；编辑、清空、离开或刷新即结束查看。</p>
  <section class="pane">
    <form @submit.prevent="viewCode" autocomplete="off">
      <label for="totp-secret">Base32 密钥、otpauth://totp URI 或 Steam 密钥链接</label>
      <input id="totp-secret" v-model="input" type="text" maxlength="4096" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" required>
      <p class="hint">Base32 默认 SHA-1、6 位、30 秒。Steam 支持 steam://&lt;Base32 密钥&gt;，生成 5 字符 Steam Guard 验证码，不会打开客户端。请确保设备时间准确。</p>
      <div class="actions">
        <button type="submit" :disabled="busy">查看验证码</button>
        <button type="button" class="secondary" @click="clear">清空</button>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
  </section>
  <section v-if="remaining !== null" class="pane result">
    <h2>当前验证码</h2>
    <code>{{ code || '—' }}</code>
    <p>{{ remaining }} 秒后更新</p>
  </section>
</template>

<style scoped>
.result { margin-top:1rem }
.result code { font-size:1.75rem; font-variant-numeric:tabular-nums }
label { display:block }
input { width:100%; box-sizing:border-box }
</style>
