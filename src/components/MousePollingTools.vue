<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { createMouseSampler, mouseEventSamples } from '../core/mousePolling.mjs'

const active = ref(false)
const hz = ref(null)
const samples = ref(0)
const duration = ref(0)
const source = ref('等待移动')
const sampler = createMouseSampler()
let idleTimer
function disconnect() {
  clearTimeout(idleTimer)
  sampler.reset()
  source.value = '等待移动'
}
function stop() { active.value = false; disconnect(); source.value = '保留上次有效结果' }
function start() { disconnect(); hz.value = null; samples.value = 0; duration.value = 0; active.value = true }
onBeforeUnmount(stop)

function movement(event) {
  if (!active.value || event.pointerType !== 'mouse') return
  const { points, coalesced } = mouseEventSamples(event)
  source.value = coalesced ? '合并前的指针事件' : '浏览器分发的指针事件'
  for (const point of points) {
    const result = sampler.push(point.timeStamp)
    if (!result) continue
    hz.value = result.hz
    samples.value = result.samples
    duration.value = result.duration
  }
  clearTimeout(idleTimer)
  idleTimer = setTimeout(disconnect, 400)
}
function leave() { if (active.value) disconnect() }
</script>

<template>
  <section class="pane">
    <h2>鼠标回报率检测</h2>
    <p class="hint">开始后在检测区域内持续画圈。结果是浏览器观察到的鼠标事件率，不是 USB 硬件回报率。</p>
    <div class="actions">
      <button v-if="!active" type="button" @click="start">开始检测</button>
      <button v-else type="button" class="secondary" @click="stop">停止检测</button>
    </div>
    <div class="sampling-area" :class="{active}" @pointermove="movement" @pointerleave="leave">
      <span>{{ active ? '在这里持续移动鼠标' : '点击开始后，在这里移动鼠标' }}</span>
    </div>
    <dl class="stats">
      <div><dt>上次有效事件率估计</dt><dd>{{ hz === null ? '—' : hz + ' Hz' }}</dd></div>
      <div><dt>上次窗口样本</dt><dd>{{ samples }} 个</dd></div>
      <div><dt>上次窗口时长</dt><dd>{{ duration }} ms</dd></div>
    </dl>
    <p class="hint">{{ active ? '检测中' : '已停止' }} · {{ source }}。每约 300 ms 更新一次，短暂停顿后重新取样。浏览器调度、事件合并和时间戳精度都会影响结果，仅计入鼠标输入。</p>
  </section>
</template>

<style scoped>
.sampling-area { min-height: 12rem; display:grid; place-items:center; text-align:center; padding: 1rem; border: 1px dashed currentColor; border-radius:.6rem; margin-block:1rem; opacity:.7; user-select:none }
.sampling-area.active { opacity:1; cursor:crosshair; border-style:solid }
.stats { display:flex; flex-wrap:wrap; gap:.75rem 1.5rem }
.stats dt { font-size:.875rem; opacity:.75 }
.stats dd { margin: .25rem 0 0; font-weight:600; font-variant-numeric:tabular-nums }
</style>
