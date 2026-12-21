<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import RegexGuide from './RegexGuide.vue'
import { MAX_PATTERN, MAX_TEXT } from '../core/regex.mjs'

const pattern = ref('\\d+'), flags = ref('g'), text = ref('订单 A12 和 B345')
const result = ref(null), error = ref(''), busy = ref(false)
let worker, timer
function stop() {
  clearTimeout(timer)
  worker?.terminate()
  worker = null
  busy.value = false
}
function reset() { stop(); result.value = null; error.value = '' }
watch([pattern,flags,text], reset, { flush: 'sync' })
onBeforeUnmount(stop)
function run() {
  reset()
  try {
    const current = new Worker(new URL('../core/regex.worker.js', import.meta.url), {type:'module'})
    worker = current
    busy.value = true
    current.onmessage = ({data}) => {
      if (worker !== current) return
      stop()
      if (data.error) error.value = data.error
      else result.value = data.result
    }
    current.onerror = () => {
      if (worker !== current) return
      stop(); error.value = '匹配线程未能运行，请重试。'
    }
    timer = setTimeout(() => {
      if (worker !== current) return
      stop(); error.value = '匹配超过 2 秒，已停止。请缩短文本或简化表达式。'
    }, 2000)
    current.postMessage({pattern:pattern.value,flags:flags.value,text:text.value})
  } catch { stop(); error.value = '无法启动匹配线程，请检查浏览器设置。' }
}
function example(e) { pattern.value=e.pattern; flags.value=e.flags; text.value=e.text; run() }
const parts = computed(() => {
  const out = []; let pos=0
  for (const m of result.value?.matches || []) {
    if (m.start > pos) out.push({value:text.value.slice(pos,m.start)})
    out.push({hit:true, value:text.value.slice(m.start,m.end)})
    pos = m.end
  }
  if(pos < text.value.length) out.push({value:text.value.slice(pos)})
  return out
})
const label = v => v === null ? '（未参与）' : v === '' ? '（空串）' : v
</script>

<template>
  <div class="regex-tool">
    <section class="pane">
      <h2>正则匹配测试</h2>
      <p class="hint">使用浏览器的 JavaScript 正则引擎。只填表达式本身，不用加两端的斜杠。</p>
      <div class="row">
        <label>正则表达式<input v-model="pattern" :maxlength="MAX_PATTERN" spellcheck="false" placeholder="如 \d+" /></label>
        <label>标志<input v-model="flags" maxlength="16" spellcheck="false" placeholder="如 gi" /></label>
      </div>
      <label>测试文本<textarea v-model="text" :maxlength="MAX_TEXT" rows="5" spellcheck="false"></textarea></label>
      <p class="hint">g 查找全部，i 忽略大小写，m 开启多行锚点。文本最多 {{ MAX_TEXT }} 个 UTF-16 码元。</p>
      <div class="actions"><button type="button" @click="run">{{ busy ? '重新匹配' : '开始匹配' }}</button></div>
      <p v-if="busy" role="status">正在匹配…</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </section>
    <section v-if="result" class="pane">
      <h2>匹配结果</h2>
      <p role="status">{{ result.truncated ? '超过 ' + result.matches.length + ' 处匹配，仅显示前 ' + result.matches.length + ' 处。' : '共匹配 ' + result.matches.length + ' 处。' }}</p>
      <template v-if="result.matches.length">
        <p class="hint">竖线标示零宽匹配。下标从 0 开始，以 UTF-16 码元计，结束位置不包含在内。</p>
        <div class="preview"><template v-for="(part,i) in parts" :key="i"><mark v-if="part.hit" :class="{zero:!part.value}" :title="part.value ? undefined : '零宽匹配'">{{ part.value }}</mark><template v-else>{{ part.value }}</template></template></div>
        <ol class="matches">
          <li v-for="m in result.matches" :key="m.start"><code>[{{ m.start }}, {{ m.end }})</code> <strong>{{ label(m.value) }}</strong>
            <div v-for="(g,i) in m.groups" :key="i">分组 {{ i+1 }}：{{ label(g) }}</div>
            <div v-for="[name,g] in m.named" :key="name">命名组 {{ name }}：{{ label(g) }}</div>
            <small v-if="m.groupsTruncated">分组过多，仅展示前 24 项。</small>
          </li>
        </ol>
      </template>
    </section>
    <RegexGuide @example="example" />
  </div>
</template>

<style scoped>
.regex-tool { display:grid; gap:1rem; min-width:0 }
.pane { min-width:0 }
.row { display:grid; grid-template-columns:minmax(0, 3fr) minmax(5rem, 1fr); gap:.8rem; margin-bottom:.8rem }
label { display:grid; gap:.35rem }
input, textarea { font:inherit; width:100%; min-width:0; box-sizing:border-box }
.preview, .matches { white-space:pre-wrap; overflow-wrap:anywhere; max-height:18rem; overflow:auto }
.preview { border:1px solid #8886; border-radius:.4rem; padding:.7rem; font-family:monospace }
mark { background:#f9d879; color:#272012 }
mark.zero { border-left:2px solid #b65b00 }
.matches { padding-inline-start:2rem }
.matches li { margin:.5em 0 }
</style>
