import {preparePlayback} from './playback.js'

async function request(path='', submission){
  const options=submission ? {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(submission)
  } : {cache:'no-store'}
  const response=await fetch('/api/experiments'+path,options)
  if(!response.headers.get('content-type')?.includes('application/json')){
    throw Error('Start the local dev server to access experiments.')
  }
  const data=await response.json()
  if(!response.ok)throw Error(data.error || 'Could not load local experiments.')
  return data
}

// A global request may come back from the regional crop of the same hours (cloud fallback).
const sameWinds=(asked,ran)=>asked===ran || (asked==='era5-easter-2024-global' && ran==='era5-easter-2024-regional')
export function matchResults(specs,results){
  if(!specs.length || specs.length!==results.length)throw Error('Incomplete set of results.')
  const ordered=specs.map(spec=>{
    const run=results.find(result=>result.experiment_id===spec.experiment_id)
    if(!run || run.direction!==spec.direction || run.pressure_hpa!==spec.pressure_hpa ||
      !sameWinds(spec.dataset_id,run.dataset_id) || ![850,700].includes(run.pressure_hpa)){
      throw Error('Saved result does not match the experiment.')
    }
    const dataKind=spec.dataset_id==='synthetic-playback'?'synthetic':'historical'
    if(run.data_kind!==dataKind)throw Error('Saved result has a different wind source.')
    const anchor=Date.parse(spec.release_time_utc ?? spec.arrival_time_utc)
    if(run.trajectories.some(path=>path.points.length && Date.parse(path.points[0].time_utc)!==anchor)){
      throw Error('Saved result has a different start time.')
    }
    return run
  })
  preparePlayback(ordered)
  return ordered
}

// Submit a batch to the local run API, wait for it, and return the matched results.
export async function runAndWait(specs,{timeoutMs=120000}={}){
  const id=crypto.randomUUID()
  await request('',{id,specs})
  const started=Date.now()
  while(Date.now()-started<timeoutMs){
    const record=(await request()).find(item=>item.id===id)
    if(record?.status==='failed')throw Error(record.error || 'Local run failed.')
    if(record?.status==='complete'){
      const results=await request('/'+encodeURIComponent(id)+'/result')
      return {results:matchResults(record.specs,results),record}
    }
    await new Promise(resolve=>setTimeout(resolve,700))
  }
  throw Error('The local run is taking too long. Check Saved runs later.')
}

// Load a completed record's trajectories, checked against its specs.
export async function loadRecord(record){
  const results=await request('/'+encodeURIComponent(record.id)+'/result')
  return matchResults(record.specs,results)
}

// Wire the draft's Run button. Progress and results appear in the panel's cloud runs and experiment list.
export function mountLocalRuns(root,makeSpecs,submitted){
  const el=selector=>root.querySelector(selector)
  const run=el('#run')
  let pending
  run.onclick=async()=>{
    if(run.disabled)return
    run.disabled=true
    run.setAttribute('aria-busy','true')
    run.textContent='Submitting…'
    const problem=el('#problem')
    problem.hidden=true
    try{
      // Reuse the ID after an uncertain response if the submitted draft is identical.
      const draft=JSON.stringify(makeSpecs('draft'))
      if(pending?.draft!==draft)pending={id:crypto.randomUUID(),draft}
      const {id}=pending
      await request('',{id,specs:makeSpecs(id)})
      pending=undefined
      submitted?.(id)
    }catch(error){
      problem.textContent=error.message
      problem.hidden=false
    }finally{
      run.removeAttribute('aria-busy')
      run.textContent='Run'
      run.disabled=el('#save').disabled
    }
  }
}
