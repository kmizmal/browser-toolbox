<script setup>
import { computed, ref } from 'vue'
import { parseUa } from '../core/ua.mjs'

const current = globalThis.navigator?.userAgent || ''
const input = ref(current)
const result = computed(() => parseUa(input.value))
</script>

<template>
  <p class="intro">默认显示当前浏览器的 User-Agent，也可以粘贴其他 UA 在本地解析。</p>
  <section class="pane">
    <label for="ua-input">User-Agent 字符串</label>
    <textarea id="ua-input" v-model="input" rows="4" spellcheck="false" placeholder="粘贴要分析的 UA…" />
    <div class="actions">
      <button type="button" @click="input = current">使用当前浏览器 UA</button>
      <button type="button" class="secondary" @click="input = ''">清空</button>
    </div>
  </section>
  <section class="pane" aria-label="UA 解析结果">
    <h2>解析结果</h2>
    <dl v-if="input.trim()" class="ua-results">
      <div><dt>浏览器</dt><dd>{{ result.browser }}</dd></div>
      <div><dt>操作系统</dt><dd>{{ result.os }}</dd></div>
      <div><dt>设备类型</dt><dd>{{ result.device }}</dd></div>
    </dl>
    <p v-else>输入 UA 后显示结果。</p>
    <p class="hint">UA 可以伪造或简化，以上仅为字符串声明的信息。桌面模式的平板可能与电脑显示相同。</p>
  </section>
</template>

<style scoped>
.ua-results { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 1rem; }
.ua-results dt { font-size: .9em; }
.ua-results dd { margin: .35rem 0 0; font-weight: 600; overflow-wrap: anywhere; }
</style>
