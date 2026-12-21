<script setup>
import { ref, computed, onBeforeUnmount, onMounted } from 'vue'
import { listenForImagePaste } from '../core/imagePaste.mjs'
import { LIMIT, describe, encode, decode } from '../core/imageBase64.mjs'
import CopyResult from './CopyResult.vue'

const mode = ref('encode'), format = ref('dataUrl'), input = ref(''), error = ref('')
const encoded = ref(null), preview = ref(''), ext = ref(''), size = ref(0)
const output = computed(() => encoded.value?.[format.value] || '')
let revision = 0
function reset() {
  revision++
  if (preview.value) URL.revokeObjectURL(preview.value)
  preview.value = ''; encoded.value = null; error.value = ''; size.value = 0
}
function switchMode(next) {
  if (next === mode.value) return
  reset(); input.value = ''; mode.value = next
}
let stopPaste
onMounted(() => { stopPaste = listenForImagePaste(document, convert, () => mode.value === 'encode') })
onBeforeUnmount(() => { stopPaste?.(); reset() })

async function convert(file) {
  reset()
  const token = revision
  let url
  try {
    let result
    if (mode.value === 'encode') {
      if (!file) return
      if (file.size > LIMIT) throw Error('图片超过 4 MiB。')
      result = describe(new Uint8Array(await file.arrayBuffer()))
    } else result = decode(input.value)
    if (revision !== token) return
    url = URL.createObjectURL(new Blob([result.bytes], { type: result.mime }))
    const img = new Image()
    img.src = url
    try { await img.decode() } catch { throw Error('无法读取图片，文件可能已损坏。') }
    if (revision !== token) return
    if (mode.value === 'encode') encoded.value = encode(result.bytes)
    ext.value = result.ext; size.value = result.bytes.length; preview.value = url; url = null
  } catch (e) {
    if (token === revision) error.value = e.message
  } finally { if (url) URL.revokeObjectURL(url) }
}
</script>

<template>
  <section class="pane image-base64">
    <h2>图片与 Base64 互转</h2>
    <p>仅在本机转换，保留图片原始字节。支持 PNG、JPEG、WebP、GIF、BMP，每张不超过 4 MiB。</p>
    <div class="actions">
      <button type="button" :aria-pressed="mode === 'encode'" @click="switchMode('encode')">图片 → Base64</button>
      <button type="button" :aria-pressed="mode === 'decode'" @click="switchMode('decode')">Base64 → 图片</button>
    </div>
    <template v-if="mode === 'encode'">
      <label>选择本地图片<input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" @change="convert($event.target.files?.[0])"></label>
      <p class="hint">也可按 Ctrl+V（Mac：⌘V）粘贴剪贴板中的图片。</p>
      <label>输出格式<select v-model="format"><option value="dataUrl">Data URL</option><option value="raw">纯 Base64</option></select></label>
      <template v-if="output"><label>编码结果<textarea readonly :value="output" rows="4" spellcheck="false"></textarea></label><CopyResult :value="output" /></template>
    </template>
    <template v-else>
      <label>Base64 或图片 Data URL<textarea v-model="input" rows="5" spellcheck="false" @input="reset"></textarea></label>
      <button type="button" :disabled="!input.trim()" @click="convert()">解码图片</button>
    </template>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div v-if="preview"><p>{{ ext.toUpperCase() }} · {{ size }} 字节</p><img :src="preview" alt="图片预览"><a v-if="mode === 'decode'" :href="preview" :download="'image.' + ext">下载原图</a></div>
  </section>
</template>

<style scoped>
.image-base64 { display:grid; gap:1rem; min-width:0 }
.image-base64 label { display:grid; gap:.4rem }
.image-base64 textarea { width:100%; min-width:0; overflow-wrap:anywhere; }
.image-base64 img { display:block; max-width:100%; max-height:18rem; object-fit:contain; margin-bottom:.75rem }
.image-base64 button[aria-pressed="false"] { opacity:.75 }
</style>
