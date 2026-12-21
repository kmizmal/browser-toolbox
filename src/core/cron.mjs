const months = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ')
const weekdays = 'SUN MON TUE WED THU FRI SAT'.split(' ')
const zhWeekdays = '日一二三四五六'
export const CRON_FIELDS = [
  { label: '分钟', min: 0, max: 59 },
  { label: '小时', min: 0, max: 23 },
  { label: '日', min: 1, max: 31 },
  { label: '月', min: 1, max: 12, names: months, nameBase: 1 },
  { label: '星期', min: 0, max: 7, names: weekdays, nameBase: 0 },
]
export const CRON_PRESETS = [
  { label: '每分钟', value: '* * * * *' },
  { label: '每 5 分钟', value: '*/5 * * * *' },
  { label: '每小时整点', value: '0 * * * *' },
  { label: '每天 09:00', value: '0 9 * * *' },
  { label: '周一至周五 09:00', value: '0 9 * * 1-5' },
  { label: '每月 1 日 00:00', value: '0 0 1 * *' },
]

function readField(raw, spec, index) {
  function fail(reason) { throw new Error(spec.label + '字段：' + reason) }
  function number(token, label) {
    if (!/^[0-9]+$/.test(token)) fail('无效的' + label + '「' + token + '」。')
    const n = Number(token)
    if (!Number.isSafeInteger(n)) fail(label + '过大。')
    return n
  }
  const values = new Set()
  const parts = raw.split(',')
  for (const part of parts) {
    const [range, stepText, extra] = part.split('/')
    if (!range || extra !== undefined) fail('使用数字、*、逗号列表、范围或步长。')
    const step = stepText === undefined ? 1 : number(stepText, '步长')
    if (step < 1) fail('步长至少为 1。')
    const named = spec.names?.indexOf(range)
    let low, high
    if (range === '*') [low, high] = [spec.min, spec.max]
    else if (range.includes('-')) {
      const bounds = range.split('-')
      if (bounds.length !== 2) fail('范围应写成 起点-终点。')
      ;[low, high] = bounds.map((s) => number(s, '范围值'))
    } else {
      if (stepText !== undefined) fail('步长只能跟在 * 或范围后。')
      low = high = named >= 0 && parts.length === 1 ? named + spec.nameBase : number(range, '字段值')
    }
    if (low < spec.min || high > spec.max || high < low) fail('范围须在 ' + spec.min + '–' + spec.max + ' 内，且从小到大。')
    for (let value = low; value <= high; value += step) values.add(index === 4 && value === 7 ? 0 : value)
  }
  const sorted = [...values].sort((a,b) => a - b)
  const isFull = sorted.length === (index === 4 ? 7 : spec.max - spec.min + 1)
  const description = raw === '*' ? '不限' : isFull ? '匹配全部值' : sorted.map((n) => index === 4 ? '周' + zhWeekdays[n] : n).join('、')
  return { raw, values, sorted, description, star: raw.startsWith('*') }
}

export function parseCron(text) {
  const clean = String(text).trim().toUpperCase()
  if (clean.length > 256) throw new Error('表达式过长。')
  if (/[\r\n]/.test(clean)) throw new Error('请一次输入一条表达式。')
  const parts = clean.split(/[ \t]+/)
  if (parts.length !== 5) throw new Error('请输入五个字段：分钟 小时 日 月 星期。')
  const fields = parts.map((raw, i) => readField(raw, CRON_FIELDS[i], i))
  return { expression: parts.join(' '), fields, eitherDay: !fields[2].star && !fields[4].star }
}

export function generateCron(fields) {
  const parts = Array.from(fields, (s) => String(s).trim())
  if (parts.length !== 5 || parts.some((s) => !s || /\s/.test(s))) throw new Error('请分别填写五个字段，每个字段不含空格。')
  return parseCron(parts.join(' '))
}

const MINUTE = 60_000
const DAY = 86_400_000

// Search calendar days, then ordered times only on matching days.
// Offset is fixed: no DST or time-zone database is involved.
export function nextRuns(parsed, now = new Date(), count = 5, offsetMinutes = 0) {
  if (!Number.isInteger(offsetMinutes) || Math.abs(offsetMinutes) > 14 * 60) throw new Error('时区偏移无效。')
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('预览条数无效。')
  const offset = offsetMinutes * MINUTE
  const start = now.getTime() + offset
  if (!Number.isFinite(start)) throw new Error('开始时间无效。')
  const [minute, hour, dom, month, dayOfWeek] = parsed.fields
  const runs = []
  let dayStart = Math.floor(start / DAY) * DAY
  for (let dayIndex = 0; dayIndex < 366 * 12; ++dayIndex, dayStart += DAY) {
    const date = new Date(dayStart)
    if (!month.values.has(date.getUTCMonth() + 1)) continue
    const a = dom.values.has(date.getUTCDate())
    const b = dayOfWeek.values.has(date.getUTCDay())
    if (!(parsed.eitherDay ? a || b : a && b)) continue
    for (const h of hour.sorted) {
      for (const m of minute.sorted) {
        const at = dayStart + (h * 60 + m) * MINUTE
        if (at <= start) continue
        runs.push(new Date(at - offset))
        if (runs.length === count) return runs
      }
    }
  }
  return runs
}

export function displayRun(date, offsetMinutes) {
  return new Date(date.getTime() + offsetMinutes * MINUTE).toISOString().slice(0, 16).replace('T', ' ')
}

export function emptyCronRule(index, style = 'any') {
  const { min, max } = CRON_FIELDS[index]
  return { style, from: min, to: Math.min(min + 1, max), step: Math.min(5, max - min + 1), values: [min], custom: '*' }
}

export function readCronRule(raw, index) {
  const rule = emptyCronRule(index)
  const limits = CRON_FIELDS[index]
  if (raw === '*') return rule
  const range = /^(\d+)-(\d+)$/.exec(raw)
  if (range) return { ...rule, style: 'range', from: Number(range[1]), to: Number(range[2]) }
  const step = /^\*\/(\d+)$/.exec(raw)
  if (step) return { ...rule, style: 'step', step: Number(step[1]) }
  if (/^\d+(?:,\d+)*$/.test(raw)) {
    const values = [...new Set(raw.split(',').map(Number))]
    if (values.every((n) => n >= limits.min && n <= limits.max)) return { ...rule, style: 'list', values }
  }
  return { ...rule, style: 'custom', custom: raw }
}

export function cronRuleText(rule) {
  switch (rule.style) {
    case 'any': return '*'
    case 'range': return String(rule.from) + '-' + rule.to
    case 'step': return '*/' + rule.step
    case 'list': return [...rule.values].sort((a,b) => a - b).join(',')
    case 'custom': return rule.custom.trim()
    default: throw new Error('未知规则类型。')
  }
}
