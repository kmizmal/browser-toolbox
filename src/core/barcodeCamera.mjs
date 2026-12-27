function release(stream) {
  for (const track of stream.getTracks()) track.stop()
}

export function createCameraScanner({ video, scan, onResult, onError, mediaDevices = navigator.mediaDevices }) {
  let revision = 0
  let timer

  function stop() {
    revision++
    clearTimeout(timer)
    if (video.srcObject) release(video.srcObject)
    video.srcObject = null
  }

  function fail(token, message) {
    if (token !== revision) return
    stop()
    onError(message)
  }

  async function readFrame(token) {
    if (token !== revision) return
    try {
      const codes = await scan(video)
      if (token !== revision) return
      if (codes.length) {
        stop()
        onResult(codes)
      } else {
        // Wait for this frame to finish before scheduling another decode.
        timer = setTimeout(() => readFrame(token), 200)
      }
    } catch {
      fail(token, '画面识别失败，请重试或选择图片。')
    }
  }

  async function start() {
    stop()
    const token = revision
    if (!mediaDevices?.getUserMedia) {
      fail(token, '摄像头不可用，请通过 HTTPS 或 localhost 访问，或选择图片。')
      return
    }
    try {
      const stream = await mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false,
      })
      // A pending permission prompt can outlive the tool or a manual stop.
      if (token !== revision) return release(stream)
      video.srcObject = stream
      for (const track of stream.getTracks()) {
        track.addEventListener('ended', () => fail(token, '摄像头已断开，请重新开启。'), { once: true })
      }
      await video.play()
      await readFrame(token)
    } catch (error) {
      const message = error.name === 'NotAllowedError'
        ? '没有摄像头权限，请在浏览器中允许访问或选择图片。'
        : '无法开启摄像头，请检查设备是否连接、被占用，或选择图片。'
      fail(token, message)
    }
  }

  return { start, stop }
}
