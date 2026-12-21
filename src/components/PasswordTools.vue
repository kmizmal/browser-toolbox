<script setup>
import { ref, watch } from 'vue'
import CopyResult from './CopyResult.vue'
import { generatePasswords, MAX_PASSWORD_COUNT, MAX_PASSWORD_LENGTH } from '../core/password.mjs'

const length = ref(20), count = ref(1)
const groups = ref({ lower:true, upper:true, digits:true, symbols:true, minDigits:1, minSymbols:1, avoidAmbiguous:false })
const result = ref(''), error = ref('')
function stepCount(delta) {
  const value = Number(count.value)
  const next = Number.isFinite(value) && count.value !== '' ? Math.trunc(value) + delta : 1
  count.value = Math.max(1, Math.min(MAX_PASSWORD_COUNT, next))
}
function run() {
  result.value = ''; error.value = ''
  try { result.value = generatePasswords(count.value, length.value, groups.value).join('\n') }
  catch (e) { error.value = e.message }
}
watch([length, count, groups], () => { result.value = ''; error.value = '' }, { deep:true, flush:'sync' })
</script>

<template>
  <p class="intro">使用浏览器安全随机数生成密码。每种启用的字符至少出现一次，不联网、不保存，也不会自动复制。</p>
  <section class="pane">
    <form @submit.prevent="run" autocomplete="off">
      <div class="minimums top-fields">
        <label for="password-length">密码长度
          <input id="password-length" v-model.number="length" type="number" min="1" :max="MAX_PASSWORD_LENGTH" step="1" required>
        </label>
        <div>
          <label for="password-count">生成数量</label>
          <div class="count-stepper">
            <button type="button" class="secondary" aria-label="减少生成数量" :disabled="count === 1" @click="stepCount(-1)">−</button>
            <input id="password-count" v-model.number="count" type="number" min="1" :max="MAX_PASSWORD_COUNT" step="1" required>
            <button type="button" class="secondary" aria-label="增加生成数量" :disabled="count === MAX_PASSWORD_COUNT" @click="stepCount(1)">＋</button>
          </div>
        </div>
      </div>
      <fieldset>
        <legend>包含</legend>
        <div class="groups">
          <label><input v-model="groups.upper" type="checkbox" aria-label="A-Z 大写字母"> A-Z</label>
          <label><input v-model="groups.lower" type="checkbox" aria-label="a-z 小写字母"> a-z</label>
          <label><input v-model="groups.digits" type="checkbox" aria-label="0-9 数字"> 0-9</label>
          <label><input v-model="groups.symbols" type="checkbox" aria-label="特殊字符"> !@#$%^&amp;*</label>
        </div>
      </fieldset>
      <div class="minimums">
        <label for="password-min-digits">数字最少个数
          <input id="password-min-digits" v-model.number="groups.minDigits" type="number" min="1" :max="MAX_PASSWORD_LENGTH" step="1" :disabled="!groups.digits" required>
        </label>
        <label for="password-min-symbols">特殊字符最少个数
          <input id="password-min-symbols" v-model.number="groups.minSymbols" type="number" min="1" :max="MAX_PASSWORD_LENGTH" step="1" :disabled="!groups.symbols" required>
        </label>
      </div>
      <label class="avoid"><input v-model="groups.avoidAmbiguous" type="checkbox"> 避免易混淆的字符</label>
      <span class="hint">可排除 0、O、1、l、I。</span>
      <div class="actions"><button type="submit">{{ result ? '重新生成' : '生成密码' }}</button></div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
  </section>
  <section v-if="result" class="pane result">
    <label for="password-result">生成结果{{ count > 1 ? '（每行一条）' : '' }}</label>
    <textarea id="password-result" :value="result" :rows="Math.min(10, Math.max(2, count))" wrap="off" readonly spellcheck="false"></textarea>
    <CopyResult :value="result" />
  </section>
</template>

<style scoped>
.result { margin-top:1rem }
fieldset { border:0; margin:.8rem 0 0; padding:0 }
fieldset legend { margin-bottom:.45rem; font-weight:600 }
.groups { display:flex; flex-wrap:wrap; gap:.45rem .95rem }
.groups label { display:flex; align-items:center; gap:.3rem; margin:0 }
.groups input, .avoid input { width:auto }
.minimums { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:.65rem; max-width:32rem; margin:.85rem 0 }
.minimums input { display:block; width:100%; min-width:0; box-sizing:border-box }
.avoid { display:flex; align-items:center; gap:.3rem }
.top-fields { margin-top:0 }
.count-stepper { display:grid; grid-template-columns:auto minmax(0, 1fr) auto; gap:.3rem; align-items:stretch }
.count-stepper button { min-width:2.25rem; padding:.25rem .4rem; font-size:1.05rem }
.count-stepper button:disabled { opacity:.45; cursor:not-allowed }
#password-count { text-align:center; appearance:textfield }
#password-count::-webkit-inner-spin-button, #password-count::-webkit-outer-spin-button { appearance:none; margin:0 }
@media (max-width:440px) { .top-fields { grid-template-columns:1fr } }
#password-result { display:block; width:100%; min-width:0; box-sizing:border-box; font-family:monospace }
</style>
