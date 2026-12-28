import { createRevisionGuard } from './barcode.mjs'

// Separate guards keep image scanning alive when the generator changes,
// while a new scan/image/camera choice still invalidates older recognition work.
export function createBarcodeController({
  state, createImage, scanFile, openCamera,
  createUrl = blob => URL.createObjectURL(blob),
  revokeUrl = url => URL.revokeObjectURL(url),
}) {
  const generation = createRevisionGuard()
  const scanning = createRevisionGuard()
  let camera = null

  function revokeResult() {
    if (state.result) revokeUrl(state.result.url)
    state.result = null
  }

  function invalidateGeneration() {
    generation.invalidate()
    revokeResult()
    state.error = ''
  }

  function stopCamera() {
    if (camera) {
      camera.stop()
      camera = null
    }
    state.cameraBusy = false
  }

  async function generate(format, text, options) {
    const token = generation.next()
    revokeResult()
    state.error = ''
    try {
      const blob = await (format === 'QRCode' && options !== undefined
        ? createImage(format, text, { ...options })
        : createImage(format, text))
      if (!generation.isCurrent(token)) return
      state.result = { url: createUrl(blob), blob, filename: `barcode-${format.toLowerCase()}.png` }
    } catch (error) {
      if (generation.isCurrent(token)) state.error = error?.message || '生成失败。'
    }
  }

  async function scanImage(file) {
    if (!file) return
    const token = scanning.next()
    stopCamera()
    state.results = []
    state.error = ''
    state.scanBusy = true
    try {
      const codes = await scanFile(file)
      if (!scanning.isCurrent(token)) return
      if (!codes.length) throw new Error('没有识别到二维码或条形码。')
      state.results = codes
    } catch (error) {
      if (scanning.isCurrent(token)) state.error = error?.message || '识别失败。'
    } finally {
      if (scanning.isCurrent(token)) state.scanBusy = false
    }
  }

  async function startCamera() {
    // Choosing a camera cancels any image decode still in progress; otherwise its
    // delayed result could replace a live camera result and leave scanBusy stuck.
    scanning.invalidate()
    state.scanBusy = false
    stopCamera()
    state.results = []
    state.error = ''
    let scanner
    const settle = () => {
      if (camera !== scanner) return false
      camera = null
      scanner.stop()
      state.cameraBusy = false
      return true
    }
    const callbacks = {
      onResult: codes => {
        if (!settle()) return
        state.results = codes
      },
      onError: message => {
        if (!settle()) return
        state.error = message
      },
    }
    scanner = openCamera(callbacks)
    if (!scanner) return
    camera = scanner
    state.cameraBusy = true
    await scanner.start()
  }

  function clearAll() {
    generation.invalidate()
    revokeResult()
    scanning.invalidate()
    state.scanBusy = false
    stopCamera()
    state.results = []
    state.error = ''
  }

  return { generate, scanImage, startCamera, stopCamera, invalidateGeneration, clearAll }
}
