<script setup>
import { computed, nextTick, ref } from 'vue'
import CopyResult from './CopyResult.vue'
import { CRON_FIELDS, CRON_PRESETS, cronRuleText, displayRun, emptyCronRule, nextRuns, parseCron, readCronRule } from '../core/cron.mjs'

const modes = [
  { value: 'any', label: '任意值' },
  { value: 'range', label: '范围' },
  { value: 'step', label: '间隔' },
  { value: 'list', label: '指定值' },
  { value: 'custom', label: '自定义' },
]
const fieldHelp = [
  { meaning: '一小时内的第几分钟。', example: '*/15', detail: '在第 0、15、30、45 分钟匹配。' },
  { meaning: '一天内的几点，使用 24 小时制。', example: '9-17', detail: '匹配 9 点到 17 点，包含两端。' },
  { meaning: '一个月中的第几天。', example: '1,15', detail: '匹配每月 1 日和 15 日；不存在的日期会跳过。' },
  { meaning: '一年中的第几个月。', example: '1,7', detail: '只匹配 1 月和 7 月。' },
  { meaning: '一周中的星期几，0 和 7 都是周日。', example: '1-5', detail: '匹配周一至周五。' },
]

const initial = '0 9 * * 1-5'
const selected = ref(0)
const expression = ref(initial)
const rules = ref(initial.split(' ').map(readCronRule))
const offset = ref(0)
const parsed = ref(null)
const reference = ref(null)
const error = ref('')
const zones = [{ value: 0, label: 'UTC' }, { value: 480, label: 'UTC+08:00（北京时间）' }]
const runs = computed(() => parsed.value ? nextRuns(parsed.value, reference.value, 10, offset.value) : [])
const zoneLabel = computed(() => zones.find((zone) => zone.value === offset.value).label)
const field = computed(() => CRON_FIELDS[selected.value])
const rule = computed(() => rules.value[selected.value])
const choices = computed(() => Array.from({ length: field.value.max - field.value.min + 1 }, (_, i) => field.value.min + i))
const copyValue = computed(() => {
  try { return parseCron(expression.value).expression } catch { return '' }
})
function clearPreview() { parsed.value = null; error.value = '' }

function syncRules(text) {
  try {
    const parsedText = parseCron(text)
    rules.value = parsedText.fields.map((item, index) => readCronRule(item.raw, index))
  } catch {
    // Keep the last editable field controls while the expression is incomplete.
  }
}
function editExpression(text) {
  expression.value = text
  clearPreview()
  syncRules(text)
}
function updateRule() {
  expression.value = rules.value.map((entry) => cronRuleText(entry) || '—').join(' ')
  clearPreview()
}
function chooseMode(style) {
  rule.value.style = style
  if (style === 'list' && !rule.value.values.length) rule.value.values = [field.value.min]
  updateRule()
}
function preview() {
  clearPreview()
  try {
    const value = parseCron(expression.value)
    reference.value = new Date()
    parsed.value = value
    syncRules(value.expression)
  } catch (e) { error.value = e.message }
}
function preset(event) {
  if (!event.target.value) return
  editExpression(event.target.value)
  preview()
  event.target.value = ''
}
function reset() {
  selected.value = 0
  editExpression('* * * * *')
}
async function tabKeys(event, i) {
  let index
  if (event.key === 'ArrowLeft') index = (i + CRON_FIELDS.length - 1) % CRON_FIELDS.length
  if (event.key === 'ArrowRight') index = (i + 1) % CRON_FIELDS.length
  if (event.key === 'Home') index = 0
  if (event.key === 'End') index = CRON_FIELDS.length - 1
  if (index === undefined) return
  event.preventDefault()
  selected.value = index
  await nextTick()
  document.getElementById('cron-tab-' + index)?.focus()
}
</script>

<template>
  <p class="intro">点字段配置规则，表达式会同步更新。也可以直接粘贴表达式，运行前先看计划是否符合预期。</p>
  <form @submit.prevent="preview">
    <div class="settings">
      <label>快速预设
        <select :value="''" @change="preset">
          <option value="">选一个常用计划</option>
          <option v-for="entry in CRON_PRESETS" :key="entry.value" :value="entry.value">{{ entry.label }}</option>
        </select>
      </label>
      <label>预览时区
        <select v-model.number="offset"><option v-for="zone in zones" :key="zone.value" :value="zone.value">{{ zone.label }}</option></select>
      </label>
    </div>

    <section class="pane cron-builder" aria-label="字段规则">
      <div class="cron-tablist" role="tablist" aria-label="Cron 字段">
        <button v-for="(cfg, i) in CRON_FIELDS" :key="cfg.label" :id="'cron-tab-' + i"
          type="button" class="secondary cron-tab" role="tab" :tabindex="selected === i ? 0 : -1"
          :aria-selected="selected === i" :aria-controls="'cron-panel-' + i" @click="selected = i" @keydown="tabKeys($event, i)">
          {{ cfg.label }} <code>{{ cronRuleText(rules[i]) || '—' }}</code>
        </button>
      </div>
      <div :id="'cron-panel-' + selected" role="tabpanel" :aria-labelledby="'cron-tab-' + selected" tabindex="0">
        <p class="hint">
          {{ fieldHelp[selected].meaning }} 例如 <code>{{ fieldHelp[selected].example }}</code>：{{ fieldHelp[selected].detail }}
        </p>
        <fieldset class="cron-options">
          <legend>{{ field.label }}规则（{{ field.min }}–{{ field.max }}）</legend>
          <div class="cron-mode-list">
            <label v-for="option in modes" :key="option.value">
              <input type="radio" name="cron-rule" :value="option.value" :checked="rule.style === option.value" @change="chooseMode(option.value)"> {{ option.label }}
            </label>
          </div>
          <div v-if="rule.style === 'range'" class="settings cron-rule-inputs">
            <label>从 <input v-model.number="rule.from" type="number" :min="field.min" :max="field.max" step="1" required @input="updateRule"></label>
            <label>到 <input v-model.number="rule.to" type="number" :min="field.min" :max="field.max" step="1" required @input="updateRule"></label>
          </div>
          <div v-else-if="rule.style === 'step'" class="settings cron-rule-inputs">
            <label>步长 <input v-model.number="rule.step" type="number" min="1" step="1" required @input="updateRule"></label>
            <span class="hint">从该字段最小值开始取值。</span>
          </div>
          <div v-else-if="rule.style === 'list'" class="cron-choice-list">
            <label v-for="value in choices" :key="value"><input v-model="rule.values" type="checkbox" :value="value" @change="updateRule"> {{ value }}</label>
          </div>
          <label v-else-if="rule.style === 'custom'" class="cron-rule-inputs">字段内容
            <input v-model="rule.custom" type="text" spellcheck="false" placeholder="例如 0-20/2,30" @input="updateRule">
          </label>
        </fieldset>
      </div>
    </section>

    <label class="cron-expression">Cron 表达式
      <input :value="expression" type="text" spellcheck="false" placeholder="0 9 * * 1-5" @input="editExpression($event.target.value)">
    </label>
    <p class="hint">分钟 · 小时 · 日 · 月 · 星期。采用 Linux 五字段，星期 0 和 7 都是周日；不支持 Quartz 的秒、年字段。</p>
    <div class="actions">
      <button type="submit">运行表达式</button>
      <button type="button" class="secondary" @click="reset">重置</button>
      <CopyResult v-if="copyValue" :value="copyValue" />
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </form>

  <div v-if="parsed" class="panes cron-results">
    <section class="pane">
      <h2>字段解析</h2>
      <dl class="cron-summary">
        <div v-for="(item, index) in parsed.fields" :key="index">
          <dt>{{ CRON_FIELDS[index].label }}</dt><dd>{{ item.description }}</dd>
        </div>
      </dl>
      <p v-if="parsed.eitherDay" class="hint">日与星期满足其中一项即可；分钟、小时和月仍须匹配。</p>
    </section>
    <section class="pane">
      <h2>未来 {{ runs.length }} 次 · {{ zoneLabel }}</h2>
      <ol v-if="runs.length"><li v-for="date in runs" :key="date.toISOString()"><time :datetime="date.toISOString()">{{ displayRun(date, offset) }}</time></li></ol>
      <p v-else role="status">未来约 12 年内没有匹配时间，请检查日期与月份的组合。</p>
      <p class="hint">仅预览，不创建任务。实际执行以服务器或调度器的时区为准。</p>
    </section>
  </div>
</template>
