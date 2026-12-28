import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolveObjectURL } from 'node:buffer'
import { createRenderer, nextTick } from 'vue'
import { compileScript, parse } from 'vue/compiler-sfc'

// Compile the real form in memory. In place of browser PNG encoding, put the
// arguments received by the encoder in the downloadable Blob.
const source = new URL('../src/components/BarcodeTools.vue', import.meta.url)
const { descriptor } = parse(await readFile(source, 'utf8'))
const { content } = compileScript(descriptor, { id: 'barcode', inlineTemplate: true })
const moduleUrl = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
const imports = {
  vue: import.meta.resolve('vue'),
  './CopyResult.vue': moduleUrl('export default {}'),
  '../core/barcode.mjs': moduleUrl(`
    export * from '${new URL('../core/barcode.mjs', source)}'
    export function generateCode(...args) { return new Blob([JSON.stringify(args)]) }
  `),
}
const { default: Page } = await import(moduleUrl(content.replace(/from ['"]([^'"]+)['"]/g,
  (_, path) => `from '${imports[path] ?? new URL(path, source)}'`)))

function flatten(node) {
  return Array.isArray(node.children) ? [node, ...node.children.flatMap(flatten)] : [node]
}

function mount(t) {
  // Collect VNodes before DOM patching, so v-model and submit handlers can run in Node.
  globalThis.document = new EventTarget()
  let nodes
  const host = createRenderer({
    createComment: () => ({}), insert() {}, remove() {},
    parentNode: () => null, nextSibling: () => null,
  })
  const app = host.createApp({
    setup(props, context) {
      const render = Page.setup(props, context)
      return () => { nodes = flatten(render({}, [])); return null }
    },
  })
  t.after(() => { app.unmount(); delete globalThis.document })
  app.mount({})
  const find = type => nodes.find(node => node.type === type)
  const field = name => nodes.find(node => node.props?.name === name)
  const submit = () => find('form').props.onSubmit({ preventDefault() {} })
  async function change(name, value) {
    const node = field(name)
    assert.ok(node, `missing field: ${name}`)
    node.props['onUpdate:modelValue'](value)
    node.props.onChange?.()
    await nextTick()
  }
  const button = type => flatten(find('form')).find(node => node.type === 'button' && node.props?.type === type)
  async function download() {
    assert.ok(!button('submit').props.disabled)
    await submit()
    const link = find('a')
    assert.ok(link?.props.download)
    assert.equal(link.props.href, find('img')?.props.src)
    return JSON.parse(await resolveObjectURL(link.props.href).text())
  }
  return { field, find, button, submit, change, download, byRole: role => nodes.find(node => node.props?.role === role) }
}

const defaults = { size: 512, ecLevel: 'M', margin: 4, foreground: '#000000', background: '#ffffff' }

test('二维码默认内容为站点的 HTTPS 根地址，首次生成使用默认参数', async t => {
  const config = await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8')
  const { routes } = JSON.parse(config.replace(/,\s*([}\]])/g, '$1'))
  const url = `https://${routes[0].pattern.replace(/\*$/, '')}`
  assert.equal(new URL(url).origin + '/', url)
  const page = mount(t)
  assert.equal(page.find('textarea').dirs[0].value, url)
  assert.deepEqual(await page.download(), ['QRCode', url, defaults])
})

test('修改任一选项撤销预览和下载，恢复默认不改文本，也会取消正在生成的结果', async t => {
  const page = mount(t)
  const text = '保留这段文字\n和下一行'
  await page.change('text', text)
  const options = { size: 733, ecLevel: 'H', margin: 9, foreground: '#113355', background: '#ffffdd' }
  for (const [name, value] of Object.entries(options)) {
    await page.download()
    await page.change(name, value)
    assert.ok(!page.find('a') && !page.find('img'), name)
  }
  assert.deepEqual(await page.download(), ['QRCode', text, options])
  const reset = () => page.button('button').props.onClick()
  reset()
  await nextTick()
  assert.ok(!page.find('a') && !page.find('img'))
  assert.deepEqual(await page.download(), ['QRCode', text, defaults])
  const pending = page.submit()
  reset()
  await pending
  await nextTick()
  assert.ok(!page.find('a') && !page.find('img'))
  const next = page.submit()
  await page.change('margin', 12)
  await next
  await nextTick()
  assert.ok(!page.find('a') && !page.find('img'))
})

test('近色提醒但可生成，同色阻止提交', async t => {
  const page = mount(t)
  await page.change('foreground', '#eeeeee')
  assert.match(page.byRole('status').children, /对比度/)
  assert.equal((await page.download())[2].foreground, '#eeeeee')
  await page.change('foreground', '#FFFFFF')
  assert.match(page.byRole('alert').children, /相同/)
  assert.ok(page.button('submit').props.disabled)
  await page.submit()
  assert.ok(!page.find('a'))
  await page.change('format', 'Code128')
  assert.ok(!page.byRole('alert') && !page.button('submit').props.disabled)
})

test('输入法开始组词时即撤销下载和在途生成，无需等到选字提交', async t => {
  const page = mount(t)
  const startComposition = () => page.field('text').props.onCompositionstart?.({ type: 'compositionstart' })
  await page.download()
  const url = page.find('a').props.href
  startComposition()
  await nextTick()
  assert.ok(!page.find('a') && !page.find('img'))
  assert.equal(resolveObjectURL(url), undefined)

  const pending = page.submit()
  startComposition()
  await pending
  await nextTick()
  assert.ok(!page.find('a') && !page.find('img'))
})

test('文本和码制变更撤销旧预览，条码不显示也不接收二维码选项', async t => {
  const page = mount(t)
  await page.download()
  await page.change('text', 'ABC')
  assert.ok(!page.find('a') && !page.find('img'))
  await page.download()
  await page.change('format', 'Code128')
  assert.ok(!page.find('a') && !page.find('img'))
  for (const name of Object.keys(defaults)) assert.equal(page.field(name), undefined)
  await page.change('text', 'SKU-123')
  assert.deepEqual(await page.download(), ['Code128', 'SKU-123'])
})
