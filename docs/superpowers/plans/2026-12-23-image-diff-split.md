# 图片找不同：单张切分图 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在已有 `#/image-diff` 中增加「单张切分图」输入方式：上传一张图片，按正中等分得到左右或上下两半，再用现有比较与标注功能找出差异。

**Architecture:** `src/core/imageDiff.mjs` 增加无 DOM 依赖的 `splitImagePair` 纯函数；`src/components/ImageDiffTools.vue` 增加输入方式与切分方向状态，把原图切成两半后生成各半张的 PNG 预览并沿用现有 `diffImages`；现有「两张图」流程和「横版/竖版」预览布局保持不变。

**Tech Stack:** Vue 3.5、Vite 7、Node 22+ `node:test`、现有 CSS 主题 tokens；不引入新依赖。

**Spec:** `docs/superpowers/specs/2026-12-23-image-diff-split-design.md`

## Global Constraints

- 纯前端：不上传图片，不写 localStorage / sessionStorage，不把图片写进 URL；`privacyNote` 不改。
- 无新运行时依赖，无新路由或新工具入口；仍是 `#/image-diff`，24 个工具不变。
- 仅支持 PNG、JPEG、WebP；单张非空且 ≤20 MiB、最长边 ≤8192、总像素 ≤16,000,000。
- 单张模式按正中等分：左右切分取左/右各 `floor(width / 2)` 列；上下切分取上/下各 `floor(height / 2)` 行；奇数宽高丢弃中央 1 列/行。切分方向改变时必须从原图像素重新切。
- 沿用现有 `diffImages`、比较方式、容差、差异框编号、横/竖预览布局与主题 tokens；支持深色/亮色主题、390px 窄屏与键盘操作。
- 提交信息末尾空一行写 `协作模型: deepseek-v4.1-flash`（提交前重新确认）。

## Review Focus

- 切分坐标与尺寸：左右/上下切分从原图正中切；奇数宽高丢弃中央 1 列/行；每半的宽高与像素长度一致，不修改输入；切方向从原图重切，而不是对半图再切。
- 异步与资源：切方向或换图期间旧任务晚返回不能覆盖新状态；切换输入方式、清空或卸载时撤销所有 object URL，bitmap 关闭。
- 错误恢复：空文件、损坏、超限、过小（宽或高不足 2）时显示明确错误，不卡在 busy，可重新选图，不留下旧方向的结果。
- 差异框坐标：以每半的尺寸为基准，左右/上下切分后的编号框落在预览图内并对应正确；横版/竖版只改预览排列，不改坐标。
- 交互：输入方式与切分方向按钮可键盘聚焦、`aria-pressed` 正确；原「两张图」流程不回归；390px 无横向溢出，主题与 reduced-motion 不破坏。

---

### Task 1: 核心切分函数

**Files:**
- Modify: `src/core/imageDiff.mjs`
- Modify: `test/imageDiff.test.mjs`

**Interfaces:**
- Consumes: 现有 `validateInput` 的尺寸/像素长度校验文案（可抽出共享 helper）。
- Produces:
  - `SPLIT_DIRECTIONS`：frozen `[{ id: 'columns', label: '左右切分' }, { id: 'rows', label: '上下切分' }]`
  - `DEFAULT_SPLIT_DIRECTION = 'columns'`
  - `splitImagePair(pixels, width, height, direction = DEFAULT_SPLIT_DIRECTION)` → `{ a, b, width, height }`；`a`、`b` 是复制出的 RGBA `Uint8ClampedArray`，`width`、`height` 为每半的新尺寸。

- [ ] **Step 1: Write the failing tests**

在 `test/imageDiff.test.mjs` 的现有 import 中增加 `DEFAULT_SPLIT_DIRECTION`、`SPLIT_DIRECTIONS`、`splitImagePair`，并在 `setPixel` 后加 helper：

```js
const reds = (data) => Array.from(data).filter((_, index) => index % 4 === 0)
```

在文件末尾追加这些测试：

```js
test('exports split direction metadata and default', () => {
  assert.equal(DEFAULT_SPLIT_DIRECTION, 'columns')
  assert.deepEqual(SPLIT_DIRECTIONS, [
    { id: 'columns', label: '左右切分' },
    { id: 'rows', label: '上下切分' },
  ])
  assert.ok(Object.isFrozen(SPLIT_DIRECTIONS))
})

test('splitImagePair splits columns and rows into equal halves', () => {
  const pixels = solid(4, 2)
  for (let i = 0; i < 8; i++) pixels.set([i, i + 10, i + 20, 255], i * 4)
  const snapshot = pixels.slice()

  const columns = splitImagePair(pixels, 4, 2)
  assert.equal(columns.width, 2)
  assert.equal(columns.height, 2)
  assert.deepEqual(reds(columns.a), [0, 1, 4, 5])
  assert.deepEqual(reds(columns.b), [2, 3, 6, 7])
  assert.deepEqual(Array.from(columns.a.slice(0, 4)), [0, 10, 20, 255])
  assert.deepEqual(Array.from(columns.b.slice(0, 4)), [2, 12, 22, 255])

  const rows = splitImagePair(pixels, 4, 2, 'rows')
  assert.equal(rows.width, 4)
  assert.equal(rows.height, 1)
  assert.deepEqual(reds(rows.a), [0, 1, 2, 3])
  assert.deepEqual(reds(rows.b), [4, 5, 6, 7])
  assert.deepEqual(pixels, snapshot)
})

test('splitImagePair drops the center row or column for odd sizes', () => {
  const pixels = solid(5, 5)
  for (let i = 0; i < 25; i++) pixels.set([i, i, i, 255], i * 4)

  const columns = splitImagePair(pixels, 5, 5, 'columns')
  assert.equal(columns.width, 2)
  assert.equal(columns.height, 5)
  assert.deepEqual(reds(columns.a), [0, 1, 5, 6, 10, 11, 15, 16, 20, 21])
  assert.deepEqual(reds(columns.b), [3, 4, 8, 9, 13, 14, 18, 19, 23, 24])

  const rows = splitImagePair(pixels, 5, 5, 'rows')
  assert.equal(rows.width, 5)
  assert.equal(rows.height, 2)
  assert.deepEqual(reds(rows.a), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  assert.deepEqual(reds(rows.b), [15, 16, 17, 18, 19, 20, 21, 22, 23, 24])
})

test('splitImagePair rejects invalid sizes and directions', () => {
  const pixels = solid(2, 2)
  assert.throws(() => splitImagePair(pixels, 0, 2), /尺寸/)
  assert.throws(() => splitImagePair(new Uint8ClampedArray(4), 2, 2), /像素数据/)
  assert.throws(() => splitImagePair(pixels, 2, 2, 'diagonal'), /切分方向/)
  assert.throws(() => splitImagePair(solid(1, 2), 1, 2, 'columns'), /太小/)
  assert.throws(() => splitImagePair(solid(2, 1), 2, 1, 'rows'), /太小/)
  const snapshot = pixels.slice()
  splitImagePair(pixels, 2, 2)
  assert.deepEqual(pixels, snapshot)
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `node --test test/imageDiff.test.mjs`
Expected: FAIL — module has no export `SPLIT_DIRECTIONS` / `splitImagePair`.

- [ ] **Step 3: Implement the splitting core**

在 `src/core/imageDiff.mjs` 顶部导出：

```js
export const SPLIT_DIRECTIONS = Object.freeze([
  { id: 'columns', label: '左右切分' },
  { id: 'rows', label: '上下切分' },
])

export const DEFAULT_SPLIT_DIRECTION = 'columns'
```

把现有 `validateInput` 中「宽高为正整数、`pixels.length === width * height * 4`」的检查抽成共享 `validatePixels(pixels, width, height)`（错误文案保持 `图片尺寸无效。` / `像素数据长度与图片尺寸不一致。`），并让 `validateInput` 调用它。新增：

```js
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
```

- [ ] **Step 4: Run tests**

Run: `node --test test/imageDiff.test.mjs`
Expected: 10 tests pass (6 existing + 4 new).
Run: `pnpm test`
Expected: 107 pass / 0 fail.
Run: `pnpm build`
Expected: build succeeds.

- [ ] **Step 5: Commit Task 1**

```bash
git add test/imageDiff.test.mjs src/core/imageDiff.mjs
git commit -m "feat: 新增单张切分图核心逻辑"
```

---

### Task 2: 单张切分图输入、预览与比较

**Files:**
- Modify: `src/components/ImageDiffTools.vue`
- Modify: `src/tool-catalog.mjs`
- Modify: `test/tool-catalog.test.mjs`

**Interfaces:**
- Consumes: `SPLIT_DIRECTIONS`, `DEFAULT_SPLIT_DIRECTION`, `splitImagePair` from Task 1; existing `diffImages` / `DIFF_MODES` / file validation pipeline.
- Produces: no new exported module API. Component gains `inputMode` (`pair`/`split`), `splitDirection` (`columns`/`rows`), `splitSource`, and automatic re-splitting/re-comparison.

- [ ] **Step 1: Add the failing catalog-search test**

在 `test/tool-catalog.test.mjs` 的 search 测试中，`filterTools('找不同')` 之后加：

```js
assert.deepEqual(paths(filterTools('切分图')), ['/image-diff'])
```

Run: `node --test test/tool-catalog.test.mjs`
Expected: FAIL (the current entry has no `切分图` keyword).

- [ ] **Step 2: Update the catalog entry**

在 `src/tool-catalog.mjs` 的 `/image-diff` 项改 description 与 keywords：

- `description: '上传两张同尺寸图片或一张正中等分的切分图，自动标出全部差异，可切换横版或竖版查看。'`
- `keywords: '找不同 差异 对比 diff compare spot difference 切分图 单张切分图 左右切分 上下切分'`

Run: `node --test test/tool-catalog.test.mjs`
Expected: pass.

- [ ] **Step 3: Add split input to `ImageDiffTools.vue`**

Implement in the existing component (reuse the existing file-reading and comparison pipeline; keep the pair flow intact):

1. Import `DEFAULT_SPLIT_DIRECTION`, `SPLIT_DIRECTIONS`, `splitImagePair` from `../core/imageDiff.mjs`. Add state after `inputB`: `inputMode = ref('pair')`, `splitDirection = ref(DEFAULT_SPLIT_DIRECTION)`, `splitSource = shallowRef(null)`, `inputSplit = ref(null)`. `splitSource` is `{ name, width, height, pixels }` from the original image.
2. Add computed/helper `panelLabel(index)`:
   - pair → `图片 A` / `图片 B`
   - split + `columns` → `左半` / `右半`
   - split + `rows` → `上半` / `下半`
   Use it for image `alt` and `<figcaption>`; keep existing pair text unchanged.
3. Extract the existing file-validation/read pipeline from `choose` into a local async helper (same size/signature/imageKind/createImageBitmap/16M/8192/canvas white-fill/getImageData/bitmap close logic and exact error messages). Use it for both pair uploads and split uploads. Keep the `revision` stale-check pattern (check after each await; increment on each new load/clear).
4. `setInputMode(next)`:
   - no-op if same as `inputMode.value`;
   - call `clear()` first, then set `inputMode.value = next`.
   - This clears loaded images, previews, result, error and object URLs; layout/mode/threshold may stay.
5. `chooseSplit(file)` (called by `onPickSplit(event)`):
   - ignore empty; use `++revision` token; `stopCompare()`; clear `error` / `result` / `busy`.
   - read and validate file through the shared pipeline; after success set `splitSource.value = { name: file.name, width, height, pixels }` and call `buildSplit()`.
   - if a newer action changed `revision`, do nothing; errors set `error` with the original message (or `无法读取这张图片。`) and leave `busy=false`.
6. `buildSplit()`:
   - use `splitImagePair(splitSource.value.pixels, source.width, source.height, splitDirection.value)` (always from original pixels).
   - generate **two PNG object URLs** from `split.a` and `split.b` using a canvas sized to the half: `new ImageData(halfPixels, halfWidth, halfHeight)` → `putImageData` → `canvas.toBlob(..., 'image/png')` → `URL.createObjectURL(blob)`. Never use the full image URL as a half preview.
   - use a token; if stale after awaits, revoke the new URLs and return. On success revoke old `first.value?.url` / `second.value?.url`, set `first` / `second` to `{ name: `${source.name} · ${label}`, url, width: split.width, height: split.height, pixels: split.a/b }`, clear `error`, set `busy=false`, then `scheduleCompare()`.
   - on error: revoke any new URLs, drop old halves/result, set `error` to the thrown message, `busy=false`.
   - before generating new previews clear old result and revoke old preview URLs so a failed direction change never leaves the previous direction's preview.
7. `setSplitDirection(next)`: no-op if same; set `splitDirection.value = next`; if `inputMode.value === 'split' && splitSource.value`, call `buildSplit()` to re-split from original pixels.
8. `clear()` additions: `splitSource.value = null`; clear `inputSplit.value.value = ''`; keep existing URL revokes and all pair resets. Ensure `inputMode` and `splitDirection` are not reset. `onBeforeUnmount(clear)` already exists.
9. Template:
   - Intro: mention both flows, e.g. `上传两张同尺寸的图片，或上传一张切分图按正中等分，自动标出全部差异。图片只在浏览器本地处理，不上传、不保存。`
   - Add an input-mode group before the upload grid: `输入方式` with two buttons `两张图` and `单张切分图`; `:aria-pressed="inputMode === 'pair'"` / `'split'`; `@click="setInputMode('pair')"` / `'split'`. Use class `secondary`.
   - Wrap existing `.upload-grid` in `v-if="inputMode === 'pair'"`.
   - Add `v-else` split block: one `<label class="image-slot" for="image-diff-split">` titled `切分图` with `<input id="image-diff-split" ref="inputSplit" type="file" accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" @change="onPickSplit">`; meta shows `splitSource.name · width × height` when loaded, otherwise `PNG、JPEG 或 WebP，最大 20 MiB`.
   - Add `切分方向` group with buttons from `SPLIT_DIRECTIONS`: `:aria-pressed="splitDirection === item.id"`, `@click="setSplitDirection(item.id)"`, label `左右切分` / `上下切分`. Add hint `正中等分；奇数宽高会丢弃中央 1 列或 1 行。`
   - `清空` button disabled condition → `:disabled="!first && !second && !splitSource"`.
   - Keep `busy`/`error` paragraphs; the “已载入图片 A/B，请再选择…” hints only apply when `inputMode === 'pair'`.
   - Result section remains the same; use `panelLabel(index)` in `:alt` and `<figcaption>`; `panels` stays `[first, second]`; `boxStyle` unchanged (uses half dimensions).
   - Add scoped CSS for the new groups using existing tokens (e.g. `.input-mode-choice`, `.split-direction`, `.split-meta`), flex-wrap, 44px min-height at mobile; no horizontal overflow. Keep existing layout classes (`layout-horizontal` / `layout-vertical`) untouched.

- [ ] **Step 4: Run unit tests and build**

Run: `pnpm test`
Expected: 107 pass / 0 fail (pair flow tests plus new core tests).
Run: `pnpm build`
Expected: Vite build succeeds.

- [ ] **Step 5: Browser verification**

Use the existing external Edge CDP harness in `E:\study\bash\GitHub\zmalP\Web\.dsh-image-diff-verify\` (add `split-*.png` fixtures with Python/Pillow; don't put scripts inside the repo because Vite watcher reacts to them). Start dev server `pnpm dev --host 127.0.0.1 --port 5173 --strictPort`. Verify:

1. Pair regression: existing `a.png`/`b.png` still yields 2 regions; 横版/竖版, pixel/block, threshold, clear still work.
2. Switch to `单张切分图`: pair uploads/results are cleared; only one `切分图` file input is visible; direction buttons have correct `aria-pressed`; uploading `split-columns.png` yields halves with half dimensions, the 1 known difference is boxed with the same percentage position on both halves, summary count is correct.
3. Switch `上下切分` (for a rows fixture): previews become top/bottom halves and count matches; switch back to columns and verify recomputation from original (not re-splitting a half).
4. Odd size fixture (e.g. 65×32 or 5×5 scaled): half dimensions are `floor(original / 2)`; center row/column is dropped; boxes stay inside.
5. A 1-pixel-wide image in `左右切分` shows `图片太小，无法按中线切分。`, no stuck busy, then a valid upload recovers.
6. Clear / switch input mode / switch direction revoke prior object URLs; a deliberately delayed `createImageBitmap` or `toBlob` for an old file/direction must not overwrite the newest preview/result. Confirm storage stays empty, URL stays `#/image-diff`, no external requests except the pre-existing favicon, no console errors.
7. 390px viewport: no horizontal overflow; input mode/direction/layout buttons keyboard focusable and operable; light/dark themes readable; reduced-motion safe.

- [ ] **Step 6: Commit Task 2**

```bash
git add src/components/ImageDiffTools.vue src/tool-catalog.mjs test/tool-catalog.test.mjs
git commit -m "feat: 支持单张切分图比较"
```

---

### Task 3: README 与设计/计划文档

**Files:**
- Modify: `README.md`
- Add to commit: `docs/superpowers/specs/2026-12-23-image-diff-split-design.md`, `docs/superpowers/plans/2026-12-23-image-diff-split.md`

- [ ] **Step 1: Update README**

把 `#/image-diff` 这一行替换为（工具总数仍是二十四个，标题不变）：

```md
| `#/image-diff` | 上传两张同尺寸的 PNG、JPEG 或 WebP 图片，或上传一张按正中等分的切分图（左右或上下切分，奇数宽高丢弃中央 1 列/行），自动找出并标出全部差异。支持左右并排的横版与上下叠放的竖版，可选逐像素或 8×8 分块均值比较，并调整颜色容差（0–255）。单张不超过 20 MiB、1600 万像素、最长边 8192 像素；只读首帧，全程本地处理、不上传、不保存。 |
```

- [ ] **Step 2: Verify and commit docs**

Run: `pnpm test` and `pnpm build` one final time.
Expected: 107 pass / 0 fail, build succeeds.

```bash
git add README.md docs/superpowers/specs/2026-12-23-image-diff-split-design.md docs/superpowers/plans/2026-12-23-image-diff-split.md
git commit -m "docs: 补充单张切分图说明"
```

Ruling（执行时记录）：spec 与 plan 是设计与规划阶段的纯文档，随 Task 3 一并提交，避免留在 untracked。
