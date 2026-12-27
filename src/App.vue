<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import ToolPage from './components/ToolPage.vue'
import ImageTools from './components/ImageTools.vue'
import ImageCropTools from './components/ImageCropTools.vue'
import ImageDiffTools from './components/ImageDiffTools.vue'
import CronTools from './components/CronTools.vue'
import RegexTools from './components/RegexTools.vue'
import KeyboardTools from './components/KeyboardTools.vue'
import RussianKeyboardTools from './components/RussianKeyboardTools.vue'
import MousePollingTools from './components/MousePollingTools.vue'
import UuidTools from './components/UuidTools.vue'
import TotpTools from './components/TotpTools.vue'
import RadixTools from './components/RadixTools.vue'
import UaTools from './components/UaTools.vue'
import Md5Tools from './components/Md5Tools.vue'
import ImageBase64Tools from './components/ImageBase64Tools.vue'
import AesTools from './components/AesTools.vue'
import CrcTools from './components/CrcTools.vue'
import ScreenRecordTools from './components/ScreenRecordTools.vue'
import OpenAiProbeTools from './components/OpenAiProbeTools.vue'
import IpLookupTools from './components/IpLookupTools.vue'
import PasswordTools from './components/PasswordTools.vue'
import BarcodeTools from './components/BarcodeTools.vue'
import SpotlightCard from './components/SpotlightCard.vue'
import { filterTools, findTool, toolCount, toolGroups } from './tool-catalog.mjs'
import { applyTheme, nextTheme, readStoredTheme, resolveTheme, writeStoredTheme } from './core/theme.mjs'

const views = {
  '/image': ImageTools,
  '/image-crop': ImageCropTools,
  '/image-diff': ImageDiffTools,
  '/cron': CronTools,
  '/regex': RegexTools,
  '/keyboard': KeyboardTools,
  '/russian-keyboard': RussianKeyboardTools,
  '/mouse': MousePollingTools,
  '/uuid': UuidTools,
  '/totp': TotpTools,
  '/radix': RadixTools,
  '/ua': UaTools,
  '/ip': IpLookupTools,
  '/md5': Md5Tools,
  '/image-base64': ImageBase64Tools,
  '/aes': AesTools,
  '/crc': CrcTools,
  '/screen-record': ScreenRecordTools,
  '/openai-api': OpenAiProbeTools,
  '/password': PasswordTools,
  '/barcode': BarcodeTools,
}
const heading = ref(null)
const search = ref(null)
const path = ref('/')
const query = ref('')
const groupId = ref('')
const current = computed(() => findTool(path.value))
const home = computed(() => path.value === '/')
const groups = computed(() => filterTools(query.value, groupId.value))
const visibleCount = computed(() => groups.value.reduce((sum, group) => sum + group.tools.length, 0))
const privacyNote = computed(() => {
  if (path.value === '/openai-api') return '仅在发送时直连接口'
  if (path.value === '/ip') return '仅在查询时连接 IP 服务'
  if (path.value === '/barcode') return '仅在本机生成与识别，不保存内容'
  return '浏览器内处理，不上传'
})

const storage = (() => {
  try { return window.localStorage } catch { return null }
})()
const prefersLight = window.matchMedia('(prefers-color-scheme: light)')
const storedTheme = readStoredTheme(storage)
const theme = ref(resolveTheme(storedTheme, prefersLight.matches))
const themeToggleLabel = computed(() => theme.value === 'dark' ? '切换到亮色模式' : '切换到暗色模式')
const spotlightOptions = computed(() => theme.value === 'light'
  ? { theme: 'light', spotlightColor: '#d96a2d', intensity: 0.58, borderGlow: 0.9 }
  : { theme: 'dark', spotlightColor: '#8fc8ff', intensity: 0.2, borderGlow: 0.7 })
let followsSystem = storedTheme === null

applyTheme(theme.value)

function setTheme(value) {
  theme.value = value
  applyTheme(value)
}

function toggleTheme() {
  followsSystem = false
  setTheme(nextTheme(theme.value))
  writeStoredTheme(storage, theme.value)
}

function onSystemThemeChange(event) {
  if (followsSystem) setTheme(event.matches ? 'light' : 'dark')
}

function resetSearch(resetGroup = false) {
  query.value = ''
  if (resetGroup) groupId.value = ''
  search.value?.focus()
}

let revision = 0
async function syncRoute(focus = true) {
  const request = ++revision
  path.value = window.location.hash.slice(1) || '/'
  const title = current.value?.tool.name ?? (home.value ? '' : '找不到工具')
  document.title = title ? title + ' | 浏览器小工具' : '浏览器小工具'
  if (focus) {
    await nextTick()
    if (request === revision && heading.value) {
      window.scrollTo(0, 0)
      heading.value.focus({ preventScroll: true })
    }
  }
}

const onHash = () => syncRoute()
onMounted(() => {
  syncRoute(false)
  window.addEventListener('hashchange', onHash)
  prefersLight.addEventListener('change', onSystemThemeChange)
})
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', onHash)
  prefersLight.removeEventListener('change', onSystemThemeChange)
})
</script>

<template>
  <div class="layout">
    <div class="backdrop" aria-hidden="true">
      <span class="aurora aurora-cyan"></span>
      <span class="aurora aurora-violet"></span>
      <span class="aurora aurora-mint"></span>
    </div>

    <header class="masthead">
      <a href="#/" class="brand">
        <svg class="brand-mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="currentColor" />
          <path d="M9 10h6v5H9zm8 0h6v5h-6zM9 17h6v5H9zm8 0h6v5h-6z" fill="#fff" />
        </svg>
        <span>浏览器小工具</span>
      </a>
      <div class="masthead-tools">
        <span class="local"><span aria-hidden="true"></span> {{ privacyNote }}</span>
        <button
          class="theme-toggle"
          type="button"
          :aria-label="themeToggleLabel"
          :title="themeToggleLabel"
          @click="toggleTheme"
        >
          <svg v-if="theme === 'dark'" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.7" />
            <path d="M12 2v2.3M12 19.7V22M4.93 4.93l1.63 1.63M17.44 17.44l1.63 1.63M2 12h2.3M19.7 12H22M4.93 19.07l1.63-1.63M17.44 6.56l1.63-1.63" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.7" />
          </svg>
          <svg v-else viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
          </svg>
        </button>
      </div>
    </header>

    <main v-if="home" class="directory">
      <div class="directory-head">
        <div class="hero-copy">
          <p class="hero-eyebrow"><span class="eyebrow-dot" aria-hidden="true"></span> {{ toolCount }} 个本地工具 · {{ toolGroups.length }} 个分类</p>
          <h1 ref="heading" tabindex="-1" class="hero-title" aria-label="工具目录">
            <span v-for="(char, index) in '工具目录'" :key="index" class="title-char" aria-hidden="true" :style="{ '--char-index': index }">{{ char }}</span>
          </h1>
          <p class="hero-lead">把浏览器变成顺手的工具台。<span>无需安装，搜索即用；数据优先留在本机。</span></p>
        </div>
        <div class="tool-search" role="search" aria-label="搜索工具">
          <label for="tool-search">搜索工具</label>
          <div class="search-box">
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7" />
              <path d="m15 15 4 4" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.7" />
            </svg>
            <input id="tool-search" ref="search" v-model="query" type="search" autocomplete="off" placeholder="JSON、图片、邮箱…" />
            <button v-if="query" class="search-clear" type="button" aria-label="清空搜索" @click="resetSearch()">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div class="directory-controls">
        <div class="filters" role="group" aria-label="筛选工具分类">
          <button class="filter" type="button" :aria-pressed="groupId === ''" @click="groupId = ''">全部</button>
          <button v-for="group in toolGroups" :key="group.id" class="filter" type="button" :aria-pressed="groupId === group.id" @click="groupId = group.id">{{ group.label }}</button>
        </div>
        <p class="directory-count" role="status">{{ visibleCount === toolCount ? toolCount + ' 个工具' : visibleCount + ' / ' + toolCount + ' 个工具' }}</p>
      </div>

      <section v-for="group in groups" :key="group.id" class="tool-group" :aria-labelledby="'group-' + group.id">
        <div class="group-heading">
          <h2 :id="'group-' + group.id">{{ group.label }}</h2>
          <span class="group-count" :aria-label="group.tools.length + ' 个工具'">{{ group.tools.length }}</span>
        </div>
        <ul class="tool-grid">
          <li v-for="tool in group.tools" :key="tool.path">
            <SpotlightCard
              class="tool-card-shell"
              v-bind="spotlightOptions"
              :spotlight-size="280"
              :proximity="70"
            >
              <a :href="'#' + tool.path" class="tool-card">
                <span class="tool-badge" aria-hidden="true">{{ tool.badge }}</span>
                <span class="card-copy">
                  <strong>{{ tool.name }}</strong>
                  <span>{{ tool.description }}</span>
                </span>
                <svg class="card-arrow" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                  <path d="m8 5 5 5-5 5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
                </svg>
              </a>
            </SpotlightCard>
          </li>
        </ul>
      </section>

      <div v-if="!visibleCount" class="pane directory-empty">
        <h2>没有匹配的工具</h2>
        <p>换个关键词，或查看全部分类。</p>
        <button type="button" class="secondary" @click="resetSearch(true)">清除筛选</button>
      </div>
    </main>

    <main v-else class="tool-main">
      <header class="tool-header">
        <nav class="tool-crumb" aria-label="当前位置">
          <a href="#/">
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
              <path d="m9 5-5 5 5 5M4 10h12" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" />
            </svg>
            返回首页
          </a>
          <span v-if="current" class="crumb-group">{{ current.group.label }}</span>
        </nav>
        <div class="tool-title">
          <h1 ref="heading" tabindex="-1">{{ current?.tool.name ?? '找不到这个工具' }}</h1>
          <span v-if="current" class="tool-badge" aria-hidden="true">{{ current.tool.badge }}</span>
        </div>
      </header>

      <div v-if="current" class="tool-workspace" :key="path">
        <component v-if="views[path]" :is="views[path]" />
        <ToolPage v-else :tool="current.tool" />
      </div>
      <p v-else class="pane">这个链接没有对应的工具。可以从首页选择其他工具。</p>
    </main>
  </div>
</template>
