import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {observationDate,stationSummaries} from '../data/observations.mjs'

test('UTC trajectory timestamps use German reporting dates, including the DST change',()=>{
  assert.equal(observationDate('2024-03-29T22:59:59Z'),'2024-03-29')
  assert.equal(observationDate('2024-03-29T23:00:00Z'),'2024-03-30')
  assert.equal(observationDate('2024-03-31T22:00:00Z'),'2024-04-01')
  assert.equal(observationDate(undefined),null)
})

test('Summary counts exclude missing stations and apply a strict threshold',()=>{
  const data=JSON.parse(readFileSync(new URL('../data/impact.json',import.meta.url)))
  const summaries=stationSummaries(data)
  assert.deepEqual(summaries.map(d=>[d.above,d.total]),[
    [0,379],[13,380],[170,380],[141,378],[11,378],[0,376]
  ])
})
