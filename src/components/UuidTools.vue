<script setup>
import { ref } from 'vue'
import CopyResult from './CopyResult.vue'
import { generateUuids, MAX_UUID_COUNT } from '../core/uuid.mjs'

const count = ref(1)
const result = ref('')
const generated = ref(0)
const error = ref('')
function run() {
  error.value = ''
  try {
    const uuids = generateUuids(count.value)
    result.value = uuids.join('\n')
    generated.value = uuids.length
  } catch (e) {
    error.value = e instanceof Error ? e.message : '生成失败。'
  }
}
</script>

<template>
  <p class="intro">在浏览器本地生成随机 UUID v4，每行一个。</p>
  <form @submit.prevent="run">
    <div class="settings">
      <label for="uuid-count">生成数量
        <input id="uuid-count" v-model.number="count" type="number" min="1" :max="MAX_UUID_COUNT" step="1" required />
      </label>
    </div>
    <div class="actions"><button type="submit">生成 UUID</button></div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </form>
  <section v-if="result" class="pane">
    <p role="status">已生成 {{ generated }} 个 UUID。</p>
    <label for="uuid-result">生成结果</label>
    <textarea id="uuid-result" :value="result" :rows="Math.min(12, Math.max(3, generated))" readonly spellcheck="false" />
    <CopyResult :value="result" />
  </section>
</template>
