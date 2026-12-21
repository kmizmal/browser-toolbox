<script setup>
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { listenForImagePaste } from '../core/imagePaste.mjs'
import { encodeImage, fitImage, FORMATS, imageKind, MAX_IMAGE_QUALITY, MAX_INPUT_BYTES, outputName } from '../core/image.mjs'

const source = shallowRef(null)
const result = shallowRef(null)
const type = ref('image/webp')
const quality = ref(82)
const maxEdge = ref('')
const error = ref('')
const status = ref('')
const busy = ref(false)
const input = ref(null)
let revision = 0

const outputSize = computed(() => {
  if (!source.value) return ''
  try {
    const { width, height } = fitImage(source.value.bitmap.width, source.value.bitmap.height, maxEdge.value)
    return width + ' × ' + height
  } catch { return '' }
})

function bytes(n) {
  if (n < 1024) return n + ' B'
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KiB'
  return (n / (1024 * 1024)).toFixed(2) + ' MiB'
}
const sizeChange = computed(() => {
  if (!result.value || !source.value) return ''
  const delta = 100 * (result.value.blob.size - source.value.file.size) / source.value.file.size
  if (delta === 0) return '大小不变'
  return (delta < 0 ? '减少 ' : '增大 ') + Math.abs(delta).toFixed(1) + '%'
})
function dropResult() {
  if (result.value) URL.revokeObjectURL(result.value.url)
  result.value = null
}
function dropSource() {
  if (!source.value) return
  source.value.bitmap.close()
  URL.revokeObjectURL(source.value.url)
  source.value = null
}
function reset() {
  ++revision
  dropResult()
  dropSource()
  busy.value = false
  error.value = ''
  status.value = ''
  if (input.value) input.value.value = ''
}
let stopPaste
onMounted(() => { stopPaste = listenForImagePaste(document, file => { if (input.value) input.value.value = ''; choose(file) }) })
onBeforeUnmount(() => { stopPaste?.(); reset() })

watch([type, quality, maxEdge], () => {
  // Options are disabled during decoding and encoding; never show an old result for new options.
  dropResult()
  error.value = ''
  status.value = ''
}, { flush: 'sync' })

async function choose(file) {
  if (!file) return
  const current = ++revision
  dropResult()
  dropSource()
  error.value = ''
  status.value = '正在读取图片…'
  busy.value = true
  let bitmap
  try {
    if (!file.size || file.size > MAX_INPUT_BYTES) throw new Error('请选择不超过 30 MiB 的非空图片。')
    const kind = imageKind(new Uint8Array(await file.slice(0, 12).arrayBuffer()))
    if (!kind) throw new Error('请选择 PNG、JPEG、WebP、GIF 或 BMP 图片。')
    try {
      bitmap = await createImageBitmap(file)
    } catch { throw new Error('浏览器无法读取这张图片，请检查它是否损坏。') }
    if (current !== revision) return
    if (bitmap.width * bitmap.height > 64_000_000 || Math.max(bitmap.width, bitmap.height) > 16384) {
      throw new Error('原图尺寸过大，请先缩小原图再导入。')
    }
    source.value = { file, bitmap, kind, url: URL.createObjectURL(file) }
    bitmap = null
    status.value = '图片已就绪。'
  } catch (e) {
    if (current !== revision) return
    error.value = e.message || '读取失败。'
    status.value = ''
    if (input.value) input.value.value = ''
  } finally {
    bitmap?.close()
    if (current === revision) busy.value = false
  }
}

async function convert() {
  if (!source.value || busy.value) return
  const current = ++revision
  const src = source.value
  const mime = type.value
  busy.value = true
  dropResult()
  error.value = ''
  status.value = '正在处理图片…'
  try {
    const encoded = await encodeImage(src.bitmap, { mime, maxEdge: maxEdge.value, quality: quality.value })
    if (current !== revision) return
    result.value = { ...encoded, url: URL.createObjectURL(encoded.blob), filename: outputName(src.file.name, mime) }
    status.value = '转换完成，可以下载。'
  } catch (e) {
    if (current !== revision) return
    error.value = e.message || '转换失败。'
    status.value = ''
  } finally {
    if (current === revision) busy.value = false
  }
}
</script>

<template>
  <p class="intro">压缩图片、等比缩小或转换格式。文件只在浏览器中处理，不上传，不覆盖原图。</p>
  <form @submit.prevent="convert">
    <label for="picture-file">选择图片</label>
    <input id="picture-file" ref="input" type="file" accept=".png,.jpg,.jpeg,.webp,.gif,.bmp,image/png,image/jpeg,image/webp,image/gif,image/bmp" aria-describedby="picture-hint" @change="choose($event.target.files?.[0])">
    <p id="picture-hint" class="hint">可读取 PNG、JPEG、WebP、GIF、BMP，单张不超过 30 MiB。动图仅输出首帧。也可按 Ctrl+V（Mac：⌘V）粘贴剪贴板中的图片。</p>
    <fieldset class="image-settings" :disabled="busy">
      <legend>输出设置</legend>
      <div class="settings">
        <label>输出格式
          <select v-model="type">
            <option v-for="(format, mime) in FORMATS" :key="mime" :value="mime">{{ format.label }}</option>
          </select>
        </label>
        <label v-if="FORMATS[type].lossy">质量（{{ quality }}%）
          <input v-model.number="quality" type="range" min="1" :max="MAX_IMAGE_QUALITY">
        </label>
        <label>最长边（像素）
          <input v-model="maxEdge" type="number" min="1" max="8192" step="1" placeholder="留空保留原尺寸">
        </label>
      </div>
      <p v-if="outputSize" class="hint">输出尺寸：{{ outputSize }}。保持比例，不放大。</p>
      <p v-if="type === 'image/jpeg'" class="hint">JPEG 不支持透明背景，透明区域会填白。</p>
      <p v-else-if="type === 'image/png'" class="hint">PNG 不提供质量滑块，可缩小尺寸以减少体积。转换后的文件不一定更小。</p>
    </fieldset>
    <div class="actions">
      <button type="submit" :disabled="!source || busy">处理图片</button>
      <button class="secondary" type="button" @click="reset">清空</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p role="status" class="hint">{{ status }}</p>
  </form>
  <div v-if="source" class="panes">
    <section class="pane image-pane">
      <h2>原图</h2>
      <p class="hint">{{ source.kind }} · {{ source.bitmap.width }} × {{ source.bitmap.height }} · {{ bytes(source.file.size) }}</p>
      <img :src="source.url" alt="原图预览">
    </section>
    <section class="pane image-pane">
      <h2>处理结果</h2>
      <template v-if="result">
        <p class="hint">{{ FORMATS[type].label }} · {{ result.width }} × {{ result.height }} · {{ bytes(result.blob.size) }}（{{ sizeChange }}）</p>
        <img :src="result.url" alt="处理结果预览">
        <a class="download" :href="result.url" :download="result.filename">下载图片</a>
      </template>
      <p v-else class="hint">处理完成后可预览并下载。</p>
    </section>
  </div>
</template>
