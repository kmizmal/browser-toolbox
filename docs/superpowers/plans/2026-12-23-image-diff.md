# 图片找不同 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在浏览器工具箱新增 `#/image-diff`「图片找不同」，上传两张同尺寸图片后自动标出全部差异，支持横版/竖版布局与逐像素/分块均值两种比较方式。

**Architecture:** `src/core/imageDiff.mjs` 提供无 DOM 依赖的 RGBA 比较纯函数；`src/components/ImageDiffTools.vue` 负责读取图片到 canvas、状态与展示；catalog/App 注册入口；测试覆盖阈值、连通区域、合并与分块算法。

**Tech Stack:** Vue 3.5、Vite 7、Node 22+ `node:test`、现有 CSS 主题 tokens；不引入新依赖。

**Spec:** `docs/superpowers/specs/2026-12-23-image-diff-design.md`

## Global Constraints

- 纯前端：不上传图片，不写 localStorage / sessionStorage，不把图片写进 URL。
- 无新运行时依赖，无第三方 diff 库。
- 支持 PNG、JPEG、WebP；单张非空且 ≤20 MiB、最长边 ≤8192、总像素 ≤16,000,000；两图必须同宽高。
- 路由 `#/image-diff`、名称「图片找不同」、badge `DIFF`、`media` 组；默认横版、逐像素、容差 24；容差范围 0–255。
- 沿用现有主题 tokens；深色/亮色主题、`prefers-reduced-motion` 与 390px 窄屏可用；页头 privacyNote 不改。
- 提交信息末尾空一行写 `协作模型: deepseek-v4.1-flash`（提交前重新确认）。

## Review Focus

- 两图尺寸不同、空文件、损坏图片或超限图片：显示明确错误，不能抛未捕获异常或卡在加载态。
- 旧图读取/比较异步晚返回：不能覆盖刚换的新图结果；清空/卸载时 object URL 与 bitmap 要释放。
- 容差为 0 或 255、逐像素与分块均值切换、阈值改变：结果按新设置重算，0 处差异显示正常。
- 差异框坐标与缩放：两幅预览上的框位置一致，框不超出图片、不因横/竖布局切换而错位。
- 390px 窄屏与键盘：横/竖切换、上传控件与结果不产生横向溢出，按钮可聚焦并操作。

---

### Task 1: 差异比较核心算法

**Files:**
- Create: `test/imageDiff.test.mjs`
- Create: `src/core/imageDiff.mjs`

**Interfaces:**
- Consumes: 无（纯模块，不依赖 DOM 或现有代码）。
- Produces:
  - `DIFF_MODES`：`[{ id: 'pixel', label: '逐像素' }, { id: 'block', label: '分块均值' }]`（frozen）
  - `DEFAULT_DIFF_MODE = 'pixel'`、`DEFAULT_DIFF_THRESHOLD = 24`、`BLOCK_SIZE = 8`、`MAX_DIFF_PIXELS = 16_000_000`
  - `diffImages(a, b, width, height, { mode = DEFAULT_DIFF_MODE, threshold = DEFAULT_DIFF_THRESHOLD } = {})` → `{ regions: Array<{x:number,y:number,width:number,height:number}>, count:number }`

- [ ] **Step 1: Write the failing tests**

Create `test/imageDiff.test.mjs` with `node:test` / `node:assert/strict` and these cases (helper `solid(w,h,[r,g,b])` fills RGBA with alpha 255; `setPixel(data,w,x,y,[r,g,b])` writes one pixel):

```js
test('identical images produce no regions', () => {
  const a = solid(20, 20)
  const result = diffImages(a, a.slice(), 20, 20)
  assert.equal(result.count, 0)
  assert.deepEqual(result.regions, [])
})

test('pixel mode uses the largest RGB channel delta and strict threshold', () => {
  const a = solid(30, 30), b = a.slice()
  setPixel(b, 30, 10, 10, [24, 0, 0])
  assert.equal(diffImages(a, b, 30, 30).count, 0)
  setPixel(b, 30, 10, 10, [25, 0, 0])
  const result = diffImages(a, b, 30, 30)
  assert.equal(result.count, 1)
  assert.deepEqual(result.regions[0], { x: 6, y: 6, width: 9, height: 9 })
  assert.equal(diffImages(a, b, 30, 30, { threshold: 0 }).count, 1)
  assert.equal(diffImages(a, b, 30, 30, { threshold: 255 }).count, 0)
})

test('diagonal pixels join, nearby boxes merge and regions are sorted', () => {
  const a = solid(48, 48)
  let b = a.slice(); setPixel(b, 48, 5, 5, [255, 0, 0]); setPixel(b, 48, 6, 6, [255, 0, 0])
  let result = diffImages(a, b, 48, 48)
  assert.equal(result.count, 1)
  assert.deepEqual(result.regions[0], { x: 1, y: 1, width: 10, height: 10 })

  b = a.slice(); setPixel(b, 48, 20, 20, [255, 0, 0]); setPixel(b, 48, 27, 20, [255, 0, 0])
  result = diffImages(a, b, 48, 48)
  assert.equal(result.count, 1)
  assert.deepEqual(result.regions[0], { x: 16, y: 16, width: 16, height: 9 })

  b = a.slice(); setPixel(b, 48, 40, 30, [255, 0, 0]); setPixel(b, 48, 2, 2, [255, 0, 0])
  result = diffImages(a, b, 48, 48)
  assert.equal(result.count, 2)
  assert.ok(result.regions[0].y < result.regions[1].y)
})

test('block mode compares 8x8 average colors and ignores canceling noise', () => {
  const a = solid(32, 32), b = a.slice()
  setPixel(b, 32, 1, 1, [255, 0, 0])
  assert.equal(diffImages(a, b, 32, 32).count, 1)
  assert.equal(diffImages(a, b, 32, 32, { mode: 'block' }).count, 0)
  const result = diffImages(a, b, 32, 32, { mode: 'block', threshold: 3 })
  assert.equal(result.count, 1)
  assert.deepEqual(result.regions[0], { x: 0, y: 0, width: 12, height: 12 })

  const c = solid(16, 16, [100, 100, 100]), d = c.slice()
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const v = 100 + (x < 4 ? 60 : -60)
    d.set([v, v, v, 255], (y * 16 + x) * 4)
  }
  assert.equal(diffImages(c, d, 16, 16).count, 1)
  assert.equal(diffImages(c, d, 16, 16, { mode: 'block' }).count, 0)
})

test('invalid inputs throw and inputs are not mutated', () => {
  const a = solid(2, 2), b = a.slice()
  assert.throws(() => diffImages(a, b, 0, 2), /尺寸/)
  assert.throws(() => diffImages(a, new Uint8ClampedArray(4), 2, 2), /像素数据/)
  assert.throws(() => diffImages(a, b, 2, 2, { mode: 'other' }), /比较方式/)
  assert.throws(() => diffImages(a, b, 2, 2, { threshold: 256 }), /容差/)
  const snapshot = a.slice()
  diffImages(a, b, 2, 2)
  assert.deepEqual(a, snapshot)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test test/imageDiff.test.mjs`
Expected: fail with `ERR_MODULE_NOT_FOUND` for `src/core/imageDiff.mjs` (or missing export).

- [ ] **Step 3: Implement `src/core/imageDiff.mjs`**

Export the constants and `diffImages` from the Interfaces block. Validate: positive integer dimensions (`图片尺寸无效。`); both arrays have length `width * height * 4` (`像素数据长度与图片尺寸不一致。`); mode is in `DIFF_MODES` (`不支持的比较方式。`); threshold is a finite number in `0..255` (`颜色容差需为 0 到 255 之间的数字。`); throw Chinese `Error`s. Do not mutate either input.

Algorithm:

1. **Pixel mask** for `mode === 'pixel'`: mark pixel when `max(|r1−r2|, |g1−g2|, |b1−b2|) > threshold` (ignore alpha).
2. **Block mask** for `mode === 'block'`: `columns = Math.ceil(width / 8)`, `rows = Math.ceil(height / 8)`; for each block sum each RGB channel for both images over the real pixels in the block; mark when `max(|sum1−sum2| / pixelCount) > threshold`.
3. **Connected components:** use 8-neighbor connectivity on the mask. Convert each component's bounding box to original pixel coordinates (`x = minCol * 8`, `y = minRow * 8`, width/height clamped to the image for block mode).
4. **Merge boxes:** repeatedly merge two boxes while `gapX <= 6 && gapY <= 6`, where each gap is the non-overlapping distance on that axis (0 when intervals overlap); after merging, keep going until stable.
5. **Pad & clamp:** expand each merged box by 4px on all sides, clamp to `[0,width]`/`[0,height]`, sort by `y` then `x`, return `{ regions, count: regions.length }`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `node --test test/imageDiff.test.mjs`
Expected: all new tests pass.
Run: `pnpm test`
Expected: previous 97 tests + new tests pass, 0 fail.

- [ ] **Step 5: Commit**

```bash
git add test/imageDiff.test.mjs src/core/imageDiff.mjs
git commit -m "feat: 新增图片差异比较核心算法"
```

---

### Task 2: 图片找不同页面与目录入口

**Files:**
- Create: `src/components/ImageDiffTools.vue`
- Modify: `src/tool-catalog.mjs`
- Modify: `src/App.vue`
- Modify: `test/tool-catalog.test.mjs`

**Interfaces:**
- Consumes: `diffImages`, `DIFF_MODES`, `DEFAULT_DIFF_MODE`, `DEFAULT_DIFF_THRESHOLD`, `MAX_DIFF_PIXELS` from `../core/imageDiff.mjs`; `imageKind` from `../core/image.mjs`.
- Produces: Vue SFC `ImageDiffTools` registered in `App.vue` as `views['/image-diff']`; catalog entry `findTool('/image-diff').group.id === 'media'`.

- [ ] **Step 1: Update catalog tests first (TDD)**

In `test/tool-catalog.test.mjs`:

- Change test title `23` → `24`.
- Add `'/image-diff'` to the expected paths (near `'/image-crop'`).
- Add `assert.equal(findTool('/image-diff').group.id, 'media')`.
- Add `assert.deepEqual(paths(filterTools('找不同')), ['/image-diff'])`.
- Update the media-group expected array to `['/image', '/image-crop', '/image-diff', '/image-base64', '/screen-record']`.

Run: `node --test test/tool-catalog.test.mjs`
Expected: FAIL (catalog still has 23 tools).

- [ ] **Step 2: Add catalog entry and App registration**

In `src/tool-catalog.mjs`, add to the `media` group after `/image-crop`:

```js
{ path: '/image-diff', name: '图片找不同', badge: 'DIFF', description: '上传两张同尺寸图片，自动标出全部差异，可切换横版或竖版查看。', keywords: '找不同 差异 对比 diff compare spot difference' },
```

In `src/App.vue`: `import ImageDiffTools from './components/ImageDiffTools.vue'` (near `ImageCropTools`) and add `'/image-diff': ImageDiffTools,` to `views` (near `'/image-crop'`). Do not touch the existing `views['/password']` line or `privacyNote`.

Run: `node --test test/tool-catalog.test.mjs`
Expected: PASS.

- [ ] **Step 3: Create `src/components/ImageDiffTools.vue`**

Implement the component using Vue 3 `<script setup>` with these state names and behavior:

- `first = shallowRef(null)`, `second = shallowRef(null)`; each loaded slot is `{ name, url, width, height, pixels }` (`pixels` is `ImageData.data`). `layout = ref('horizontal')`, `mode = ref(DEFAULT_DIFF_MODE)`, `threshold = ref(DEFAULT_DIFF_THRESHOLD)`, `result = ref(null)`, `error = ref('')`, `busy = ref(false)`. Template refs for the two file inputs (`inputA`, `inputB`) so they can be cleared.
- `choose(slot, file)`:
  - Ignore empty; validate `file.size > 0 && file.size <= 20 * 1024 * 1024` → error `请选择不超过 20 MiB 的非空图片。`
  - Read the first 12 bytes and use `imageKind(...)`; only `PNG`, `JPEG`, `WebP` → otherwise `请选择 PNG、JPEG 或 WebP 图片。`
  - `await createImageBitmap(file)`; on failure → `浏览器无法读取这张图片，请检查文件是否损坏。`
  - Reject if `width * height > MAX_DIFF_PIXELS || Math.max(width, height) > 8192` → `图片过大，请缩小后重试（单张不超过 1600 万像素、最长边不超过 8192 像素）。`
  - Create an offscreen `<canvas>` of the image size, get a 2D context, fill white (`#fff`), `drawImage(bitmap, 0, 0)`, then `getImageData(0, 0, width, height).data`; close the bitmap after extracting.
  - Use a monotonically increasing `revision` token (increment on every choose/clear) and check it after each `await`; ignore stale completions.
  - Revoke the previous object URL and replace only the chosen slot (`first` or `second`); `URL.createObjectURL(file)` supplies the `<img>` preview.
  - After loading both, if dimensions differ show `两张图片尺寸不一致（{w1}×{h1} 与 {w2}×{h2}），请使用同尺寸的图片。` and clear `result`; otherwise schedule `compare()`.
- `compare()`: set `busy = true`, clear `error`; let the UI paint (`await new Promise(requestAnimationFrame)` or `setTimeout 0`), then call `diffImages(first.value.pixels, second.value.pixels, width, height, { mode: mode.value, threshold: threshold.value })`; store `result`; set `busy = false`. If dimensions mismatch or one slot is missing, do not compare. Changing `mode` or `threshold` triggers compare again (a short debounce for the range slider is fine); clear pending timers on unmount.
- `clear()`: increment `revision`, cancel timers, revoke both object URLs, clear both slots, inputs, result, error, busy. Call cleanup on `onBeforeUnmount`.
- Template structure:
  - `<p class="intro">上传两张同尺寸的图片，自动标出全部差异。图片只在浏览器本地处理，不上传、不保存。</p>`
  - A `.pane` upload/toolbar section with two labeled file inputs (`图片 A` / `图片 B`, `accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"`), showing the loaded file's name and `width × height`; a layout toggle with two `<button type="button" class="secondary" :aria-pressed="layout === 'horizontal'" @click="layout = 'horizontal'">横版</button>` and a `竖版` button (`layout === 'vertical'`); a `<select v-model="mode">` with `DIFF_MODES` options; a `<label>颜色容差 <input v-model.number="threshold" type="range" min="0" max="255" step="1"> <output>{{ threshold }}</output></label>` plus hint `数值越小越敏感；分块均值按 8×8 块比较，更抗压缩噪点。`; a `清空` button.
  - `<p v-if="error" class="error" role="alert">{{ error }}</p>`
  - `<p v-if="busy" class="hint" role="status">正在比较…</p>`
  - When both images are loaded and sizes match: a result section with `<p role="status">` showing `找到 N 处差异` or `没有发现差异。`; a `.diff-stage` with class `diff-stage layout-${layout}`; two `<figure class="diff-panel">` each containing a `div.diff-frame` (set `aspect-ratio` from the image dimensions) with `<img :src="...">` and `v-for="(region, index) in result.regions"` absolutely positioned boxes. Box style uses `left/top/width/height` percentages relative to the image (`region.x / width * 100 + '%'` etc.); add a visible numbered badge `{{ index + 1 }}`; overlay wrapper has `aria-hidden="true"`. Give the stage an `aria-label` describing the comparison and count. Both panels use the same regions.
  - If only one image is loaded, show a hint to select the other; if zero, show nothing extra.
  - Scoped CSS: `.diff-stage { display: grid; gap: 1rem; }`, `.diff-stage.layout-horizontal { grid-template-columns: repeat(2, minmax(0, 1fr)); }`, `.diff-stage.layout-vertical { grid-template-columns: 1fr; }`; images `display:block; width:100%; height:auto;`; `.diff-frame { position:relative; }`; `.diff-box { position:absolute; border:2px solid var(--accent); border-radius:.35rem; box-shadow:0 0 0 2px color-mix(in srgb, var(--accent) 22%, transparent); pointer-events:none; }`; numbered badge with `background: var(--accent); color: var(--on-accent);`; small-screen tweaks without horizontal overflow; reduced-motion-safe (no required animation).
- Use only existing tokens/classes (`pane`, `hint`, `error`, `actions`, `secondary`); no literal theme colors except canvas white.

- [ ] **Step 4: Run unit tests and build**

Run: `pnpm test`
Expected: all tests pass (97 existing + new core tests).
Run: `pnpm build`
Expected: Vite build succeeds.

- [ ] **Step 5: Browser verification**

Start dev server (`pnpm dev --host 127.0.0.1 --port 5173 --strictPort`) and use an Edge headless CDP script outside the repo (for example `E:\study\bash\GitHub\zmalP\Web\.dsh-image-diff-verify\`). Generate two same-size test PNGs with known differences (including one difference only visible in pixel mode and one large difference). Check:

1. Before both images are loaded there is no result and no console error.
2. Loading both shows `找到 N 处差异`; boxes appear on both previews; switching `横版`/`竖版` swaps side-by-side vs stacked positions; box positions match on both previews and stay inside image bounds.
3. Switching `逐像素`/`分块均值` and moving the threshold changes the count as expected (pixel-only tiny diff disappears in block mode).
4. Dimension mismatch shows the mismatch message; clear resets everything; replacing an image recalculates; zero differences shows `没有发现差异。`. Verify clear/replace revokes the old object URLs (wrap `URL.revokeObjectURL` before loading) and that a late read cannot overwrite a newer image.
5. 390px viewport has no horizontal overflow; toggle buttons work by keyboard; both light and dark themes render readable text; no requests to external hosts except the existing favicon; `localStorage` and `sessionStorage` remain empty; URL stays `#/image-diff`.

If a check fails, fix before proceeding.

- [ ] **Step 6: Commit**

```bash
git add src/components/ImageDiffTools.vue src/tool-catalog.mjs src/App.vue test/tool-catalog.test.mjs
git commit -m "feat: 新增图片找不同页面"
```

---

### Task 3: README 与设计/计划文档

**Files:**
- Modify: `README.md`
- Add to commit: `docs/superpowers/specs/2026-12-23-image-diff-design.md`, `docs/superpowers/plans/2026-12-23-image-diff.md`

- [ ] **Step 1: Update README**

- Line 3 and `## 二十三个工具` heading → `二十四个` / `## 二十四个工具`.
- Add a row after `#/image-crop`:

```md
| `#/image-diff` | 上传两张同尺寸的 PNG、JPEG 或 WebP 图片，自动找出并标出全部差异。支持左右并排的横版与上下叠放的竖版，可选逐像素或 8×8 分块均值比较，并调整颜色容差（0–255）。单张不超过 20 MiB、1600 万像素、最长边 8192 像素；只读首帧，全程本地处理、不上传、不保存。 |
```

- [ ] **Step 2: Verify and commit docs**

Run: `pnpm test` and `pnpm build` one final time.
Expected: all tests pass, build succeeds.

```bash
git add README.md docs/superpowers/specs/2026-12-23-image-diff-design.md docs/superpowers/plans/2026-12-23-image-diff.md
git commit -m "docs: 补充图片找不同说明"
```

Ruling（执行时记录）：spec 与 plan 是设计与规划阶段的纯文档，随 Task 3 一并提交，避免留在 untracked。
