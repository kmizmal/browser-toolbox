<script setup>
import { computed, ref } from 'vue'
import CopyResult from './CopyResult.vue'
import { convertRadix, MAX_FRACTION_DIGITS, MAX_RADIX_DIGITS } from '../core/radix.mjs'

const quick = [2, 4, 8, 10, 16, 32]
const bases = Array.from({ length: 35 }, (_, i) => i + 2)
const source = ref(10), target = ref(16), input = ref('')
const converted = computed(() => {
  if (!input.value.trim()) return null
  try { return convertRadix(input.value, source.value, target.value) }
  catch (e) { return { error: e.message } }
})
</script>

<template>
  <p class="intro">在 2–36 进制之间转换整数和小数，输入即算。不上传、不保存。</p>
  <section class="pane radix-pane">
    <fieldset>
      <legend>来源进制</legend>
      <div class="radix-options">
        <button v-for="base in quick" :key="base" type="button" class="secondary" :aria-pressed="source === base" @click="source = base">{{ base }}</button>
        <label>自选来源 <select v-model="source"><option v-for="base in bases" :key="base" :value="base">{{ base }}</option></select></label>
      </div>
    </fieldset>
    <label for="radix-input">原始数值</label>
    <textarea id="radix-input" v-model="input" rows="3" :maxlength="MAX_RADIX_DIGITS + 12" autocomplete="off" spellcheck="false" placeholder="例如：255.5"></textarea>
    <p v-if="converted?.error" class="error" role="alert">{{ converted.error }}</p>
    <fieldset>
      <legend>目标进制</legend>
      <div class="radix-options">
        <button v-for="base in quick" :key="base" type="button" class="secondary" :aria-pressed="target === base" @click="target = base">{{ base }}</button>
        <label>自选目标 <select v-model="target"><option v-for="base in bases" :key="base" :value="base">{{ base }}</option></select></label>
      </div>
    </fieldset>
    <label for="radix-result">转换结果（{{ target }} 进制）</label>
    <textarea id="radix-result" :value="converted?.value ?? ''" rows="3" readonly spellcheck="false"></textarea>
    <p v-if="converted?.approximate" role="status">近似值：只保留前 {{ MAX_FRACTION_DIGITS }} 位小数，不四舍五入。</p>
    <CopyResult v-if="converted?.value" :value="converted.value" />
    <p class="hint">可带正负号；二、八、十六进制分别可带 0b、0o、0x。十进制支持科学计数法，例如 1.25e-3。整数精确转换，输入最多 {{ MAX_RADIX_DIGITS }} 位数字。</p>
  </section>
</template>

<style scoped>
.radix-pane { min-width:0 }
fieldset { margin:0 0 .75rem; border: 0; padding: 0; min-width: 0 }
legend { font-weight:600; margin-bottom:.4rem }
.radix-options { display:flex; flex-wrap:wrap; align-items:center; gap:.4rem }
.radix-options button { min-width:2.5rem; padding:.35rem .65rem }
.radix-options button[aria-pressed="true"] { border-color:currentColor; font-weight:700; text-decoration:underline }
label { display:block }
textarea { width:100%; min-width:0; box-sizing:border-box; font-family:monospace }
#radix-input { margin-bottom:.8rem }
</style>
