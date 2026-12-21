import test from 'node:test'
import assert from 'node:assert/strict'
import { RATIOS, dragRect, move, resize, renderCrop } from '../src/core/imageCrop.mjs'

const bounds = { width:80,height:60 }
test('reverse drag selects pixels and respects bounds', () => {
  assert.deepEqual(dragRect({x:80,y:60},{x:12,y:9},bounds,null),{x:12,y:9,width:68,height:51})
})
test('ratio stays exact at the far edge and when editing width', () => {
  const ratio = RATIOS['16:9']
  assert.deepEqual(dragRect({x:80,y:60},{x:10,y:15},bounds,ratio),{x:16,y:24,width:64,height:36})
  assert.deepEqual(resize(60,40,90,30,bounds,ratio,'width'),{x:60,y:40,width:16,height:9})
  assert.deepEqual(resize(0,0,45,20,bounds,RATIOS['4:3'],'width'),{x:0,y:0,width:44,height:33})
})
test('move preserves crop size; resize is at least one pixel', () => {
  assert.deepEqual(move({width:45,height:20},120,-4,bounds),{x:35,y:0,width:45,height:20})
  assert.deepEqual(resize(79,59,0,0,bounds),{x:79,y:59,width:1,height:1})
})
test('draws exact source pixels at native size, preview alone scales', () => {
  let args
  const canvas = { getContext: () => ({drawImage: (...values) => args=values}) }
  const rect = {x:2,y:5,width:40,height:30}
  renderCrop(canvas,bounds,rect)
  assert.deepEqual(args,[bounds,2,5,40,30,0,0,40,30])
  renderCrop(canvas,bounds,rect,20)
  assert.deepEqual(args,[bounds,2,5,40,30,0,0,20,15])
})
