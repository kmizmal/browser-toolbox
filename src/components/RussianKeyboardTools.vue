<script setup>
import { nextTick, ref } from 'vue'
import CopyResult from './CopyResult.vue'
import {
  RUSSIAN_KEYBOARD_ROWS,
  deleteBackward,
  insertAtSelection,
  russianCharForCode,
} from '../core/russianKeyboard.mjs'

const text = ref('')
const shift = ref(false)
const mapped = ref(false)
const textarea = ref(null)

async function applyEdit(transform) {
  const el = textarea.value
  if (!el) return
  const start = el.selectionStart ?? text.value.length
  const end = el.selectionEnd ?? start
  const next = transform(text.value, start, end)
  text.value = next.text
  await nextTick()
  const target = textarea.value
  if (!target) return
  target.focus()
  target.setSelectionRange(next.caret, next.caret)
}

function insert(value) {
  return applyEdit((current, start, end) => insertAtSelection(current, start, end, value))
}

function backspace() {
  return applyEdit(deleteBackward)
}

function pressLetter(letter) {
  const value = shift.value ? letter.toUpperCase() : letter
  shift.value = false
  return insert(value)
}

async function clear() {
  text.value = ''
  shift.value = false
  await nextTick()
  textarea.value?.focus()
  textarea.value?.setSelectionRange(0, 0)
}

function onKeydown(event) {
  if (!mapped.value || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return
  const letter = russianCharForCode(event.code, {
    shiftKey: event.shiftKey,
    capsLock: event.getModifierState?.('CapsLock') ?? false,
  })
  if (letter === null) return
  event.preventDefault()
  insert(letter)
}
</script>

<template>
  <p class="intro">用鼠标点击屏幕上的 ЙЦУКЕН 键，或直接使用实体键盘输入俄语文本。文本只保留在本页内存中，不上传、不保存。</p>

  <section class="pane">
    <label for="russian-keyboard-text">俄语文本</label>
    <textarea
      id="russian-keyboard-text"
      ref="textarea"
      v-model="text"
      rows="6"
      spellcheck="false"
      autocomplete="off"
      placeholder="在这里输入或点击屏幕键盘…"
      @keydown="onKeydown"
    ></textarea>

    <label class="mapping-toggle">
      <input v-model="mapped" type="checkbox" />
      <span>实体键盘按 ЙЦУКЕН 映射</span>
    </label>
    <p class="hint mapping-hint">关闭时，实体键盘按系统当前布局原生输入。开启后，用物理键位输入 ЙЦУКЕН；Ctrl、Meta 或 Alt 快捷键不受影响。</p>

    <div class="keyboard" role="group" aria-label="俄语屏幕键盘">
      <div
        v-for="(row, rowIndex) in RUSSIAN_KEYBOARD_ROWS"
        :key="rowIndex"
        class="keyrow"
        :style="{ '--cols': row.length }"
      >
        <button
          v-for="letter in row"
          :key="letter"
          type="button"
          class="key secondary"
          lang="ru"
          @mousedown.prevent
          @click="pressLetter(letter)"
        >{{ shift ? letter.toUpperCase() : letter }}</button>
      </div>

      <div class="keyrow controlrow" role="group" aria-label="编辑键">
        <button type="button" class="key secondary" :aria-pressed="shift" @mousedown.prevent @click="shift = !shift">Shift</button>
        <button type="button" class="key secondary" @mousedown.prevent @click="insert(' ')">空格</button>
        <button type="button" class="key secondary" @mousedown.prevent @click="backspace">退格</button>
        <button type="button" class="key secondary" @mousedown.prevent @click="insert('\n')">回车</button>
      </div>
    </div>

    <div class="actions">
      <CopyResult v-if="text" :value="text" />
      <button type="button" class="secondary" :disabled="!text" @click="clear">清空</button>
      <span class="hint">{{ text.length }} 个字符</span>
    </div>
  </section>
</template>

<style scoped>
.mapping-toggle {
  display: flex;
  align-items: center;
  gap: .45rem;
  margin-top: .9rem;
  font-weight: 600;
  cursor: pointer;
}

.mapping-toggle input { margin: 0; }
.mapping-hint { margin: .3rem 0 0; }

.keyboard {
  display: grid;
  gap: .3rem;
  width: 100%;
  margin-top: 1rem;
}

.keyrow {
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  gap: .28rem;
}

.controlrow {
  grid-template-columns: 1.25fr 2.2fr 1.25fr 1.25fr;
  margin-top: .12rem;
}

.key {
  min-width: 0;
  min-height: 2.4rem;
  padding: .24rem .08rem;
  font-size: .98rem;
  line-height: 1.2;
}

.controlrow .key {
  padding-inline: .2rem;
  font-size: .84rem;
}

@media (max-width: 36rem) {
  .keyboard { gap: .22rem; }
  .keyrow { gap: .18rem; }
  .key { padding-inline: 0; font-size: .82rem; }
  .controlrow .key { padding-inline: .1rem; font-size: .78rem; }
}
</style>
