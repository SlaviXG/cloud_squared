import { test } from 'node:test'
import assert from 'node:assert/strict'
import { smoothTrajectory, samplesPerStep } from '../frontend/smooth.js'

const path=[[0,0],[1,1],[3,1],[4,3],[4,5]]

test('Curve passes through every stored point',()=>{
  const curve=smoothTrajectory(path,4)
  assert.equal(curve.dense.length,(path.length-1)*4+1)
  path.forEach((p,i)=>assert.deepEqual(curve.dense[i*4],p))
})
test('Head follows the curve and lands on stored points',()=>{
  const curve=smoothTrajectory(path,4)
  assert.deepEqual(curve.upTo(2).head,path[2])
  assert.deepEqual(curve.upTo(2).coordinates,curve.dense.slice(0,9))
  const {coordinates,head}=curve.upTo(1,.5)
  assert.deepEqual(head,curve.dense[6])
  assert.deepEqual(coordinates.at(-1),head)
  assert.deepEqual(curve.upTo(4,.5).head,path[4])
})
test('Stopped paths keep no head past their end',()=>{
  assert.equal(smoothTrajectory(path,4).upTo(7,.3).head,undefined)
})
test('Antimeridian crossings stay continuous',()=>{
  const {dense}=smoothTrajectory([[178,0],[-179,1],[-176,2]],4)
  for(let i=1;i<dense.length;i++)assert.ok(Math.abs(dense[i][0]-dense[i-1][0])<5)
})
test('Sparse runs get more samples per step',()=>{
  assert.equal(samplesPerStep(6),16)
  assert.equal(samplesPerStep(288),1)
})
