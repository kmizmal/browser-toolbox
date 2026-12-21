import test from 'node:test'
import assert from 'node:assert/strict'
import { CRON_PRESETS, displayRun, generateCron, nextRuns, parseCron, readCronRule, cronRuleText } from '../src/core/cron.mjs'

test('generates and parses fixed colon-free five-field grammar', () => {
  for (const preset of CRON_PRESETS) {
    assert.equal(generateCron(preset.value.split(' ')).expression, preset.value)
  }
  const result = parseCron('0,15,30 8-12/2 * jan 0,7')
  assert.deepEqual(result.fields[1].sorted, [8,10,12])
  assert.deepEqual(result.fields[3].sorted, [1])
  assert.deepEqual(result.fields[4].sorted, [0])
  assert.equal(parseCron('0 9 * * Mon').expression, '0 9 * * MON')
})

test('rejects invalid Cron ranges, empty entries, Quartz and zero steps', () => {
  for (const bad of ['60 0 * * *', '0 25 * * *', '*/0 * * * *', '0 8-2 * * *',
    '0 0 0 * *', '0 0 * 13 *', '0 0 * * 8', '0 0 * * 1,', '0 0 * * * *',
    '0 0 ? * MON', '0 0 * * 2/5', '0 0 * *\n*']) {
    assert.throws(() => parseCron(bad), bad)
  }
  assert.throws(() => generateCron(['0 0', '', '*', '*', '*']))
})

test('next occurrences are exclusive, ordered, and respect fixed UTC offset', () => {
  const plan = parseCron('0 9 * * 1-5')
  const runs = nextRuns(plan, new Date('2026-12-11T01:00:00Z'), 2, 480)
  assert.deepEqual(runs.map(d=>d.toISOString()), ['2026-12-14T01:00:00.000Z','2026-12-15T01:00:00.000Z'])
  assert.equal(displayRun(runs[0],480), '2026-12-14 09:00')
  const result = nextRuns(parseCron('*/15 * * * *'),new Date('2026-12-31T23:59:58Z'),2)
  assert.deepEqual(result.map(d=>d.toISOString()), ['2027-01-01T00:00:00.000Z','2027-01-01T00:15:00.000Z'])
})

test('day fields use Vixie behavior and sparse schedules respect leap years', () => {
  const start = new Date('2026-12-01T00:00:00Z')
  const either = nextRuns(parseCron('0 9 13 * 1'), start, 3)
  assert.deepEqual(either.map(d=>d.getUTCDate()),[7,13,14])
  const and = nextRuns(parseCron('0 9 */2 * 1'), start, 2)
  assert.deepEqual(and.map(d=>d.getUTCDate()),[7,21])
  const leap = nextRuns(parseCron('0 0 29 2 *'), new Date('2096-03-01T00:00:00Z'), 1)
  assert.equal(leap[0].toISOString(),'2104-02-29T00:00:00.000Z')
  assert.deepEqual(nextRuns(parseCron('0 0 30 2 *'),start),[])
})

test('builder round-trips common field controls and preserves advanced syntax', () => {
  for (const [raw, index, mode] of [['*',0,'any'],['1-5',4,'range'],['*/15',0,'step'],['2,4,8',1,'list'],['JAN',3,'custom'],['1-9/2,12',3,'custom']]) {
    const rule = readCronRule(raw,index)
    assert.equal(rule.style,mode)
    assert.equal(cronRuleText(rule),raw)
  }
  assert.equal(cronRuleText({style:'list',values:[7,1,3]}),'1,3,7')
})
