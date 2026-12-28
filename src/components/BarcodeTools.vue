<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { qrDefaults, qrColorWarning } from '../core/qrOptions.mjs'
import CopyResult from './CopyResult.vue'
import { listenForImagePaste } from '../core/imagePaste.mjs'
import { codeLabels, generateCode, scanCodes } from '../core/barcode.mjs'
import { createCameraScanner } from '../core/barcodeCamera.mjs'
import { createBarcodeController } from '../core/barcodeController.mjs'

const formats = [
  { value: 'QRCode', label: '二维码（QR Code）', hint: '支持中文、多行文本和网址。' },
  { value: 'Code128', label: 'Code 128', hint: '支持可打印 ASCII 字符，适合编号和物流标签。' },
  { value: 'EAN13', label: 'EAN-13', hint: '输入 12 位自动补校验位，也可输入完整 13 位。' },
  { value: 'EAN8', label: 'EAN-8', hint: '输入 7 位自动补校验位，也可输入完整 8 位。' },
  { value: 'UPCA', label: 'UPC-A', hint: '输入 11 位自动补校验位，也可输入完整 12 位。' },
]

const format = ref('QRCode')
const text = ref('https://tool.zmal.top/')
const input = ref(null)
const video = ref(null)
const state = reactive({ result: null, results: [], error: '', scanBusy: false, cameraBusy: false })
const controller = createBarcodeController({ state, createImage: generateCode, scanFile, openCamera })

const qr = ref({ ...qrDefaults })
const isQr = computed(() => format.value === 'QRCode')
const formatInfo = computed(() => formats.find(item => item.value === format.value))
const resultName = computed(() => isQr.value ? '二维码' : '条形码')
const sameColors = computed(() => isQr.value && qr.value.foreground.toLowerCase() === qr.value.background.toLowerCase())
const colorWarning = computed(() => qrColorWarning(qr.value.foreground, qr.value.background))

watch([format, text, qr], controller.invalidateGeneration, { deep: true, flush: 'sync' })

function resetQr() {
  qr.value = { ...qrDefaults }
}
function generate() {
  if (sameColors.value) return
  return isQr.value
    ? controller.generate(format.value, text.value, qr.value)
    : controller.generate(format.value, text.value)
}

async function scanFile(file) {
  if (file.size > 20 * 1024 * 1024) throw Error('图片超过 20 MiB。')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width * bitmap.height > 16_000_000 || Math.max(bitmap.width, bitmap.height) > 8192) throw Error('图片过大，请缩小后重试。')
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width; canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    if (!context) throw Error('浏览器无法读取这张图片。')
    context.drawImage(bitmap, 0, 0)
    return await scanCodes(context.getImageData(0, 0, canvas.width, canvas.height))
  } finally { bitmap.close() }
}

function onPick(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  controller.scanImage(file)
}
function openCamera(callbacks) {
  if (!video.value) return null
  return createCameraScanner({ video: video.value, scan: scanVideoFrame, ...callbacks })
}
async function scanVideoFrame(videoElement) {
  if (!videoElement.videoWidth || !videoElement.videoHeight) return []
  const canvas = document.createElement('canvas')
  canvas.width = videoElement.videoWidth; canvas.height = videoElement.videoHeight
  const context = canvas.getContext('2d')
  context.drawImage(videoElement, 0, 0)
  return scanCodes(context.getImageData(0, 0, canvas.width, canvas.height))
}

function onVisibility() { if (document.hidden) controller.stopCamera() }
let stopPaste
onMounted(() => {
  stopPaste = listenForImagePaste(document, file => controller.scanImage(file), () => !state.scanBusy)
  document.addEventListener('visibilitychange', onVisibility)
})
onBeforeUnmount(() => {
  stopPaste?.(); document.removeEventListener('visibilitychange', onVisibility); controller.clearAll()
})
</script>

<template>
  <section class="pane barcode-tool">
    <h2>生成二维码与条形码</h2>
    <p>在浏览器本地生成 PNG，或从图片、剪贴板和摄像头识别。不会上传内容，不会自动打开识别出的地址。</p>
    <div class="barcode-columns">
      <form class="barcode-card" @submit.prevent="generate">
        <h3>生成</h3>
        <label>码制<select v-model="format" name="format" @change="text = ''"><option v-for="item in formats" :key="item.value" :value="item.value">{{ item.label }}</option></select></label>
        <label>{{ isQr ? '文本、网址或多行内容' : '内容' }}
          <textarea v-model="text" name="text" rows="4" spellcheck="false" :placeholder="formatInfo.hint"
            @compositionstart="controller.invalidateGeneration()"></textarea>
        </label>
        <p class="hint">{{ formatInfo.hint }}</p>
        <div v-if="isQr" class="qr-options" role="group" aria-label="二维码设置">
          <label>尺寸（px）
            <input v-model.number="qr.size" name="size" type="number" min="128" max="2048" step="1" required>
          </label>
          <label>纠错等级
            <select v-model="qr.ecLevel" name="ecLevel">
              <option v-for="level in ['L', 'M', 'Q', 'H']" :key="level" :value="level">{{ level }}</option>
            </select>
          </label>
          <label>边距（模块）
            <input v-model.number="qr.margin" name="margin" type="number" min="4" max="16" step="1" required>
          </label>
          <label class="qr-color">前景色 <span aria-hidden="true">{{ qr.foreground }}</span>
            <input v-model="qr.foreground" name="foreground" type="color">
          </label>
          <label class="qr-color">背景色 <span aria-hidden="true">{{ qr.background }}</span>
            <input v-model="qr.background" name="background" type="color">
          </label>
          <p v-if="sameColors" class="error" role="alert">前景色和背景色不能相同。</p>
          <p v-else-if="colorWarning" class="hint" role="status">{{ colorWarning }}</p>
        </div>
        <div class="actions">
          <button type="submit" :disabled="sameColors">生成{{ resultName }}</button>
          <button v-if="isQr" type="button" class="secondary" @click="resetQr">恢复默认</button>
        </div>
        <div v-if="state.result" class="barcode-preview">
          <img :src="state.result.url" :alt="`${codeLabels[format]}预览`">
          <a class="download" :href="state.result.url" :download="state.result.filename">下载 PNG</a>
        </div>
        <p v-if="state.result" class="hint">已预留扫码边距，请勿裁切。</p>
      </form>
      <div class="barcode-card">
        <h3>识别</h3>
        <label>选择图片<input ref="input" type="file" accept="image/png,image/jpeg,image/webp" @change="onPick"></label>
        <p class="hint">也可按 Ctrl+V（Mac：⌘V）粘贴截图，图片不超过 20 MiB。</p>
        <div class="actions">
          <button type="button" :disabled="state.cameraBusy" @click="controller.startCamera()">打开摄像头</button>
          <button v-if="state.cameraBusy" type="button" class="secondary" @click="controller.stopCamera()">停止摄像头</button>
        </div>
        <video v-show="state.cameraBusy" ref="video" class="camera-view" autoplay muted playsinline aria-label="摄像头扫码画面"></video>
        <p v-if="state.cameraBusy" class="hint">将码对准取景框；识别成功会自动停止摄像头。</p>
        <p v-if="state.scanBusy" class="hint" role="status">正在识别图片…</p>
        <div v-if="state.results.length" class="scan-results" aria-live="polite">
          <div v-for="code in state.results" :key="`${code.format}:${code.text}`" class="scan-result">
            <strong>{{ codeLabels[code.format] || code.format }}</strong>
            <textarea readonly :aria-label="`${codeLabels[code.format] || code.format} 识别内容`" :value="code.text" rows="2" spellcheck="false"></textarea>
            <CopyResult :value="code.text" />
          </div>
        </div>
        <p v-else-if="!state.scanBusy && !state.cameraBusy" class="hint">识别结果会显示在这里。以 0 开头的 EAN-13 与 UPC-A 图案相同，会同时列出两种编号。</p>
      </div>
    </div>
    <p v-if="state.error" class="error" role="alert">{{ state.error }}</p>
  </section>
</template>

<style scoped>
.barcode-tool { display: grid; gap: .9rem; min-width: 0; }
.barcode-columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .85rem; }
.barcode-card { min-width: 0; padding: .9rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--tint-bg-low); }
.barcode-card h3 { margin: 0 0 .7rem; font-size: 1rem; }
.barcode-card label { margin-top: .7rem; }
.qr-options { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); align-items: end; gap: .7rem; }
.qr-options label { grid-column: span 2; margin: 0; min-width: 0; }
.qr-options .qr-color { grid-column: span 3; }
.qr-color span { display: inline-block; color: var(--muted); font: .82rem var(--mono); }
.qr-color input[type="color"] { display: block; padding: .2rem .35rem; cursor: pointer; }
.qr-options p { grid-column: 1 / -1; margin: 0; }
.barcode-preview { margin-top: .9rem; padding: .8rem; border: 1px solid var(--line); border-radius: var(--radius); background: #fff; }
.barcode-preview img { display: block; width: min(100%, 22rem); max-height: 18rem; margin: 0 auto .7rem; object-fit: contain; image-rendering: pixelated; }
.camera-view { display: block; width: 100%; max-height: 19rem; margin-top: .8rem; border: 1px solid var(--line); border-radius: var(--radius); background: #05070c; object-fit: contain; }
.scan-results { display: grid; gap: .8rem; margin-top: .9rem; }
.scan-result { min-width: 0; padding: .75rem; border: 1px solid var(--line); border-radius: .7rem; background: var(--surface-soft); }
.scan-result textarea { margin-block: .35rem; }
@media (max-width: 47rem) { .barcode-columns { grid-template-columns: minmax(0, 1fr); } }
@media (width < 22.5rem) {
  .qr-options label { grid-column: span 3; }
  .qr-options label:first-child { grid-column: 1 / -1; }
}
</style>
