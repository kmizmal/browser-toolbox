<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import CopyResult from './CopyResult.vue'
import { decryptAes, encryptAes, MAX_AES_BYTES, MAX_AES_CIPHERTEXT_LENGTH, MAX_AES_PASSWORD_LENGTH } from '../core/aes.mjs'

const operation = ref('encrypt'), password = ref(''), input = ref('')
const error = ref(''), result = ref(null), busy = ref(false)
let revision = 0
function reset() { revision++; result.value = null; error.value = ''; busy.value = false }
watch([password,input,operation], reset, { flush: 'sync' })
watch(operation, () => { input.value = '' }, { flush:'sync' })
function clear() { input.value = ''; password.value = ''; reset() }
onBeforeUnmount(clear)
async function run() {
  reset()
  const current = revision
  busy.value = true
  try {
    const output = await (operation.value === 'encrypt' ? encryptAes : decryptAes)(input.value, password.value)
    if (current === revision) result.value = output
  } catch (e) {
    if (current === revision) error.value = e instanceof Error ? e.message : '操作失败。'
  } finally {
    if (current === revision) busy.value = false
  }
}
</script>

<template>
  <p class="intro">使用 AES-256-GCM 和密码加密或解密文本。密码、明文和密文仅在当前页面处理，不上传、不保存。请使用 HTTPS 或 localhost。</p>
  <section class="pane">
    <form @submit.prevent="run" autocomplete="off">
      <div class="settings">
        <label for="aes-operation">操作
          <select id="aes-operation" v-model="operation"><option value="encrypt">加密</option><option value="decrypt">解密</option></select>
        </label>
      </div>
      <label for="aes-password">密码</label>
      <input id="aes-password" v-model="password" type="password" autocomplete="off" spellcheck="false" :maxlength="MAX_AES_PASSWORD_LENGTH" required>
      <label for="aes-input">{{ operation === 'encrypt' ? '明文' : '密文' }}</label>
      <textarea id="aes-input" v-model="input" :maxlength="operation === 'encrypt' ? MAX_AES_BYTES : MAX_AES_CIPHERTEXT_LENGTH" rows="6" spellcheck="false"></textarea>
      <p class="hint">明文最多 1 MiB。只解本工具生成的 aesgcm-v1 密文；请保管好密码，忘记后无法恢复。</p>
      <div class="actions">
        <button type="submit" :disabled="busy">{{ operation === 'encrypt' ? '加密文本' : '解密文本' }}</button>
        <button type="button" class="secondary" @click="clear">清空</button>
      </div>
      <p v-if="busy" role="status">正在处理…</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
  </section>
  <section v-if="result !== null" class="pane result">
    <label for="aes-result">{{ operation === 'encrypt' ? '密文结果' : '明文结果' }}</label>
    <p v-if="result === ''" role="status">已解密，明文为空。</p>
    <textarea id="aes-result" :value="result" rows="6" readonly spellcheck="false"></textarea>
    <CopyResult v-if="result" :value="result" />
  </section>
</template>

<style scoped>
.result { margin-top:1rem }
label { display:block; margin-top:.4rem }
input, textarea { min-width:0; width:100%; box-sizing:border-box }
textarea { font-family:monospace }
</style>
