<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { imageKind } from '../core/image.mjs'
import {
  DEFAULT_DIFF_MODE,
  DEFAULT_DIFF_THRESHOLD,
  DEFAULT_SPLIT_DIRECTION,
  DIFF_MODES,
  MAX_DIFF_PIXELS,
  SPLIT_DIRECTIONS,
  diffImages,
  splitImagePair,
} from '../core/imageDiff.mjs'

const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_EDGE = 8192

const first = shallowRef(null)
const second = shallowRef(null)
const layout = ref('horizontal')
const mode = ref(DEFAULT_DIFF_MODE)
const threshold = ref(DEFAULT_DIFF_THRESHOLD)
const result = ref(null)
const error = ref('')
const busy = ref(false)
const inputA = ref(null)
const inputB = ref(null)
const inputMode = ref('pair')
const splitDirection = ref(DEFAULT_SPLIT_DIRECTION)
const splitSource = shallowRef(null)
const inputSplit = ref(null)

let revision = 0
let compareRevision = 0
let compareTimer = 0

const panels = computed(() => [first.value, second.value])
function panelLabel(index) {
  if (inputMode.value === 'pair') return index ? '图片 B' : '图片 A'
  if (splitDirection.value === 'columns') return index ? '右半' : '左半'
  return index ? '下半' : '上半'
}
const resultSummary = computed(() => {
  if (!result.value) return ''
  return result.value.count ? `找到 ${result.value.count} 处差异` : '没有发现差异。'
})
const stageLabel = computed(() => {
  if (!result.value) return ''
  return `图片差异对照，共 ${result.value.count} 处差异，${layout.value === 'horizontal' ? '横版' : '竖版'}`
})

function stopCompare() {
  if (compareTimer) {
    clearTimeout(compareTimer)
    compareTimer = 0
  }
  compareRevision++
  busy.value = false
}

function sizeMismatchMessage(a, b) {
  return `两张图片尺寸不一致（${a.width}×${a.height} 与 ${b.width}×${b.height}），请使用同尺寸的图片。`
}

function dropPanels() {
  if (first.value?.url) URL.revokeObjectURL(first.value.url)
  if (second.value?.url) URL.revokeObjectURL(second.value.url)
  first.value = null
  second.value = null
}

async function readImagePixels(file, token) {
  if (!file.size || file.size > MAX_FILE_BYTES) throw new Error('请选择不超过 20 MiB 的非空图片。')
  const prefix = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  if (token !== revision) return null
  if (!['PNG', 'JPEG', 'WebP'].includes(imageKind(prefix))) throw new Error('请选择 PNG、JPEG 或 WebP 图片。')

  let bitmap = null
  try {
    try {
      bitmap = await createImageBitmap(file)
    } catch {
      throw new Error('浏览器无法读取这张图片，请检查文件是否损坏。')
    }
    if (token !== revision) return null

    const { width, height } = bitmap
    if (width * height > MAX_DIFF_PIXELS || Math.max(width, height) > MAX_EDGE) {
      throw new Error('图片过大，请缩小后重试（单张不超过 1600 万像素、最长边不超过 8192 像素）。')
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法读取这张图片，请检查文件是否损坏。')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0)
    const pixels = context.getImageData(0, 0, width, height).data
    canvas.width = 0
    canvas.height = 0
    if (token !== revision) return null
    return { width, height, pixels }
  } finally {
    bitmap?.close?.()
  }
}

async function pixelsToPngUrl(pixels, width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器无法生成切分预览。')
  context.putImageData(new ImageData(pixels, width, height), 0, 0)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
  canvas.width = 0
  canvas.height = 0
  if (!blob) throw new Error('浏览器无法生成切分预览。')
  return URL.createObjectURL(blob)
}

function scheduleCompare(delay = 0) {
  if (compareTimer) clearTimeout(compareTimer)
  compareTimer = 0
  const token = ++compareRevision
  const a = first.value
  const b = second.value

  if (!a || !b) {
    busy.value = false
    result.value = null
    return
  }
  if (a.width !== b.width || a.height !== b.height) {
    busy.value = false
    result.value = null
    error.value = sizeMismatchMessage(a, b)
    return
  }

  error.value = ''
  result.value = null
  busy.value = true
  compareTimer = setTimeout(async () => {
    compareTimer = 0
    await new Promise((resolve) => requestAnimationFrame(resolve))
    if (token !== compareRevision) return

    const currentA = first.value
    const currentB = second.value
    if (!currentA || !currentB) return

    try {
      const next = diffImages(currentA.pixels, currentB.pixels, currentA.width, currentA.height, {
        mode: mode.value,
        threshold: threshold.value,
      })
      if (token !== compareRevision) return
      result.value = next
      error.value = ''
    } catch (err) {
      if (token === compareRevision) {
        result.value = null
        error.value = err instanceof Error ? err.message : '比较图片时发生错误。'
      }
    } finally {
      if (token === compareRevision) busy.value = false
    }
  }, delay)
}

function onPick(slot, event) {
  choose(slot, event.target.files?.[0])
}

async function choose(slot, file) {
  if (!file) return
  const token = ++revision
  const target = slot === 'first' ? first : second
  stopCompare()
  error.value = ''
  result.value = null
  busy.value = false

  let loaded = null

  try {
    const read = await readImagePixels(file, token)
    if (!read || token !== revision) return
    loaded = { name: file.name, url: URL.createObjectURL(file), ...read }
    const previous = target.value
    target.value = loaded
    if (previous?.url) URL.revokeObjectURL(previous.url)
  } catch (err) {
    if (token === revision) {
      stopCompare()
      result.value = null
      error.value = err instanceof Error ? err.message : '无法读取这张图片。'
    }
  }

  if (token !== revision || !loaded) return

  stopCompare()
  result.value = null
  error.value = ''
  if (!first.value || !second.value) return
  if (first.value.width !== second.value.width || first.value.height !== second.value.height) {
    error.value = sizeMismatchMessage(first.value, second.value)
    return
  }
  scheduleCompare()
}

function onPickSplit(event) {
  chooseSplit(event.target.files?.[0])
}

async function chooseSplit(file) {
  if (!file) return
  const token = ++revision
  stopCompare()
  error.value = ''
  result.value = null
  busy.value = false
  dropPanels()
  splitSource.value = null

  try {
    const read = await readImagePixels(file, token)
    if (!read || token !== revision) return
    splitSource.value = { name: file.name, ...read }
  } catch (err) {
    if (token === revision) {
      stopCompare()
      result.value = null
      error.value = err instanceof Error ? err.message : '无法读取这张图片。'
      busy.value = false
    }
    return
  }

  if (token !== revision) return
  await buildSplit()
}

async function buildSplit() {
  const source = splitSource.value
  if (!source) return

  const token = ++revision
  const direction = splitDirection.value
  stopCompare()
  error.value = ''
  result.value = null
  busy.value = true
  dropPanels()

  const urls = []
  try {
    const split = splitImagePair(source.pixels, source.width, source.height, direction)
    const urlA = await pixelsToPngUrl(split.a, split.width, split.height)
    urls.push(urlA)
    if (token !== revision) {
      urls.forEach((url) => URL.revokeObjectURL(url))
      return
    }
    const urlB = await pixelsToPngUrl(split.b, split.width, split.height)
    urls.push(urlB)
    if (token !== revision) {
      urls.forEach((url) => URL.revokeObjectURL(url))
      return
    }

    first.value = { name: source.name, url: urlA, width: split.width, height: split.height, pixels: split.a }
    second.value = { name: source.name, url: urlB, width: split.width, height: split.height, pixels: split.b }
    urls.length = 0
    error.value = ''
    busy.value = false
    scheduleCompare()
  } catch (err) {
    urls.forEach((url) => URL.revokeObjectURL(url))
    if (token === revision) {
      error.value = err instanceof Error ? err.message : '无法切分这张图片。'
      result.value = null
      busy.value = false
    }
  }
}

function setInputMode(next) {
  if (next === inputMode.value) return
  clear()
  inputMode.value = next
}

function setSplitDirection(next) {
  if (next === splitDirection.value) return
  splitDirection.value = next
  if (inputMode.value === 'split' && splitSource.value) void buildSplit()
}

function clear() {
  revision++
  stopCompare()
  dropPanels()
  splitSource.value = null
  if (inputA.value) inputA.value.value = ''
  if (inputB.value) inputB.value.value = ''
  if (inputSplit.value) inputSplit.value.value = ''
  result.value = null
  error.value = ''
  busy.value = false
}

function boxStyle(region, image) {
  return {
    left: `${region.x / image.width * 100}%`,
    top: `${region.y / image.height * 100}%`,
    width: `${region.width / image.width * 100}%`,
    height: `${region.height / image.height * 100}%`,
  }
}

watch([mode, threshold], () => {
  if (first.value && second.value) scheduleCompare(80)
})

onBeforeUnmount(clear)
</script>

<template>
  <p class="intro">上传两张同尺寸的图片，或上传一张切分图按正中等分，自动标出全部差异。图片只在浏览器本地处理，不上传、不保存。</p>
  <section class="pane image-diff-tool">
    <div class="input-mode-choice" role="group" aria-label="输入方式">
      <span class="choice-label">输入方式</span>
      <button type="button" class="secondary" :aria-pressed="inputMode === 'pair'" @click="setInputMode('pair')">两张图</button>
      <button type="button" class="secondary" :aria-pressed="inputMode === 'split'" @click="setInputMode('split')">单张切分图</button>
    </div>
    <div v-if="inputMode === 'pair'" class="upload-grid">
      <label class="image-slot" for="image-diff-a">
        <span class="slot-title">图片 A</span>
        <input
          id="image-diff-a"
          ref="inputA"
          type="file"
          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
          @change="onPick('first', $event)"
        >
        <span v-if="first" class="slot-meta">{{ first.name }} · {{ first.width }} × {{ first.height }}</span>
        <span v-else class="slot-meta">PNG、JPEG 或 WebP，最大 20 MiB</span>
      </label>
      <label class="image-slot" for="image-diff-b">
        <span class="slot-title">图片 B</span>
        <input
          id="image-diff-b"
          ref="inputB"
          type="file"
          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
          @change="onPick('second', $event)"
        >
        <span v-if="second" class="slot-meta">{{ second.name }} · {{ second.width }} × {{ second.height }}</span>
        <span v-else class="slot-meta">PNG、JPEG 或 WebP，最大 20 MiB</span>
      </label>
    </div>
    <div v-else class="split-upload">
      <label class="image-slot" for="image-diff-split">
        <span class="slot-title">切分图</span>
        <input
          id="image-diff-split"
          ref="inputSplit"
          type="file"
          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
          @change="onPickSplit"
        >
        <span v-if="splitSource" class="slot-meta split-meta">{{ splitSource.name }} · {{ splitSource.width }} × {{ splitSource.height }}</span>
        <span v-else class="slot-meta">PNG、JPEG 或 WebP，最大 20 MiB</span>
      </label>
      <div class="split-direction" role="group" aria-label="切分方向">
        <span class="choice-label">切分方向</span>
        <button
          v-for="item in SPLIT_DIRECTIONS"
          :key="item.id"
          type="button"
          class="secondary"
          :aria-pressed="splitDirection === item.id"
          @click="setSplitDirection(item.id)"
        >{{ item.label }}</button>
      </div>
    </div>
    <p v-if="inputMode === 'split'" class="hint">正中等分；奇数宽高会丢弃中央 1 列或 1 行。</p>

    <div class="diff-controls">
      <div class="layout-choice" role="group" aria-label="图片排列方式">
        <button type="button" class="secondary" :aria-pressed="layout === 'horizontal'" @click="layout = 'horizontal'">横版</button>
        <button type="button" class="secondary" :aria-pressed="layout === 'vertical'" @click="layout = 'vertical'">竖版</button>
      </div>
      <label class="mode-field">比较方式
        <select v-model="mode">
          <option v-for="item in DIFF_MODES" :key="item.id" :value="item.id">{{ item.label }}</option>
        </select>
      </label>
      <label class="threshold-field">颜色容差
        <span class="threshold-line">
          <input v-model.number="threshold" type="range" min="0" max="255" step="1">
          <output>{{ threshold }}</output>
        </span>
      </label>
      <button type="button" class="secondary clear-button" :disabled="!first && !second && !splitSource" @click="clear">清空</button>
    </div>
    <p class="hint">数值越小越敏感；分块均值按 8×8 块比较，更抗压缩噪点。</p>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="busy" class="hint" role="status">正在比较…</p>
    <p v-else-if="inputMode === 'pair' && first && !second" class="hint">已载入图片 A，请再选择图片 B。</p>
    <p v-else-if="inputMode === 'pair' && second && !first" class="hint">已载入图片 B，请再选择图片 A。</p>

    <section v-if="result" class="diff-result" aria-label="图片差异结果">
      <p class="diff-summary" role="status">{{ resultSummary }}</p>
      <div class="diff-stage" :class="'layout-' + layout" role="group" :aria-label="stageLabel">
        <figure v-for="(image, index) in panels" :key="index" class="diff-panel">
          <div class="diff-frame" :style="{ aspectRatio: `${image.width} / ${image.height}` }">
            <img :src="image.url" :alt="`${panelLabel(index)}：${image.name}`">
            <div class="diff-overlay" aria-hidden="true">
              <span v-for="(region, i) in result.regions" :key="i" class="diff-box" :style="boxStyle(region, image)">
                <b>{{ i + 1 }}</b>
              </span>
            </div>
          </div>
          <figcaption>{{ panelLabel(index) }} · {{ image.name }} · {{ image.width }} × {{ image.height }}</figcaption>
        </figure>
      </div>
    </section>
  </section>
</template>

<style scoped>
.image-diff-tool { display: grid; gap: .9rem; min-width: 0; }
.input-mode-choice { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem; min-width: 0; }
.choice-label { color: var(--text-soft); font-size: .86rem; font-weight: 650; }
.input-mode-choice button { min-width: 4.6rem; }
.upload-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr)); gap: .75rem; min-width: 0; }
.split-upload { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: .75rem 1rem; min-width: 0; }
.split-direction { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem; min-width: 0; }
.split-direction button { min-width: 4.8rem; }
.split-meta { overflow-wrap: anywhere; }
.image-slot { display: grid; gap: .35rem; min-width: 0; padding: .75rem .8rem; border: 1px solid var(--line); border-radius: .75rem; background: var(--tint-bg); font-weight: 650; }
.image-slot input[type="file"] { width: 100%; min-width: 0; margin-top: 0; padding: .35rem; font-size: .84rem; }
.slot-meta { color: var(--muted); font-size: .8rem; font-weight: 400; line-height: 1.5; overflow-wrap: anywhere; }
.diff-controls { display: flex; flex-wrap: wrap; align-items: flex-end; gap: .75rem 1rem; min-width: 0; }
.layout-choice { display: flex; flex-wrap: wrap; gap: .45rem; align-items: center; }
.layout-choice button { min-width: 3.7rem; }
.mode-field { display: grid; gap: .1rem; min-width: 7.5rem; }
.mode-field select { margin-top: 0; }
.threshold-field { display: grid; gap: .1rem; min-width: 12rem; flex: 1 1 14rem; }
.threshold-line { display: flex; align-items: center; gap: .6rem; }
.threshold-line input[type="range"] { flex: 1; min-width: 4rem; margin-top: 0; }
.threshold-line output { min-width: 2.3rem; color: var(--accent); font-variant-numeric: tabular-nums; font-weight: 700; text-align: right; }
.clear-button { margin-left: auto; }
.diff-result { min-width: 0; }
.diff-summary { margin: 1rem 0 .6rem; color: var(--ink-strong); font-size: 1.05rem; font-weight: 700; }
.diff-stage { display: grid; gap: 1rem; align-items: start; min-width: 0; }
.diff-stage.layout-horizontal { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.diff-stage.layout-vertical { grid-template-columns: 1fr; }
.diff-panel { min-width: 0; margin: 0; }
.diff-frame { position: relative; overflow: hidden; border: 1px solid var(--line-strong); border-radius: .7rem; background: var(--surface-soft); }
.diff-frame img { display: block; width: 100%; height: 100%; object-fit: contain; }
.diff-overlay { position: absolute; inset: 0; pointer-events: none; }
.diff-box { position: absolute; box-sizing: border-box; border: 2px solid var(--accent); border-radius: .3rem; box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 22%, transparent); }
.diff-box b { position: absolute; top: 0; left: 0; display: grid; place-items: center; min-width: 1.25rem; height: 1.25rem; padding: 0 .2rem; border-radius: 0 .3rem .3rem 0; color: var(--on-accent); background: var(--accent); font-size: .68rem; line-height: 1; }
.diff-panel figcaption { margin-top: .4rem; color: var(--muted); font-size: .8rem; overflow-wrap: anywhere; }
@media (max-width: 36rem) {
  .input-mode-choice { align-items: stretch; }
  .input-mode-choice button { flex: 1 1 auto; min-height: 2.75rem; }
  .split-upload { grid-template-columns: 1fr; }
  .split-direction button { flex: 1 1 auto; min-height: 2.75rem; }
  .diff-controls { align-items: stretch; }
  .threshold-field { flex-basis: 100%; }
  .clear-button { margin-left: 0; }
  .diff-stage { gap: .6rem; }
  .diff-panel figcaption { font-size: .72rem; }
  .diff-box b { min-width: 1rem; height: 1rem; font-size: .6rem; }
}
</style>
