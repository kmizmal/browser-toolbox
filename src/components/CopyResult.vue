<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({ value: { type: String, required: true } })
const status = ref('')
let ticket = 0

watch(() => props.value, () => { ++ticket; status.value = '' })
onBeforeUnmount(() => { ++ticket })

async function copy() {
  const request = ++ticket
  const value = props.value
  status.value = ''
  try {
    if (!window.isSecureContext || !navigator.clipboard?.writeText) throw Error()
    await navigator.clipboard.writeText(value)
    if (request === ticket) status.value = '已复制。'
  } catch {
    if (request === ticket) status.value = '无法自动复制，请选中结果手动复制。'
  }
}
</script>

<template>
  <div class="copy">
    <button class="secondary" type="button" @click="copy">复制结果</button>
    <span role="status">{{ status }}</span>
  </div>
</template>
