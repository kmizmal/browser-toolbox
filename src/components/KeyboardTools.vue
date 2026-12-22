<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'

const zone = ref(null)
const active = ref(false)
const latest = ref(null)
const locations = ['普通键区', '左侧', '右侧', '数字小键盘']
const pressed = ref(new Set())
const tested = ref(new Set())
const keyboard = [
  'Escape F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12',
  'Backquote Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal Backspace',
  'Tab KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight Backslash',
  'CapsLock KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote Enter',
  'ShiftLeft KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash ShiftRight',
  'ControlLeft MetaLeft AltLeft Space AltRight MetaRight ContextMenu ControlRight',
  'Insert Delete Home End PageUp PageDown ArrowLeft ArrowUp ArrowDown ArrowRight',
  'NumLock NumpadDivide NumpadMultiply NumpadSubtract NumpadAdd Numpad7 Numpad8 Numpad9 Numpad4 Numpad5 Numpad6 Numpad1 Numpad2 Numpad3 Numpad0 NumpadDecimal NumpadEnter',
].map((row) => row.split(' '))
const known = new Set(keyboard.flat())
const extra = computed(() => [...tested.value].filter((code) => !known.has(code)))
const labels = {
  Escape: 'Esc', Backquote: '~', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl', ShiftLeft: '左 Shift', ShiftRight: '右 Shift',
  AltLeft: '左 Alt', AltRight: '右 Alt', MetaLeft: '左 Win / ⌘', MetaRight: '右 Win / ⌘',
  NumpadDivide: '小键盘 /', NumpadMultiply: '小键盘 *', NumpadSubtract: '小键盘 -',
  NumpadAdd: '小键盘 +', NumpadDecimal: '小键盘 .', NumpadEnter: '小键盘 Enter',
  Space: '空格', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
}
const label = (code) => labels[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad(?=[0-9])/, '小键盘 ')
const state = (code) => pressed.value.has(code) ? '按下' : tested.value.has(code) ? '已测' : '未测'
function down(event) {
  if (event.isComposing) return
  const { key, code, location, keyCode } = event
  latest.value = { key, code, location, keyCode }
  if (!code || code === 'Unidentified') return
  pressed.value.add(code)
  tested.value.add(code)
  // Keep normal Tab navigation and never suppress modifier shortcuts.
  if (!event.ctrlKey && !event.metaKey && !event.altKey && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'].includes(code)) event.preventDefault()
}
function up({ code }) { pressed.value.delete(code) }
function clearPressed() { pressed.value.clear() }
function deactivate() { active.value = false; clearPressed() }
function clear() { clearPressed(); tested.value.clear(); latest.value = null }
onMounted(() => window.addEventListener('blur', deactivate))
onBeforeUnmount(() => window.removeEventListener('blur', deactivate))
</script>

<template>
  <section class="pane" aria-labelledby="keyboard-title">
    <h2 id="keyboard-title">测试键盘</h2>
    <p id="keyboard-help">点击测试区，再按任意键或同时按多个键。只在测试区有焦点时检测，键码只显示最近一次按键，不保存或上传。请勿在这里输入密码。Tab 可以离开测试区；系统或浏览器拦截的快捷键可能无法检测。</p>
    <button type="button" class="secondary" @click="clear">清空测试记录</button>
    <div
      ref="zone" class="keyboard-zone" tabindex="0" role="region" aria-label="键盘测试区" aria-describedby="keyboard-help"
      @focus="active = true" @blur="deactivate" @pointerdown="zone.focus()"
      @keydown="active = true; down($event)" @keyup="up"
    >
      <div class="keyboard-summary">
        <strong>{{ active ? '正在检测' : '点击这里开始检测' }}</strong>
        <span>当前按下 {{ pressed.size }} 个 · 已测 {{ tested.size }} 个</span>
      </div>
      <ul v-for="(row, index) in [...keyboard, extra].filter(row => row.length)" :key="index" class="keyboard-row" :aria-label="'第 ' + (index + 1) + ' 组按键'">
        <li
          v-for="code in row" :key="code" class="keyboard-key"
          :class="{ pressed: pressed.has(code), tested: tested.has(code) }" :aria-label="label(code) + '：' + state(code)"
          :title="code + '：' + state(code)"
        >{{ label(code) }}</li>
      </ul>
      <p class="keyboard-legend">深蓝色：当前按下 · 浅蓝色：已测 · 白色：未测</p>
    </div>
    <div class="keyboard-details">
      <h3>最近一次按键</h3>
      <dl v-if="latest" class="stats">
        <div><dt><code>key</code></dt><dd><code>{{ latest.key === ' ' ? '空格（U+0020）' : latest.key || '未提供' }}</code></dd></div>
        <div><dt><code>code</code></dt><dd><code>{{ latest.code || '未提供' }}</code></dd></div>
        <div><dt><code>location</code></dt><dd>{{ latest.location }} · {{ locations[latest.location] ?? '其他' }}</dd></div>
        <div><dt><code>keyCode</code>（已过时）</dt><dd>{{ latest.keyCode ?? '未提供' }}</dd></div>
      </dl>
      <p v-else>在测试区按一个键，即可查询它的键码。</p>
      <p class="hint"><code>key</code> 受键盘布局和修饰键影响，<code>code</code> 通常对应物理键位置。开发时优先使用这两项，<code>keyCode</code> 仅供旧代码参考。</p>
    </div>
  </section>
</template>

<style scoped>
.keyboard-zone { margin-top: .75rem; border: 1px solid var(--line); border-radius: .7rem; padding: .8rem; background: var(--surface-soft); }
.keyboard-zone:focus { outline: 2px solid var(--focus); outline-offset: 2px; }
.keyboard-summary { display: flex; flex-wrap: wrap; gap: .25rem 1rem; margin-bottom: .75rem; }
.keyboard-row { display: flex; flex-wrap: wrap; gap: .3rem; padding: 0; margin: .3rem 0; list-style: none; }
.keyboard-key { background: rgba(146, 175, 230, .1); border: 1px solid var(--control-line); border-radius: .4rem; padding: .25rem .4rem; min-width: 2rem; text-align: center; overflow-wrap: anywhere; }
.keyboard-key.tested { background: var(--accent-soft); border-color: var(--accent-line); }
.keyboard-key.pressed { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
.keyboard-details dd { overflow-wrap: anywhere; font-size: 1rem; }
.keyboard-legend { margin-bottom: 0; font-size: .9rem; }
</style>
