import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {baseline,propose,makeRequests} from '../frontend/experiment-plan.js'

for(const suffix of ['.forward','']){
  const specs=[850,700].map(level=>JSON.parse(readFileSync(
    new URL('../contracts/fixtures/'+level+suffix+'.spec.json',import.meta.url))))
  const base=baseline(specs)
  const plan={base,values:base,locks:new Set(),owners:{}}
  test(specs[0].direction+' reproduces saved input grid and UTC',()=>{
    const requests=makeRequests(plan,specs,'new')
    requests.forEach(({draft,experiment_id,...rest},i)=>{
      assert.equal(draft.based_on,specs[i].experiment_id)
      assert.deepEqual({...rest,experiment_id:draft.based_on},specs[i])
    })
  })
  test(specs[0].direction+' preserves manual changes and locks',()=>{
    const manual=propose({...plan,locks:new Set(['width'])},{duration:12},'you')
    const updated=propose(manual,{width:9,duration:24,step:5},'example')
    const [request]=makeRequests(updated,specs,'updated')
    assert.deepEqual(updated.owners,{duration:'you',step:'example'})
    assert.equal(request.duration_hours,12)
    assert.equal(request.initial_particles.length,9)
    assert.equal(request.step_minutes,5)
    assert.equal(plan.values.step,10)
    assert.throws(()=>propose(plan,{dataset_id:'other'},'example'))
    assert.throws(()=>makeRequests(propose(plan,{longitude:35},'you'),specs,'bad'))
  })
}
