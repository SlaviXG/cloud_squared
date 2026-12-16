import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { preparePlayback } from '../frontend/playback.js'

const fixture = id => JSON.parse(readFileSync(new URL('../contracts/fixtures/'+id+'.result.json',import.meta.url)))

for (const suffix of ['.forward','']) {
  test('Timeline follows actual UTC stamps even with partial trajectories '+suffix,()=>{
    const pair = [fixture('850'+suffix),fixture('700'+suffix)]
    const a = pair[0].trajectories[0]
    a.points = []
    a.status = 'missing_wind'
    const b = pair[1].trajectories[1]
    b.points = b.points.slice(0,4)
    b.status = 'out_of_domain'
    const result = preparePlayback(pair)
    assert.equal(result.last,288)
    assert.equal(result.nearest(60),6)
    assert.equal(result.minutes.at(-1),48*60)
    assert.match(result.source,/2 stopped/)
    for(const run of pair)for (const path of run.trajectories) path.points=path.points.filter((_,i)=>i%2===0)
    assert.equal(preparePlayback(pair).nearest(60),3)
  })
}
test('No fabricated frame when all paths are empty',()=>{
  const run=fixture('700')
  run.trajectories=[]
  const result=preparePlayback([run])
  assert.equal(result.origin,undefined)
  assert.equal(result.last,0)
})
test('Reject incompatible comparisons',()=>{
  assert.throws(()=>preparePlayback([fixture('850'),fixture('700.forward')]))
  const high=fixture('700')
  high.trajectories[0].points.shift()
  assert.throws(()=>preparePlayback([fixture('850'),high]))
})
test('Continuous playhead splits into a stored step and fraction',()=>{
  const result=preparePlayback([fixture('850.forward'),fixture('700.forward')])
  const step=result.minutes[1]
  assert.deepEqual(result.positionAt(0),{index:0,fraction:0})
  assert.deepEqual(result.positionAt(step*2.25),{index:2,fraction:.25})
  assert.deepEqual(result.positionAt(step*2.75),{index:2,fraction:.75})
  assert.deepEqual(result.positionAt(step*3),{index:3,fraction:0})
  assert.deepEqual(result.positionAt(result.minutes.at(-1)),{index:result.last,fraction:0})
})
