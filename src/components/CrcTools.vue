<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import CopyResult from './CopyResult.vue'
import { CRC_ALGORITHMS, createCrcAll, crcTextAll, normalizeCrcExpected } from '../core/crc.mjs'

const CHUNK = 1024 * 1024, MAX_FILE = 512 * CHUNK, MAX_TEXT = 1_000_000
const mode = ref('text'), text = ref(''), file = ref(null)
const expected = ref({}), result = ref(null), error = ref(''), busy = ref(false), progress = ref(0)
let revision = 0
function comparison(algorithm) {
  const value = expected.value[algorithm]?.trim()
  if (!result.value || !value) return null
  try { return { match: normalizeCrcExpected(value, algorithm) === result.value[algorithm] } }
  catch (e) { return { error: e.message } }
}
function reset() { revision++; result.value = null; error.value = ''; busy.value = false; progress.value = 0 }
watch([mode, text, file], reset, { flush:'sync' })
watch(mode, () => { file.value = null }, { flush:'sync' })
onBeforeUnmount(reset)

async function run() {
  reset()
  const request = revision
  try {
    if (mode.value === 'text') {
      if (text.value.length > MAX_TEXT) throw Error('文本超过长度限制。')
      result.value = crcTextAll(text.value)
      return
    }
    const selected = file.value
    if (!selected) throw Error('请先选择文件。')
    if (selected.size > MAX_FILE) throw Error('文件不得超过 512 MiB。')
    const crc = createCrcAll()
    busy.value = true
    for (let offset = 0; offset < selected.size; offset += CHUNK) {
      const end = Math.min(offset + CHUNK, selected.size)
      const buffer = await selected.slice(offset, end).arrayBuffer()
      if (request !== revision) return
      crc.update(new Uint8Array(buffer))
      progress.value = Math.floor(end * 100 / selected.size)
    }
    result.value = crc.hex()
  } catch (e) {
    if (request === revision) error.value = e instanceof Error ? e.message : '计算失败。'
  } finally { if (request === revision) busy.value = false }
}
</script>

<template>
  <p class="intro">计算文本或文件的 CRC。CRC 只用于检出意外损坏，不能防篡改。所有内容都在本地处理，不上传、不保存。</p>
  <section class="pane">
    <form @submit.prevent="run">
      <div class="settings">
        <label for="crc-mode">输入类型
          <select id="crc-mode" v-model="mode"><option value="text">文本</option><option value="file">文件</option></select>
        </label>
      </div>
      <template v-if="mode === 'text'">
        <label for="crc-text">输入文本（UTF-8）</label>
        <textarea id="crc-text" v-model="text" rows="6" :maxlength="MAX_TEXT" spellcheck="false"></textarea>
      </template>
      <template v-else>
        <label for="crc-file">文件（读取原始字节，最多 512 MiB）</label>
        <input id="crc-file" type="file" @change="file = $event.target.files?.[0] ?? null">
      </template>
      <div class="actions">
        <button type="submit" :disabled="busy">计算 CRC</button>
        <button v-if="busy" type="button" class="secondary" @click="reset">取消</button>
      </div>
      <p v-if="busy" role="status">正在读取与校验：{{ progress }}%</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
  </section>
  <div class="results">
    <section v-for="(cfg, key) in CRC_ALGORITHMS" :key="key" class="pane result">
      <h2>{{ cfg.name }}</h2>
      <label :for="key === 'crc32' ? 'crc-result' : 'crc-result-' + key">十六进制校验值</label>
      <input :id="key === 'crc32' ? 'crc-result' : 'crc-result-' + key" :value="result?.[key] ?? ''" placeholder="等待计算" type="text" readonly class="crc-result">
      <CopyResult v-if="result" :value="result[key]" />
      <button v-else type="button" disabled class="secondary copy-empty">复制结果</button>
      <label :for="'crc-expected-' + key">期望校验值（可选）</label>
      <input :id="'crc-expected-' + key" v-model="expected[key]" placeholder="十六进制，可带 0x" maxlength="24" autocomplete="off" spellcheck="false">
      <p v-if="comparison(key)?.error" class="error" role="alert">{{ comparison(key).error }}</p>
      <p v-else-if="comparison(key)" role="status">{{ comparison(key).match ? '与期望值一致。' : '与期望值不一致。' }}</p>
    </section>
  </div>
</template>

<style scoped>
.results { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap:.55rem; margin-top:.65rem }
.result { min-width:0; padding:.7rem; display:grid; align-content:start; gap:.3rem }
.result h2 { font-size:1rem; margin:0 }
.result label, .result p { margin:0 }
.result .copy-empty { justify-self:start }
.result :deep(.copy) { margin:0 }
label { display:block; margin-top:.4rem }
input, textarea { min-width:0; width:100%; box-sizing:border-box }
textarea, .crc-result { font-family:monospace }
</style>
