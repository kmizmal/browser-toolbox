<script setup>
import { ref, watch } from 'vue'
import CopyResult from './CopyResult.vue'
import { md5Text } from '../core/md5.mjs'

const MAX_TEXT = 1_000_000
const input = ref(''), result = ref(''), error = ref('')
function clearResult() { result.value = ''; error.value = '' }
watch(input, clearResult, { flush: 'sync' })
function clear() { input.value = ''; clearResult() }
function run() {
  clearResult()
  if (input.value.length > MAX_TEXT) { error.value = '文本过长，请缩短后再计算。'; return }
  result.value = md5Text(input.value)
}
</script>

<template>
  <p class="intro">计算 UTF-8 文本的 MD5 摘要。MD5 不是加密，不应用于密码存储、数字签名或验证文件是否被恶意篡改。输入与结果仅在本地处理，不上传、不保存。</p>
  <section class="pane">
    <form @submit.prevent="run">
      <label for="md5-text">输入文本</label>
      <textarea id="md5-text" v-model="input" rows="8" :maxlength="MAX_TEXT" spellcheck="false"></textarea>
      <p class="hint">保留输入中的空格与换行，也可以计算空文本。</p>
      <div class="actions">
        <button type="submit">计算 MD5</button>
        <button type="button" class="secondary" @click="clear">清空</button>
      </div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
  </section>
  <section v-if="result" class="pane result">
    <label for="md5-result">MD5 摘要（32 个十六进制字符）</label>
    <textarea id="md5-result" :value="result" rows="2" readonly spellcheck="false"></textarea>
    <CopyResult :value="result" />
  </section>
</template>

<style scoped>
.result { margin-top:1rem }
label { display:block }
textarea { min-width:0; width:100%; box-sizing:border-box; font-family:monospace }
</style>
