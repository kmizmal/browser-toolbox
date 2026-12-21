export const MAX_RECORD_SECONDS = 300
export const MAX_RECORD_BYTES = 128 * 1024 * 1024

export function recorderOptions(MediaRecorderClass, hasAudio) {
  const preferred = hasAudio
    ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
    : ['video/webm;codecs=vp8', 'video/webm', 'video/mp4']
  const mimeType = preferred.find(type => MediaRecorderClass.isTypeSupported?.(type))
  return mimeType ? { mimeType } : undefined
}

export function recordExtension(mime = '') {
  switch (mime.split(';', 1)[0].trim().toLowerCase()) {
    case 'video/webm': return 'webm'
    case 'video/mp4': return 'mp4'
    case 'video/ogg': return 'ogv'
    case 'video/x-matroska': return 'mkv'
    default: return 'bin'
  }
}

export function createRecordBuffer(limit = MAX_RECORD_BYTES) {
  let chunks = [], size = 0, exceeded = false
  let mime = ''
  return {
    add(chunk) {
      if (exceeded) return false
      if (!chunk.size) return true
      if (chunk.size + size > limit) { chunks = []; size = 0; exceeded = true; return false }
      mime ||= chunk.type
      chunks.push(chunk); size += chunk.size
      return true
    },
    finish(fallback = '') {
      return size ? new Blob(chunks, { type: mime || fallback }) : null
    },
    get exceeded() { return exceeded }
  }
}
