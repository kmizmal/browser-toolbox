export const RATIOS = { free: null, '1:1': [1,1], '4:3': [4,3], '16:9': [16,9] }
const clamp = (n, low, high) => Math.min(high, Math.max(low, n))
const int = (n) => Math.round(Number(n) || 0)

export function resize(x, y, w, h, bounds, ratio = null, axis = 'both') {
  x = clamp(int(x), 0, bounds.width - (ratio?.[0] ?? 1))
  y = clamp(int(y), 0, bounds.height - (ratio?.[1] ?? 1))
  const maxW = bounds.width - x, maxH = bounds.height - y
  if (ratio) {
    const [rw,rh] = ratio
    const unit = clamp(int(axis === 'width' ? w / rw : axis === 'height' ? h / rh : Math.min(w / rw, h / rh)),
      1, Math.floor(Math.min(maxW / rw,maxH / rh)))
    return { x, y, width: rw * unit, height: rh * unit }
  }
  return { x, y, width: clamp(int(w),1,maxW), height: clamp(int(h),1,maxH) }
}

export function move(rect, x, y, bounds) {
  return { ...rect, x: clamp(int(x),0,bounds.width-rect.width), y: clamp(int(y),0,bounds.height-rect.height) }
}

export function dragRect(anchor, point, bounds, ratio) {
  const sx = point.x < anchor.x ? -1 : 1, sy = point.y < anchor.y ? -1 : 1
  const x = clamp(anchor.x,sx < 0 ? (ratio?.[0] ?? 1) : 0,bounds.width-(sx > 0 ? (ratio?.[0] ?? 1) : 0))
  const y = clamp(anchor.y,sy < 0 ? (ratio?.[1] ?? 1) : 0,bounds.height-(sy > 0 ? (ratio?.[1] ?? 1) : 0))
  const local = { width: sx < 0 ? x : bounds.width-x, height: sy < 0 ? y : bounds.height-y }
  const {width,height} = resize(0,0,Math.abs(point.x-x),Math.abs(point.y-y),local,ratio)
  return { x: sx < 0 ? x-width : x, y: sy < 0 ? y-height : y, width, height }
}

export function renderCrop(canvas, bitmap, { x,y,width,height }, limit = Infinity) {
  const scale = Math.min(1,limit/Math.max(width,height))
  canvas.width = Math.max(1,Math.round(width*scale))
  canvas.height = Math.max(1,Math.round(height*scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('浏览器无法创建画布。')
  ctx.drawImage(bitmap,x,y,width,height,0,0,canvas.width,canvas.height)
}
