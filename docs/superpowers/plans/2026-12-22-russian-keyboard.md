# 俄语屏幕键盘实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在浏览器工具箱新增 `#/russian-keyboard`「俄语屏幕键盘」：点击屏幕上的 ЙЦУКЕН 字母或使用实体键盘输入、编辑并复制俄语文本。

**Architecture:** 纯函数核心模块负责字母表、`KeyboardEvent.code` → 俄文字母映射、Shift/CapsLock 大小写、选区插入与退格；Vue 组件只负责 textarea 状态、屏幕键盘、映射开关与焦点/选区同步。页面注册进现有 `App.vue` 的 `views`，并在 `device` 组加目录项；无网络、无存储、无新依赖。

**Tech Stack:** Vue 3.5、Vite 7、Node.js >= 22.12、`node:test`、pnpm 12.14.0

**Spec:** `docs/superpowers/specs/2026-12-22-russian-keyboard-design.md`

## Global Constraints

- 路径 `#/russian-keyboard`，名称「俄语屏幕键盘」，徽标 `RU`，归入 `device` 组（「浏览器与输入」）。
- 屏幕键盘含全部 33 个俄语字母（含 `ё`/`Ё`）、Shift、空格、退格、回车；不画数字行或标点行。
- Shift 为单次大写：下一次字母输入后复位。
- 实体键盘映射开关默认关闭；开启后按 `event.code`（不是 `event.key`）映射，覆盖全部 33 个字母。
- 不拦截 Ctrl / Meta / Alt 组合键、输入法组合（`isComposing`）或不在映射表里的键。
- 文本仅在组件内存中；不写入 URL、localStorage、sessionStorage；不发起网络请求；不自动聚焦。
- 不引入新依赖；不修改既有工具的隐私提示。
- 所有 AI 提交最后一行必须是当前实测的 `协作模型: <model>`（当前为 `deepseek-v4.1-flash`）。

## Review Focus

1. 实体键盘映射只在开关打开且焦点在文本框时生效；Ctrl/Cmd/Alt 快捷键、输入法组合、退格、方向键、空格、数字和其他标点保持原生行为。
2. 映射按物理键位 `event.code` 工作，系统布局为俄语或英文时同一物理键都输出同一俄文字母；Shift 与 CapsLock 同时开启时大小写抵消（异或）。
3. 点击屏幕键盘不丢失文本框焦点或选区；插入替换选区并把光标移到插入文字之后，连续快速输入不能插入到旧位置。
4. Shift 只影响下一次字母输入并随即复位；切换映射开关或清空不能修改已有文本或留下残留状态。
5. 清空后仍可继续输入；退格在选区、行首、空串、emoji 代理对下不留半个字符或越界；空文本时复制不显示、清空按钮禁用。

---

### Task 1: 纯核心映射与文本编辑

**Files:**
- Create: `src/core/russianKeyboard.mjs`
- Test: `test/russianKeyboard.test.mjs`

**Interfaces:**
- Consumes: none
- Produces:
  - `RUSSIAN_KEYBOARD_ROWS: string[][]` — 三行共 33 个不重复小写字母（第一行 13 个，含 `ё`）。
  - `RUSSIAN_PHYSICAL_KEY_MAP: Record<string, string>` — 33 个 `KeyboardEvent.code` → 小写俄文字母。
  - `russianCharForCode(code: string, { shiftKey = false, capsLock = false } = {}): string | null` — 非映射 code 返回 `null`；大小写按 `shiftKey !== capsLock` 决定。
  - `insertAtSelection(text: string, start: number, end: number, insertion: string): { text: string, caret: number }`
  - `deleteBackward(text: string, start: number, end: number): { text: string, caret: number }`

- [ ] **Step 1: 写失败的核心测试**

创建 `test/russianKeyboard.test.mjs`：

```js
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  RUSSIAN_KEYBOARD_ROWS,
  RUSSIAN_PHYSICAL_KEY_MAP,
  deleteBackward,
  insertAtSelection,
  russianCharForCode,
} from '../src/core/russianKeyboard.mjs'

test('the on-screen rows contain all 33 Russian letters once', () => {
  assert.deepEqual(RUSSIAN_KEYBOARD_ROWS, [
    ['ё', 'й', 'ц', 'у', 'к', 'е', 'н', 'г', 'ш', 'щ', 'з', 'х', 'ъ'],
    ['ф', 'ы', 'в', 'а', 'п', 'р', 'о', 'л', 'д', 'ж', 'э'],
    ['я', 'ч', 'с', 'м', 'и', 'т', 'ь', 'б', 'ю'],
  ])
  const letters = RUSSIAN_KEYBOARD_ROWS.flat()
  assert.equal(letters.length, 33)
  assert.equal(new Set(letters).size, 33)
})

test('the physical key map covers every letter by KeyboardEvent.code', () => {
  assert.deepEqual(RUSSIAN_PHYSICAL_KEY_MAP, {
    KeyQ: 'й', KeyW: 'ц', KeyE: 'у', KeyR: 'к', KeyT: 'е', KeyY: 'н', KeyU: 'г', KeyI: 'ш', KeyO: 'щ', KeyP: 'з',
    BracketLeft: 'х', BracketRight: 'ъ',
    KeyA: 'ф', KeyS: 'ы', KeyD: 'в', KeyF: 'а', KeyG: 'п', KeyH: 'р', KeyJ: 'о', KeyK: 'л', KeyL: 'д',
    Semicolon: 'ж', Quote: 'э',
    KeyZ: 'я', KeyX: 'ч', KeyC: 'с', KeyV: 'м', KeyB: 'и', KeyN: 'т', KeyM: 'ь',
    Comma: 'б', Period: 'ю', Backquote: 'ё',
  })
  const mapped = Object.values(RUSSIAN_PHYSICAL_KEY_MAP)
  assert.equal(mapped.length, 33)
  assert.equal(new Set(mapped).size, 33)
  for (const [code, letter] of Object.entries(RUSSIAN_PHYSICAL_KEY_MAP)) {
    assert.equal(russianCharForCode(code), letter)
  }
})

test('Shift and Caps Lock choose the case of the mapped letter', () => {
  assert.equal(russianCharForCode('KeyQ', { shiftKey: true }), 'Й')
  assert.equal(russianCharForCode('KeyQ', { capsLock: true }), 'Й')
  assert.equal(russianCharForCode('KeyQ', { shiftKey: true, capsLock: true }), 'й')
  assert.equal(russianCharForCode('Backquote', { shiftKey: true }), 'Ё')
  assert.equal(russianCharForCode('Comma', { shiftKey: true }), 'Б')
})

test('keys outside the map return null, including Object prototype names', () => {
  for (const code of ['Space', 'Enter', 'Digit1', 'Slash', 'Backslash', 'ShiftLeft', 'ArrowLeft', 'toString', '__proto__', 'constructor', '']) {
    assert.equal(russianCharForCode(code), null)
  }
})

test('insertAtSelection replaces the selection and moves the caret after the text', () => {
  assert.deepEqual(insertAtSelection('привет', 1, 4, 'И'), { text: 'пИет', caret: 2 })
  assert.deepEqual(insertAtSelection('привет', 6, 6, '!'), { text: 'привет!', caret: 7 })
  assert.deepEqual(insertAtSelection('привет', 1, 1, '😀'), { text: 'п😀ривет', caret: 3 })
  assert.deepEqual(insertAtSelection('', 0, 0, 'ё'), { text: 'ё', caret: 1 })
})

test('deleteBackward removes the selection or one full Unicode code point', () => {
  assert.deepEqual(deleteBackward('привет', 1, 4), { text: 'пет', caret: 1 })
  assert.deepEqual(deleteBackward('привет', 4, 4), { text: 'приет', caret: 3 })
  assert.deepEqual(deleteBackward('привет', 0, 0), { text: 'привет', caret: 0 })
  assert.deepEqual(deleteBackward('a😀b', 3, 3), { text: 'ab', caret: 1 })
  assert.deepEqual(deleteBackward('a😀b', 1, 3), { text: 'ab', caret: 1 })
})
```

- [ ] **Step 2: 运行测试确认 RED**

Run: `node --test test/russianKeyboard.test.mjs`

Expected: FAIL，`ERR_MODULE_NOT_FOUND` 指向 `src/core/russianKeyboard.mjs`（模块尚不存在）。

- [ ] **Step 3: 实现 `src/core/russianKeyboard.mjs`**

- `RUSSIAN_KEYBOARD_ROWS` 与上表一致；`RUSSIAN_PHYSICAL_KEY_MAP` 与上表一致，可用 `Object.freeze`。
- `russianCharForCode` 用 `Object.hasOwn(RUSSIAN_PHYSICAL_KEY_MAP, code)` 判断；非映射返回 `null`；`const upper = Boolean(shiftKey) !== Boolean(capsLock)`，返回 `letter.toUpperCase()` 或 `letter`。
- `insertAtSelection`：把 `start`、`end` 夹到 `[0, text.length]` 且 `end >= start`；返回 `{ text: text.slice(0, start) + insertion + text.slice(end), caret: start + insertion.length }`。
- `deleteBackward`：有选区时删除 `[start, end)`，caret 为 `start`；折叠且 `start === 0` 时原样返回；折叠时用 `Array.from(text.slice(0, start))` 弹出最后一个 code point 再拼回 `text.slice(start)`，caret 为前缀的 UTF-16 长度。

- [ ] **Step 4: 运行测试确认 GREEN**

Run: `node --test test/russianKeyboard.test.mjs` → Expected: 6 tests pass。
Run: `pnpm test` → Expected: 全部通过（此前 86 项，加 6 项后 92 项）。

- [ ] **Step 5: 提交**

```bash
git add src/core/russianKeyboard.mjs test/russianKeyboard.test.mjs
git commit -m "feat: 新增俄语键盘核心映射" -m "协作模型: deepseek-v4.1-flash"
```

---

### Task 2: 俄语屏幕键盘页面与目录注册

**Files:**
- Create: `src/components/RussianKeyboardTools.vue`
- Modify: `src/tool-catalog.mjs:50`（在 `/keyboard` 条目后插入）
- Modify: `src/App.vue:8`（import 后）、`src/App.vue:29`（`views` 中 `/keyboard` 后）
- Test: `test/tool-catalog.test.mjs`

**Interfaces:**
- Consumes: Task 1 的 `RUSSIAN_KEYBOARD_ROWS`、`russianCharForCode`、`insertAtSelection`、`deleteBackward`；现有 `CopyResult.vue` 的 `value: string` prop。
- Produces: 默认导出的 `RussianKeyboardTools.vue`；目录项 `{ path: '/russian-keyboard', name: '俄语屏幕键盘', badge: 'RU', description: '用屏幕上的 ЙЦУКЕН 键或实体键盘输入并复制俄语文本。', keywords: '俄语 键盘 йцукен Russian keyboard 屏幕键盘 虚拟键盘' }`；`views['/russian-keyboard']`。

- [ ] **Step 1: 先改目录测试（RED）**

在 `test/tool-catalog.test.mjs` 中：
- 测试标题改为 `the directory keeps all 23 hash entrances, each in one category`。
- `expected` 数组加入 `'/russian-keyboard'`（放在 `'/keyboard'` 后）。
- 增加 `assert.equal(findTool('/russian-keyboard').group.id, 'device')`。
- 搜索测试增加 `assert.deepEqual(paths(filterTools('俄语 йцукен')), ['/russian-keyboard'])`。
- 分类测试增加 `assert.deepEqual(paths(filterTools('', 'device')), ['/ua', '/ip', '/keyboard', '/russian-keyboard', '/mouse'])`。

Run: `node --test test/tool-catalog.test.mjs`

Expected: FAIL（`toolCount` 为 22，`expected.length` 为 23）。

- [ ] **Step 2: 在 `src/tool-catalog.mjs` 注册目录项**

在 `device` 组 `/keyboard` 条目之后、`/mouse` 之前插入：

```js
      { path: '/russian-keyboard', name: '俄语屏幕键盘', badge: 'RU', description: '用屏幕上的 ЙЦУКЕН 键或实体键盘输入并复制俄语文本。', keywords: '俄语 键盘 йцукен Russian keyboard 屏幕键盘 虚拟键盘' },
```

Run: `node --test test/tool-catalog.test.mjs` → Expected: 3 tests pass。

- [ ] **Step 3: 在 `src/App.vue` 注册视图**

- `KeyboardTools` import 之后加 `import RussianKeyboardTools from './components/RussianKeyboardTools.vue'`。
- `views` 的 `'/keyboard': KeyboardTools,` 之后加 `'/russian-keyboard': RussianKeyboardTools,`。
- 不改 `privacyNote`（保持默认「浏览器内处理，不上传」）。

- [ ] **Step 4: 创建 `src/components/RussianKeyboardTools.vue`**

实现：
- `<script setup>` 引入 `nextTick, ref`、`CopyResult` 和 Task 1 的四个导出。
- 状态 `text = ref('')`、`shift = ref(false)`、`mapped = ref(false)`、`textarea = ref(null)`。
- `applyEdit(transform)`：读取 `textarea.value.selectionStart/selectionEnd`，调用 transform 得到 `{ text, caret }`，赋给 `text.value`，`await nextTick()` 后 `textarea.value.focus()` 并 `setSelectionRange(caret, caret)`。
- `insert(value)` 用 `insertAtSelection`；`backspace()` 用 `deleteBackward`；`pressLetter(letter)` 按 `shift.value` 转大写，调用 `insert`，然后 `shift.value = false`；`clear()` 清空文本、`shift.value = false`、nextTick 后聚焦并把选区设为 0；`onKeydown(event)` 在 `!mapped.value || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey` 时直接返回；否则用 `russianCharForCode(event.code, { shiftKey: event.shiftKey, capsLock: event.getModifierState?.('CapsLock') ?? false })`，为 `null` 时返回，否则 `event.preventDefault(); insert(char)`。
- 模板：
  - `<p class="intro">` 说明点击屏幕键盘或实体键盘输入，内容仅在本页处理。
  - `<section class="pane">` 中 `<label for="russian-keyboard-text">俄语文本</label>` 与 `<textarea id="russian-keyboard-text" ref="textarea" v-model="text" rows="6" spellcheck="false" placeholder="在这里输入或点击屏幕键盘…" @keydown="onKeydown">`。
  - `<label class="mapping-toggle"><input v-model="mapped" type="checkbox" /> 实体键盘按 ЙЦУКЕН 映射</label>`，下方 hint 说明关闭/开启行为及快捷键不受影响。
  - `<div class="keyboard" role="group" aria-label="俄语屏幕键盘">` 内按 `RUSSIAN_KEYBOARD_ROWS` 逐行渲染 `.keyrow` 和 `<button type="button" class="key secondary" lang="ru" @mousedown.prevent @click="pressLetter(letter)">{{ shift ? letter.toUpperCase() : letter }}</button>`。
  - 控制行：`Shift`（`:aria-pressed="shift"`，`@click="shift = !shift"`）、`空格`（插入 `' '`）、`退格`（调用 `backspace`）、`回车`（插入 `'\n'`）；都带 `@mousedown.prevent`。
  - 底部 `.actions`：`<CopyResult v-if="text" :value="text" />`、`<button type="button" class="secondary" :disabled="!text" @click="clear">清空</button>`、`<span class="hint">{{ text.length }} 个字符</span>`。
- scoped CSS：键盘按行等宽网格（`grid-template-columns: repeat(var(--cols), minmax(0, 1fr))`，行元素内联 `--cols` 或等价 flex），键帽 `min-width: 0`、窄内边距、`min-height: 2.4rem`；控制行用更宽的列；`.keyboard` 限宽并在窄屏不横向溢出；`.mapping-toggle` 用 `display:flex; align-items:center; gap:.45rem`；键盘区域与开关有上边距。

- [ ] **Step 5: 全量测试与构建**

Run: `pnpm test` → Expected: 92 tests pass。
Run: `pnpm build` → Expected: 构建成功（`dist/` 生成）。

- [ ] **Step 6: 浏览器验证**

用本地 Vite 与 headless Edge + CDP（验证脚本放仓库外临时目录，如 `../.dsh-ru-keyboard-verify/`，避免 Vite watcher 读取临时文件）打开 `http://127.0.0.1:5173/#/russian-keyboard`：
- 页面 h1 为「俄语屏幕键盘」，33 个字母按钮 + Shift/空格/退格/回车；复选框默认未选中。
- 点击 `п р и в е т` 后 textarea 为 `привет`，字符计数为 6；点击 Shift 后字母标签变大写，点 `й` 得到 `Й`，`aria-pressed` 回到 `false`。
- 通过 textarea 的 `setSelectionRange(1, 4)` 后点屏幕键 `И`，文本替换选区且 caret 落在插入字符之后；退格在选区和折叠光标下都正确。
- 选中映射复选框、聚焦 textarea：派发 `keydown` `{ code: 'KeyQ', key: 'я' }` 插入 `й`；`shiftKey: true` 插入 `Й`；`ctrlKey: true` 的 `KeyA` 事件 `defaultPrevented === false`；`isComposing: true` 的 `KeyQ` 不插入；取消映射后派发 `KeyQ` 不插入且不阻止默认。
- 切回映射后继续点击字母确认仍可输入；点击清空后 textarea 为空、清空按钮禁用、CopyResult 不显示、计数为 0；再次点字母可继续输入。
- 初始页面没有对外网络请求；`localStorage`/`sessionStorage` 为空；hash 保持 `#/russian-keyboard`。

- [ ] **Step 7: 提交**

```bash
git add src/components/RussianKeyboardTools.vue src/tool-catalog.mjs src/App.vue test/tool-catalog.test.mjs
git commit -m "feat: 新增俄语屏幕键盘页面" -m "协作模型: deepseek-v4.1-flash"
```

---

### Task 3: README 与设计/计划文档

**Files:**
- Modify: `README.md:3,16,28-29`
- Add to commit: `docs/superpowers/specs/2026-12-22-russian-keyboard-design.md`, `docs/superpowers/plans/2026-12-22-russian-keyboard.md`

- [ ] **Step 1: 更新 README**

- 第 3 行开头 `二十二个` → `二十三个`。
- 第 16 行标题 `## 二十二个工具` → `## 二十三个工具`。
- 在 `#/keyboard` 行后插入：
  `| \`#/russian-keyboard\` | 用屏幕上的 ЙЦУКЕН 字母键或实体键盘输入、编辑并复制俄语文本；实体键盘可切换为按 ЙЦУКЕН 物理键位映射，支持 Shift 与 CapsLock。内容仅在本页内存中，不上传、不保存。 |`

- [ ] **Step 2: 全量验证**

Run: `pnpm test` → Expected: 92 tests pass。
Run: `pnpm build` → Expected: 构建成功。
Run: `git diff --check` → Expected: 无输出、exit 0。

- [ ] **Step 3: 提交文档**

```bash
git add README.md docs/superpowers/specs/2026-12-22-russian-keyboard-design.md docs/superpowers/plans/2026-12-22-russian-keyboard.md
git commit -m "docs: 补充俄语屏幕键盘说明" -m "协作模型: deepseek-v4.1-flash"
```

- [ ] **Step 4: 最终确认**

Run: `git status --short --branch` → Expected: 干净的工作区，`main` 领先 origin 3 个提交（未推送）。不推送，等待用户指示。
