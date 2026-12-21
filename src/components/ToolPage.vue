<script setup>
import { computed, ref, watch } from 'vue'
import CopyResult from './CopyResult.vue'
import { formatJson, minifyJson, validateJson } from '../core/json.mjs'
import { decodeBase64, decodeUrl, encodeBase64, encodeUrl } from '../core/encoding.mjs'
import { dateToTimestamp, timestampToDate } from '../core/timestamp.mjs'
import { countText } from '../core/text.mjs'

const props = defineProps({ tool: { type: Object, required: true } })
const input = ref('')
const response = ref(null)
const error = ref('')
const indent = ref(2)
const operation = ref('format')
const codec = ref('base64')
const direction = ref('encode')
const timeDirection = ref('toDate')
const unit = ref('seconds')
const zone = ref('UTC')
const stats = computed(() => countText(input.value))
const label = computed(() => {
  if (props.tool.path !== '/timestamp') return '输入'
  return timeDirection.value === 'toDate' ? 'Unix 时间戳' : '日期与时间'
})
const placeholder = computed(() => {
  if (props.tool.path !== '/timestamp') return undefined
  return timeDirection.value === 'toDate' ? (unit.value === 'seconds' ? '例如 1700000000.123' : '例如 1700000000123') : '例如 2026-12-09 10:30:00.000'
})
function clearResult() { response.value = null; error.value = '' }
watch([input, indent, operation, codec, direction, timeDirection, unit, zone], clearResult, { flush: 'sync' })
function clear() { input.value = ''; clearResult() }
function run() {
  clearResult()
  try {
    switch (props.tool.path) {
      case '/json':
        if (operation.value === 'validate') {
          validateJson(input.value)
          response.value = 'JSON 有效。'
        } else {
          response.value = operation.value === 'minify' ? minifyJson(input.value) : formatJson(input.value, indent.value)
        }
        break
      case '/encoding':
        response.value = codec.value === 'base64'
          ? (direction.value === 'encode' ? encodeBase64(input.value) : decodeBase64(input.value))
          : (direction.value === 'encode' ? encodeUrl(input.value) : decodeUrl(input.value))
        break
      case '/timestamp':
        response.value = timeDirection.value === 'toDate'
          ? timestampToDate(input.value, unit.value, zone.value)
          : dateToTimestamp(input.value, unit.value, zone.value)
        break
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : '转换失败，请检查输入。'
  }
}
</script>

<template>
  <p class="intro">{{ tool.description }}</p>
  <form @submit.prevent="run">
    <div class="settings" v-if="tool.path === '/json'">
      <label>操作
        <select v-model="operation">
          <option value="format">格式化</option><option value="minify">压缩</option><option value="validate">校验</option>
        </select>
      </label>
      <label v-if="operation === 'format'">缩进
        <select v-model.number="indent"><option :value="2">2 空格</option><option :value="4">4 空格</option></select>
      </label>
    </div>
    <div class="settings" v-if="tool.path === '/encoding'">
      <label>类型
        <select v-model="codec"><option value="base64">Base64（UTF-8）</option><option value="url">URL 组件</option></select>
      </label>
      <label>方向
        <select v-model="direction"><option value="encode">编码</option><option value="decode">解码</option></select>
      </label>
    </div>
    <div class="settings" v-if="tool.path === '/timestamp'">
      <label>方向
        <select v-model="timeDirection"><option value="toDate">时间戳 → 日期</option><option value="toTimestamp">日期 → 时间戳</option></select>
      </label>
      <label>单位
        <select v-model="unit"><option value="seconds">秒</option><option value="milliseconds">毫秒</option></select>
      </label>
      <label>时区
        <select v-model="zone"><option value="UTC">UTC</option><option value="local">设备本地时区</option></select>
      </label>
      <p v-if="zone === 'local'" class="hint">夏令时跳过的时间无效；重复时间按较早的时刻转换。</p>
    </div>
    <div class="panes">
      <div class="pane">
        <label for="tool-input">{{ label }}</label>
        <input v-if="tool.path === '/timestamp'" id="tool-input" v-model="input" type="text" :placeholder="placeholder" :aria-invalid="!!error" :aria-describedby="error ? 'tool-error' : undefined">
        <textarea v-else id="tool-input" v-model="input" rows="11" spellcheck="false" :aria-invalid="!!error" :aria-describedby="error ? 'tool-error' : undefined"></textarea>
        <div class="actions">
          <button v-if="tool.path !== '/text'" type="submit">{{ operation === 'validate' && tool.path === '/json' ? '校验' : '运行' }}</button>
          <button class="secondary" type="button" @click="clear">清空</button>
        </div>
        <p v-if="error" id="tool-error" class="error" role="alert">{{ error }}</p>
      </div>
      <div v-if="tool.path === '/text'" class="pane">
        <h2>统计结果</h2>
        <dl class="stats">
          <div><dt>字符</dt><dd>{{ stats.characters }}</dd></div>
          <div><dt>非空白字符</dt><dd>{{ stats.nonWhitespace }}</dd></div>
          <div><dt>行数</dt><dd>{{ stats.lines }}</dd></div>
          <div><dt>符号</dt><dd>{{ stats.symbols }}</dd></div>
        </dl>
        <p class="hint">字符按 Unicode 码点统计，非空白字符排除 JavaScript 的空白字符。符号包含标点、货币符号、数学符号及 emoji 中的符号码点，按码点计数，不按画面上的图形个数计。CRLF 算一次换行，单独 CR、LF 各算一次。末尾换行计最后一个空行，空文本计 0 行。</p>
      </div>
      <div v-else class="pane">
        <label for="tool-result">结果</label>
        <textarea id="tool-result" :value="response ?? ''" rows="11" readonly></textarea>
        <CopyResult v-if="response !== null" :value="response" />
        <p v-else class="hint">运行后在这里显示结果。</p>
      </div>
    </div>
  </form>
</template>
