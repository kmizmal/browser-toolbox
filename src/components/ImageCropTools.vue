<script setup>
import { ref, shallowRef, computed, watchPostEffect, onBeforeUnmount, onMounted } from 'vue'
import { listenForImagePaste } from '../core/imagePaste.mjs'
import { imageKind, fitImage, outputName } from '../core/image.mjs'
import { RATIOS, resize, move, dragRect, renderCrop } from '../core/imageCrop.mjs'

const source = shallowRef(null), rect = ref(null), mode = ref('free')
const sourceCanvas = ref(null), preview = ref(null), fileInput = ref(null)
const redraw = ref(false), busy = ref(false), error = ref(''), result = shallowRef(null)
const fields = [['x','X'],['y','Y'],['width','宽度'],['height','高度']]
const box = computed(() => {
  const b = source.value?.bitmap, r = rect.value
  return b && r ? { left: r.x/b.width*100+'%', top: r.y/b.height*100+'%', width: r.width/b.width*100+'%', height:r.height/b.height*100+'%' } : {}
})
let generation = 0, active

function dropResult() {
  if (result.value) URL.revokeObjectURL(result.value.url)
  result.value = null
}
function clear() {
  ++generation; active = null; dropResult()
  source.value?.bitmap.close(); source.value = null; rect.value = null
  mode.value = 'free'; redraw.value = false; busy.value = false; error.value = ''
  if (fileInput.value) fileInput.value.value = ''
}
let stopPaste
onMounted(() => { stopPaste = listenForImagePaste(document, file => { choose(file) }) })
onBeforeUnmount(() => { stopPaste?.(); clear() })

async function choose(file) {
  if (!file) return
  clear()
  const token = generation
  let bitmap
  busy.value = true
  try {
    if (!file.size || file.size > 20*1024*1024) throw Error('请选择不超过 20 MiB 的非空图片。')
    const kind = imageKind(new Uint8Array(await file.slice(0,12).arrayBuffer()))
    if (!['PNG','JPEG','WebP'].includes(kind)) throw Error('请选择 PNG、JPEG 或 WebP 图片。')
    if (token !== generation) return
    try { bitmap = await createImageBitmap(file) }
    catch { throw Error('浏览器无法读取这张图片，请检查文件是否损坏。') }
    if (token !== generation) return
    try { fitImage(bitmap.width,bitmap.height) }
    catch { throw Error('原图不能超过 3200 万像素，最长边不能超过 8192 像素。') }
    rect.value = { x:0,y:0,width:bitmap.width,height:bitmap.height }
    source.value = { bitmap, name:file.name }; bitmap = null
  } catch (e) { if (token === generation) error.value = e.message }
  finally { bitmap?.close(); if (token === generation) busy.value = false }
}
watchPostEffect(() => {
  const b = source.value?.bitmap
  if (b && sourceCanvas.value) renderCrop(sourceCanvas.value,b,{ x:0,y:0,width:b.width,height:b.height },1200)
})
watchPostEffect(() => {
  const b = source.value?.bitmap
  if (b && rect.value && preview.value) renderCrop(preview.value,b,rect.value,480)
})
function change(next) {
  rect.value = next; dropResult(); error.value = ''
}
function selectRatio(next) {
  active = null
  const r = rect.value, b = source.value.bitmap
  mode.value = next
  const [rw,rh] = RATIOS[next] ?? [1,1]
  const x = Math.min(r.x,b.width-rw), y = Math.min(r.y,b.height-rh)
  change(resize(x,y,r.width,r.height,b,RATIOS[next]))
}
function update(key,event) {
  const field = event.currentTarget, r = rect.value
  if (!r || !source.value) return
  const b = source.value.bitmap, n = field.valueAsNumber
  if (Number.isFinite(n) && n !== r[key]) {
    const next = key === 'x' || key === 'y'
      ? move(r,key==='x'?n:r.x,key==='y'?n:r.y,b)
      : resize(r.x,r.y,key==='width'?n:r.width,key==='height'?n:r.height,b,RATIOS[mode.value],key)
    if (next[key] !== r[key]) {
      active = null
      change(next)
    }
  }
  field.value = rect.value[key]
}
function coords(event) {
  const frame = event.currentTarget.getBoundingClientRect(), b = source.value.bitmap
  return {
    x: Math.max(0,Math.min(b.width,Math.round((event.clientX-frame.left)/frame.width*b.width))),
    y: Math.max(0,Math.min(b.height,Math.round((event.clientY-frame.top)/frame.height*b.height))),
  }
}
function begin(event) {
  if (busy.value || active || event.button !== 0 || !event.isPrimary) return
  event.preventDefault()
  const type = redraw.value ? 'draw' : event.target.dataset.crop || 'draw'
  active = { id:event.pointerId, type, from:coords(event), rect:rect.value }
  event.currentTarget.setPointerCapture(event.pointerId)
}
function drag(event) {
  if (active?.id !== event.pointerId) return
  const {type, from, rect:r} = active, p = coords(event), b = source.value.bitmap
  const dx = p.x-from.x, dy = p.y-from.y
  if (!dx && !dy && type === 'draw' && rect.value === r) return
  if (type === 'move') change(move(r,r.x+dx,r.y+dy,b))
  else if (type === 'size') {
    const ratio = RATIOS[mode.value]
    const axis = ratio && Math.abs(dx/ratio[0]) >= Math.abs(dy/ratio[1]) ? 'width' : 'height'
    change(resize(r.x,r.y,r.width+dx,r.height+dy,b,ratio,axis))
  }
  else change(dragRect(from,p,b,RATIOS[mode.value]))
}
function end(event) {
  if (active?.id !== event.pointerId) return
  if (event.type === 'pointerup') { drag(event); redraw.value = false }
  else change(active.rect)
  active = null
}
async function encode() {
  if (busy.value || !source.value || active) return
  const token = generation, selected = rect.value
  const {bitmap,name} = source.value
  error.value = ''; dropResult(); busy.value = true
  const canvas = document.createElement('canvas')
  try {
    renderCrop(canvas, bitmap, selected)
    const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/png'))
    if (generation !== token || rect.value !== selected) return
    if (!blob) throw Error('无法生成 PNG。')
    result.value = { url:URL.createObjectURL(blob), name:outputName(name,'image/png').replace('-converted.png','-crop.png') }
  } catch (e) { if (generation === token) error.value = e.message }
  finally { canvas.width=0; canvas.height=0; if (generation === token) busy.value = false }
}
</script>

<template>
  <section class="pane crop-tool">
    <label>选择本地图片<input ref="fileInput" type="file" accept="image/png,image/jpeg,image/webp" @change="choose($event.target.files?.[0])"></label>
    <p class="hint">支持 PNG、JPEG、WebP，最大 20 MiB。动图仅裁剪首帧，只在浏览器内处理，不上传。也可按 Ctrl+V（Mac：⌘V）粘贴剪贴板中的图片。</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="busy" role="status">正在处理图片…</p>
    <template v-if="source && rect">
      <div class="crop-control">
        <label>裁剪比例<select :value="mode" :disabled="busy" @change="selectRatio($event.target.value)">
          <option value="free">自由</option>
          <option v-for="ratio in ['1:1','4:3','16:9']" :key="ratio" :value="ratio"
            :disabled="source.bitmap.width < RATIOS[ratio][0] || source.bitmap.height < RATIOS[ratio][1]">{{ ratio }}</option>
        </select></label>
        <label v-for="[key,label] in fields" :key="key">{{ label }}（px）
          <input type="number" step="1" :min="key==='x'||key==='y'?0:1" :value="rect[key]" :disabled="busy" @change="update(key,$event)" @blur="update(key,$event)" @keydown.enter.prevent="update(key,$event)">
        </label>
      </div>
      <p class="hint">在框外拖动可重画裁剪框，框内拖动可移动，右下角可调整大小。也可直接输入像素坐标和尺寸。</p>
      <div class="actions">
        <button type="button" class="secondary" :aria-pressed="redraw" :disabled="busy" @click="redraw = !redraw">{{ redraw ? '取消重画' : '重新画框' }}</button>
      </div>
      <div class="crop-viewport" :class="{ 'is-redrawing': redraw }" @pointerdown="begin" @pointermove="drag"
           @pointerup="end" @pointercancel="end" @lostpointercapture="end">
        <canvas ref="sourceCanvas" role="img" aria-label="原图"></canvas>
        <div class="crop-box" :style="box" data-crop="move" aria-hidden="true"><span data-crop="size"></span></div>
      </div>
      <h2>裁剪预览</h2>
      <p class="hint">{{ rect.width }} × {{ rect.height }} px</p>
      <canvas ref="preview" class="crop-preview" role="img" aria-label="裁剪预览"></canvas>
      <div class="actions">
        <button type="button" :disabled="busy" @click="encode">生成 PNG</button>
        <a v-if="result" class="download" :href="result.url" :download="result.name">下载 PNG</a>
        <button type="button" class="secondary" @click="clear">清空</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.crop-tool { display:grid; gap:1rem; min-width:0 }
.crop-tool label { display:grid; gap:.3rem; min-width:0 }
.crop-tool input,.crop-tool select { width:100%; min-width:0 }
.crop-control { display:grid; gap:.75rem; grid-template-columns:repeat(auto-fit,minmax(7rem,1fr)) }
.crop-viewport { position:relative; overflow:hidden; width:fit-content; max-width:100%; touch-action:none; user-select:none; cursor:crosshair }
.crop-viewport canvas,.crop-preview { display:block; max-width:100%; height:auto; background:#ccc repeating-conic-gradient(#eee 0% 25%, #ccc 0% 50%) 0 / 16px 16px }
.crop-box { position:absolute; box-shadow:0 0 0 100vmax #0008, inset 0 0 0 2px #fff, inset 0 0 0 3px #222; cursor:move }
.crop-box span { position:absolute; bottom:0; right:0; display:grid; place-items:center; width:32px; height:32px; cursor:nwse-resize }
.is-redrawing .crop-box { pointer-events:none }
.crop-box span::after { content:''; width:10px; height:10px; background:white; border:1px solid #222 }
</style>
