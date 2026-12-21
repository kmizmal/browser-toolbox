<script setup>
const emit = defineEmits(['example'])
const lessons = [
  { title: '按文字找', pattern: 'cat', flags: 'gi', text: 'Cat、cat 和 dog', tip: 'cat 按原文匹配。i 忽略大小写，g 找出所有匹配，所以 Cat 和 cat 都会命中。' },
  { title: '找连续数字', pattern: '[0-9]+', flags: 'g', text: 'A12 B305', tip: '[0-9] 匹配一位数字，+ 表示前一项出现一次或更多次。这里会分别找到 12 和 305。' },
  { title: '逐行提取订单号', pattern: '^订单：([A-Z]+)-([0-9]+)$', flags: 'gm', text: '订单：AB-120\n备注：待处理\n订单：CD-7', tip: 'm 让 ^ 和 $ 匹配每行开头和结尾。只有完整订单行会命中；括号分组把第一行的 AB 和 120 分别取出。' },
  { title: '校验中国大陆手机号', pattern: '^1[3-9][0-9]{9}$', flags: '', text: '13900000000', tip: '检查是否为 11 位数字：以 1 开头，第二位为 3 到 9。13900000000 可以通过；试着少输一位（1390000000），就不会匹配。仅校验格式，不验证号码是否存在。' },
  { title: '校验常见邮箱格式', pattern: '^[A-Za-z0-9_%+-]+(?:[.][A-Za-z0-9_%+-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:[.][A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*[.][A-Za-z]{2,}$', flags: '', text: 'demo+tag@example.com', tip: '检查常见的「用户名@域名」写法。demo+tag@example.com 可以通过；去掉域名后缀（demo+tag@example）则不会匹配。仅校验常见格式，不验证邮箱是否存在。' },
]
function load({ pattern, flags, text }) {
  emit('example', { pattern, flags, text })
}
</script>

<template>
  <section class="pane regex-guide" aria-labelledby="regex-guide-heading">
    <h2 id="regex-guide-heading">正则入门</h2>
    <p>从下面的例子开始。点击「试用」会替换上方的表达式、标记和测试文本。</p>
    <ol>
      <li v-for="lesson in lessons" :key="lesson.title">
        <h3>{{ lesson.title }}</h3>
        <code>/{{ lesson.pattern }}/{{ lesson.flags }}</code>
        <p>{{ lesson.tip }}</p>
        <button type="button" class="secondary" :aria-label="'试用：' + lesson.title" @click="load(lesson)">试用：{{ lesson.title }}</button>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.regex-guide { margin-top: 1.5rem; }
.regex-guide ol { padding-inline-start: 1.6rem; }
.regex-guide li + li { margin-top: 1.25rem; }
.regex-guide h3 { margin: 0 0 .4rem; font-size: 1rem; }
.regex-guide code { overflow-wrap: anywhere; }
.regex-guide li p { margin: .4rem 0 .6rem; }
</style>