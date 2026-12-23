export const DIFF_MODES = Object.freeze([
  { id: 'pixel', label: '逐像素' },
  { id: 'block', label: '分块均值' },
])

export const DEFAULT_DIFF_MODE = 'pixel'
export const DEFAULT_DIFF_THRESHOLD = 24
export const BLOCK_SIZE = 8
export const MAX_DIFF_PIXELS = 16_000_000

export const SPLIT_DIRECTIONS = Object.freeze([
  { id: 'columns', label: '左右切分' },
  { id: 'rows', label: '上下切分' },
])

export const DEFAULT_SPLIT_DIRECTION = 'columns'

const MERGE_GAP = 6
const REGION_PADDING = 4

function validatePixels(pixels, width, height) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new Error('图片尺寸无效。')
  }
  if (!pixels || pixels.length !== width * height * 4) {
    throw new Error('像素数据长度与图片尺寸不一致。')
  }
}

function validateInput(a, b, width, height, mode, threshold) {
  validatePixels(a, width, height)
  if (!b || b.length !== a.length) {
    throw new Error('像素数据长度与图片尺寸不一致。')
  }
  if (!DIFF_MODES.some((item) => item.id === mode)) {
    throw new Error('不支持的比较方式。')
  }
  if (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold < 0 || threshold > 255) {
    throw new Error('颜色容差需为 0 到 255 之间的数字。')
  }
}

function maskComponents(mask, columns, rows) {
  const stack = new Int32Array(mask.length)
  const components = []

  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue
    let top = 0
    stack[top++] = start
    mask[start] = 0
    let minCol = columns
    let minRow = rows
    let maxCol = -1
    let maxRow = -1

    while (top) {
      const index = stack[--top]
      const row = Math.floor(index / columns)
      const col = index - row * columns
      if (col < minCol) minCol = col
      if (col > maxCol) maxCol = col
      if (row < minRow) minRow = row
      if (row > maxRow) maxRow = row

      for (let dr = -1; dr <= 1; dr++) {
        const nr = row + dr
        if (nr < 0 || nr >= rows) continue
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue
          const nc = col + dc
          if (nc < 0 || nc >= columns) continue
          const next = nr * columns + nc
          if (mask[next]) {
            mask[next] = 0
            stack[top++] = next
          }
        }
      }
    }

    components.push({ minCol, minRow, maxCol, maxRow })
  }

  return components
}

function componentsToBoxes(components, scaleX, scaleY, width, height) {
  return components.map(({ minCol, minRow, maxCol, maxRow }) => {
    const x = minCol * scaleX
    const y = minRow * scaleY
    return {
      x,
      y,
      width: Math.min(width, (maxCol + 1) * scaleX) - x,
      height: Math.min(height, (maxRow + 1) * scaleY) - y,
    }
  })
}

function gapBetween(startA, endA, startB, endB) {
  return Math.max(0, Math.max(startA, startB) - Math.min(endA, endB))
}

function mergeBoxes(boxes) {
  const merged = boxes.slice()
  let changed = true

  while (changed) {
    changed = false
    outer: for (let i = 0; i < merged.length; i++) {
      const a = merged[i]
      for (let j = i + 1; j < merged.length; j++) {
        const b = merged[j]
        if (gapBetween(a.x, a.x + a.width, b.x, b.x + b.width) > MERGE_GAP) continue
        if (gapBetween(a.y, a.y + a.height, b.y, b.y + b.height) > MERGE_GAP) continue
        const x = Math.min(a.x, b.x)
        const y = Math.min(a.y, b.y)
        merged[i] = {
          x,
          y,
          width: Math.max(a.x + a.width, b.x + b.width) - x,
          height: Math.max(a.y + a.height, b.y + b.height) - y,
        }
        merged.splice(j, 1)
        changed = true
        break outer
      }
    }
  }

  return merged
}

function padAndSort(boxes, width, height) {
  return boxes.map((box) => {
    const x = Math.max(0, box.x - REGION_PADDING)
    const y = Math.max(0, box.y - REGION_PADDING)
    const right = Math.min(width, box.x + box.width + REGION_PADDING)
    const bottom = Math.min(height, box.y + box.height + REGION_PADDING)
    return { x, y, width: right - x, height: bottom - y }
  }).sort((a, b) => a.y - b.y || a.x - b.x)
}

export function diffImages(a, b, width, height, { mode = DEFAULT_DIFF_MODE, threshold = DEFAULT_DIFF_THRESHOLD } = {}) {
  validateInput(a, b, width, height, mode, threshold)

  let components
  let columns
  let rows
  let scaleX = 1
  let scaleY = 1

  if (mode === 'pixel') {
    const mask = new Uint8Array(width * height)
    for (let i = 0, p = 0; i < a.length; i += 4, p++) {
      const delta = Math.max(
        Math.abs(a[i] - b[i]),
        Math.abs(a[i + 1] - b[i + 1]),
        Math.abs(a[i + 2] - b[i + 2]),
      )
      if (delta > threshold) mask[p] = 1
    }
    columns = width
    rows = height
    components = maskComponents(mask, columns, rows)
  } else {
    columns = Math.ceil(width / BLOCK_SIZE)
    rows = Math.ceil(height / BLOCK_SIZE)
    scaleX = BLOCK_SIZE
    scaleY = BLOCK_SIZE
    const mask = new Uint8Array(columns * rows)

    for (let blockRow = 0; blockRow < rows; blockRow++) {
      const yStart = blockRow * BLOCK_SIZE
      const yEnd = Math.min(height, yStart + BLOCK_SIZE)
      for (let blockCol = 0; blockCol < columns; blockCol++) {
        const xStart = blockCol * BLOCK_SIZE
        const xEnd = Math.min(width, xStart + BLOCK_SIZE)
        let dr = 0
        let dg = 0
        let db = 0
        let pixels = 0

        for (let y = yStart; y < yEnd; y++) {
          for (let x = xStart; x < xEnd; x++) {
            const i = (y * width + x) * 4
            dr += a[i] - b[i]
            dg += a[i + 1] - b[i + 1]
            db += a[i + 2] - b[i + 2]
            pixels++
          }
        }

        const delta = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db)) / pixels
        if (delta > threshold) mask[blockRow * columns + blockCol] = 1
      }
    }

    components = maskComponents(mask, columns, rows)
  }

  const boxes = componentsToBoxes(components, scaleX, scaleY, width, height)
  const regions = padAndSort(mergeBoxes(boxes), width, height)
  return { regions, count: regions.length }
}

export function splitImagePair(pixels, width, height, direction = DEFAULT_SPLIT_DIRECTION) {
  validatePixels(pixels, width, height)
  if (!SPLIT_DIRECTIONS.some((item) => item.id === direction)) throw new Error('不支持的切分方向。')

  if (direction === 'columns') {
    const half = Math.floor(width / 2)
    if (half < 1) throw new Error('图片太小，无法按中线切分。')
    const a = new Uint8ClampedArray(half * height * 4)
    const b = new Uint8ClampedArray(half * height * 4)
    for (let y = 0; y < height; y++) {
      const row = y * width * 4
      a.set(pixels.subarray(row, row + half * 4), y * half * 4)
      b.set(pixels.subarray(row + (width - half) * 4, row + width * 4), y * half * 4)
    }
    return { a, b, width: half, height }
  }

  const half = Math.floor(height / 2)
  if (half < 1) throw new Error('图片太小，无法按中线切分。')
  const rowBytes = width * 4
  return {
    a: pixels.slice(0, half * rowBytes),
    b: pixels.slice((height - half) * rowBytes, height * rowBytes),
    width,
    height: half,
  }
}
