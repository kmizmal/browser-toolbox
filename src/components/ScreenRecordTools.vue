<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { createRecordBuffer, MAX_RECORD_SECONDS, recorderOptions, recordExtension } from '../core/screenRecord.mjs'

const audio = ref(false), state = ref('idle'), elapsed = ref(0), note = ref(''), error = ref('')
const url = ref(''), download = ref('')
const available = window.isSecureContext && !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== 'undefined'
let session, disposed = false
const time = computed(() => [Math.floor(elapsed.value / 60), elapsed.value % 60].map(n => String(n).padStart(2, '0')).join(':'))
const stopTracks = stream => stream?.getTracks().forEach(track => track.stop())

function clearPreview() {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''; download.value = ''
}
function end(s) {
  if (session !== s || state.value === 'finishing') return
  state.value = 'finishing'; clearInterval(s.interval)
  if (s.recorder.state !== 'inactive') s.recorder.stop()
  stopTracks(s.stream)
}
function stop() { if (session?.recorder) end(session) }
function finish(s) {
  clearInterval(s.interval); stopTracks(s.stream)
  if (session !== s || disposed) return
  session = null; state.value = 'idle'
  if (s.failed || s.buffer.exceeded) return
  const blob = s.buffer.finish(s.recorder.mimeType)
  if (!blob) { error.value = '未收到录制数据，请重新录制。'; return }
  clearPreview()
  url.value = URL.createObjectURL(blob)
  download.value = 'screen-recording.' + recordExtension(blob.type)
}

async function start() {
  if (!available || state.value !== 'idle') return
  const s = { buffer:createRecordBuffer() }
  session = s
  state.value = 'choosing'; elapsed.value = 0; note.value = ''; error.value = ''
  const wantsAudio = audio.value
  try {
    s.stream = await navigator.mediaDevices.getDisplayMedia({ video:true, audio:wantsAudio })
    if (disposed || session !== s) { stopTracks(s.stream); return }
    const audioTracks = s.stream.getAudioTracks()
    if (!wantsAudio) audioTracks.forEach(track => { track.stop(); s.stream.removeTrack(track) })
    if (wantsAudio && !audioTracks.length) note.value = '浏览器未提供共享源音轨，仅录制画面。'
    const videoTracks = s.stream.getVideoTracks()
    if (!videoTracks.some(track => track.readyState === 'live')) throw Error('共享画面不可用。')
    const options = recorderOptions(MediaRecorder, wantsAudio && !!audioTracks.length)
    try { s.recorder = new MediaRecorder(s.stream, options) }
    catch (e) { if (!options) throw e; s.recorder = new MediaRecorder(s.stream) }
    s.recorder.ondataavailable = ({data}) => {
      if (session !== s || disposed) return
      if (!s.buffer.add(data)) { error.value = '录制超过 128 MiB，已停止并丢弃该次录制。'; end(s) }
    }
    s.recorder.onstop = () => finish(s)
    s.recorder.onerror = () => {
      if (session !== s || disposed) return
      s.failed = true; error.value = '录制失败，请重试。'; end(s)
    }
    videoTracks.forEach(track => track.addEventListener('ended', () => end(s), { once:true }))
    s.recorder.start(1000)
    clearPreview()
    state.value = 'recording'
    const begun = performance.now()
    s.interval = setInterval(() => {
      elapsed.value = Math.min(MAX_RECORD_SECONDS, Math.floor((performance.now() - begun) / 1000))
      if (elapsed.value >= MAX_RECORD_SECONDS) end(s)
    }, 200)
  } catch (e) {
    stopTracks(s.stream)
    if (session !== s || disposed) return
    session = null; state.value = 'idle'
    error.value = e?.name === 'NotAllowedError' ? '已取消共享或浏览器未授予共享权限。' : '无法开始录制，请检查浏览器是否支持共享与录制。'
  }
}
onBeforeUnmount(() => {
  disposed = true
  const s = session
  session = null
  if (s) {
    clearInterval(s.interval)
    if (s.recorder) {
      s.recorder.ondataavailable = null; s.recorder.onstop = null; s.recorder.onerror = null
      if (s.recorder.state !== 'inactive') s.recorder.stop()
    }
    stopTracks(s.stream)
  }
  clearPreview()
})
</script>

<template>
  <p class="intro">使用浏览器共享选择器录制你选中的屏幕、窗口或标签页。录制只留在当前页面内存，不上传、不自动保存；如需保留请下载。</p>
  <section class="pane">
    <p class="hint">需要 HTTPS 或 localhost。部分移动端或内嵌浏览器不支持。每次最多 5 分钟或 128 MiB。</p>
    <p v-if="!available" class="error" role="status">当前浏览器或访问环境不支持网页录屏。</p>
    <label class="audio"><input v-model="audio" type="checkbox" :disabled="state !== 'idle' || !available">尝试录制共享源的声音（不使用麦克风）</label>
    <div class="actions">
      <button v-if="state === 'idle'" type="button" :disabled="!available" @click="start">开始录屏</button>
      <button v-else-if="state === 'recording'" type="button" @click="stop">停止录屏</button>
      <button v-else type="button" disabled>{{ state === 'choosing' ? '等待选择共享源…' : '正在收尾…' }}</button>
      <span class="time">{{ time }}</span>
    </div>
    <p v-if="note" role="status">{{ note }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
  <section v-if="url" class="pane preview">
    <h2>录制预览</h2>
    <video :src="url" controls playsinline></video>
    <div class="actions">
      <a :href="url" :download="download">下载录制</a>
      <button type="button" class="secondary" @click="clearPreview">清除录制</button>
    </div>
  </section>
</template>

<style scoped>
.preview { margin-top:1rem }
video { display:block; width:100%; max-height:60vh }
.audio { display:flex; align-items:center; gap:.4rem }
.audio input { width:auto }
.time { align-self:center; font-variant-numeric:tabular-nums }
</style>
