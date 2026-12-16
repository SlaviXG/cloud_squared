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

export function matchResults(specs,results){
  if(!specs.length || specs.length!==results.length)throw Error('Incomplete set of results.')
  const ordered=specs.map(spec=>{
    const run=results.find(result=>result.experiment_id===spec.experiment_id)
    if(!run || run.direction!==spec.direction || run.pressure_hpa!==spec.pressure_hpa ||
      run.dataset_id!==spec.dataset_id || ![850,700].includes(run.pressure_hpa)){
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

export function mountLocalRuns(root,makeSpecs,replay){
  const el=selector=>root.querySelector(selector)
  const saved=el('#saved')
  const run=el('#run')
  const list=el('#runs')
  const status=el('#runStatus')
  let timer,version=0
  let pending

  function row(record){
    const {id,status,specs,error}=record
    const line=document.createElement('div')
    line.className='row run'
    const info=document.createElement('div')
    line.append(info)
    if(status==='failed'){
      info.textContent='Failed · '+id.slice(0,8)
      const message=document.createElement('span')
      message.textContent=error || 'Local run failed.'
      info.append(message)
      return line
    }
    if(status==='running'){
      info.textContent='Running… · '+id.slice(0,8)
      return line
    }
    const spec=specs[0]
    const levels=specs.map(s=>s.pressure_hpa).join(' + ')
    info.textContent=(spec.direction==='forward'?'Forward':'Backward')+' · '+levels+' hPa · '+spec.duration_hours+' h'
    const subtitle=document.createElement('div')
    subtitle.className='sub'
    const utc=spec.release_time_utc ?? spec.arrival_time_utc
    const source=spec.dataset_id==='synthetic-playback'?'Synthetic':'ERA5'
    subtitle.textContent=source+' · '+utc.slice(5,16).replace('T',' ')+' UTC · '+spec.step_minutes+' min · '+id.slice(0,8)
    info.append(subtitle)
    if(status==='complete'){
      const open=document.createElement('button')
      open.textContent='Open'
      open.onclick=()=>load(record)
      line.append(open)
    }
    return line
  }

  function invalidate(){
    clearTimeout(timer)
    return ++version
  }
  async function refresh(remaining=20){
    const current=invalidate()
    status.textContent='Loading…'
    try{
      const records=await request()
      if(current!==version)return
      list.replaceChildren(...records.map(row))
      status.textContent=records.length?'':'No local runs yet.'
      if(remaining && records.some(record=>record.status==='running')){
        timer=setTimeout(()=>refresh(remaining-1),1000)
      }
    }catch(error){
      if(current===version)status.textContent=error.message
    }
  }
  async function load(record){
    const current=invalidate()
    status.textContent='Loading trajectories…'
    try{
      const results=await request('/'+encodeURIComponent(record.id)+'/result')
      if(current!==version)return
      const runs=matchResults(record.specs,results)
      status.textContent=''
      replay(runs,record)
    }catch(error){
      if(current===version)status.textContent=error.message
    }
  }

  saved.ontoggle=()=>saved.open?refresh():invalidate()
  el('#draft').addEventListener('toggle',()=>{
    if(el('#draft').open)saved.open=false
  })
  el('#refresh').onclick=()=>refresh()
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
      if(el('aside').hidden || el('#draft').hidden)return
      el('#draft').open=false
      saved.open=true
      el('.scroll').scrollTop=0
    }catch(error){
      problem.textContent=error.message
      problem.hidden=false
    }finally{
      run.removeAttribute('aria-busy')
      run.textContent='Run locally'
      run.disabled=el('#save').disabled
    }
  }
  return invalidate
}
