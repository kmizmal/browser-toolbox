import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterTools, findTool, toolCount, toolGroups } from '../src/tool-catalog.mjs'

const paths = (groups) => groups.flatMap(({ tools }) => tools.map(({ path }) => path))

test('the directory keeps all 25 hash entrances, each in one category', () => {
  const expected = [
    '/barcode',
    '/json', '/encoding', '/timestamp', '/text', '/image', '/image-crop', '/image-diff', '/cron', '/regex', '/keyboard', '/russian-keyboard', '/mouse',
    '/uuid', '/totp', '/radix', '/ua', '/ip', '/md5', '/image-base64', '/aes', '/crc', '/screen-record', '/openai-api', '/password',
  ]
  assert.equal(toolCount, expected.length)
  assert.deepEqual(paths(toolGroups).sort(), expected.sort())
  assert.equal(findTool('/screen-record').group.id, 'media')
  assert.equal(findTool('/image-diff').group.id, 'media')
  assert.equal(findTool('/openai-api').group.id, 'development')
  assert.equal(findTool('/ip').group.id, 'device')
  assert.equal(findTool('/russian-keyboard').group.id, 'device')
  assert.equal(findTool('/unknown'), undefined)
})

test('directory search combines localized names, aliases and type labels', () => {
  assert.deepEqual(paths(filterTools('  ｊｓｏｎ  ')), ['/json'])
  assert.deepEqual(paths(filterTools('图片 base64')), ['/image-base64'])
  assert.deepEqual(paths(filterTools('手机号 邮箱')), ['/regex'])
  assert.deepEqual(paths(filterTools('毫秒')), ['/timestamp'])
  assert.deepEqual(paths(filterTools('出口 ip')), ['/ip'])
  assert.deepEqual(paths(filterTools('俄语 йцукен')), ['/russian-keyboard'])
  assert.deepEqual(paths(filterTools('找不同')), ['/image-diff'])
  assert.deepEqual(paths(filterTools('切分图')), ['/image-diff'])
})

test('category and search combine without empty groups; reset returns every tool', () => {
  assert.equal(findTool('/barcode').group.id, 'media')
  for (const query of ['二维码', '条形码', '扫码', 'QR Code', 'barcode', '摄像头', 'EAN-13']) {
    assert.deepEqual(paths(filterTools(query, 'media')), ['/barcode'])
  }
  assert.deepEqual(paths(filterTools('  ', 'media')), ['/image', '/image-crop', '/image-diff', '/image-base64', '/barcode', '/screen-record'])
  assert.deepEqual(paths(filterTools('', 'device')), ['/ua', '/ip', '/keyboard', '/russian-keyboard', '/mouse'])
  assert.deepEqual(paths(filterTools('base64', 'media')), ['/image-base64'])
  assert.deepEqual(filterTools('json', 'media'), [])
  assert.deepEqual(filterTools('no matches'), [])
  assert.equal(paths(filterTools('')).length, toolCount)
})
