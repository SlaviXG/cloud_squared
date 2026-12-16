// Live status of experiment batches on Modal or local workers, shown in the Experiment panel with a nav-button cue.
// Dev-only: it polls the local run API. ?activityDemo[=running|complete|fallback|failed|idle] feeds canned records.

export const LEVEL_COLORS={850:'#ffb35e',700:'#5de3ee'}
export const HOLD_MS=4500
export const RECENT_MS=6000
export const MAX_ROWS=6

const time=value=>{const t=Date.parse(value);return Number.isFinite(t)?t:undefined}

export function formatSeconds(s){
  if(!Number.isFinite(s))return ''
  if(s<10)return s.toFixed(s<1?2:1)+' s'
  if(s<90)return Math.round(s)+' s'
  return Math.floor(s/60)+' min '+String(Math.round(s%60)).padStart(2,'0')+' s'
}

export function backendLabel(progress){
  const backend=progress?.backend==='modal'?'modal':progress?.backend==='local'?'local':'unknown'
  const workers=Number.isFinite(progress?.workers)&&progress.workers>0?progress.workers:undefined
  const fallback=backend==='local'&&Boolean(progress?.fallback_reason)
  const name=backend==='modal'?'Modal':fallback?'Local fallback':'Local'
  const detail=workers&&!fallback?`${workers} worker${workers===1?'':'s'}`:''
  const crop=backend==='modal'&&progress?.dataset_id==='era5-easter-2024-regional'&&progress?.note
  return {backend,name,detail:crop?(detail?detail+' · ':'')+'regional crop':detail,fallback,reason:fallback?String(progress.fallback_reason):crop?String(progress.note):''}
}

// When a record finished: its progress stamp, else the first time this view saw it finished.
export function finishedAt(record,seen,now){
  if(record.status==='running')return undefined
  const stamp=time(record.progress?.finished_at)
  if(stamp!==undefined)return stamp
  // Only records this view watched running count as just finished; older ones stay quiet on load.
  if(!seen)return undefined
  const mark=seen.get(record.id)
  if(mark==='running'){seen.set(record.id,now);return now}
  if(mark===undefined)seen.set(record.id,-Infinity)
  return seen.get(record.id)
}

function rowStatus(status){return ['queued','running','complete','failed'].includes(status)?status:'running'}

export function experimentRows(record,now){
  const progress=record.progress?.experiments
  if(Array.isArray(progress)&&progress.length){
    return progress.map((item,i)=>{
      const status=rowStatus(item.status)
      const started=time(item.started_at)
      let detail='',title=''
      if(status==='queued')detail='queued'
      else if(status==='running')detail=started!==undefined?formatSeconds(Math.max(0,now-started)/1000):''
      else if(status==='complete'){
        detail=Number.isFinite(item.container_s)&&record.progress.backend!=='local'?formatSeconds(item.container_s)+' in container'
          :Number.isFinite(item.compute_s)?formatSeconds(item.compute_s)+' compute':'done'
        if(Number.isFinite(item.compute_s))title=`Solver ${formatSeconds(item.compute_s)}`+(Number.isFinite(item.container_s)?`, container ${formatSeconds(item.container_s)}`:'')
      }else{detail='failed';title=item.error?String(item.error):'Experiment failed'}
      return {key:record.id+'/'+(item.experiment_id??i),level:item.pressure_hpa,color:LEVEL_COLORS[item.pressure_hpa]??'#c9dbe6',
        parcels:item.parcels,duration:item.duration_hours,status,detail,title}
    })
  }
  // Older records carry no progress: derive rows from the specs and the batch status.
  const status=record.status==='complete'?'complete':record.status==='failed'?'failed':'running'
  return (record.specs??[]).map((spec,i)=>({key:record.id+'/'+(spec.experiment_id??i),level:spec.pressure_hpa,
    color:LEVEL_COLORS[spec.pressure_hpa]??'#c9dbe6',parcels:spec.initial_particles?.length,duration:spec.duration_hours,status,
    detail:status==='complete'?'done':status==='failed'?'failed':'',title:status==='failed'?String(record.error??'Run failed'):''}))
}

export function rowLabel(row){
  const parts=[Number.isFinite(row.level)?row.level+' hPa':'Experiment']
  if(Number.isFinite(row.parcels))parts.push(`${row.parcels} parcel${row.parcels===1?'':'s'}`)
  return parts.join(' · ')
}

// The batch view-model: null when nothing is running or recently finished.
export function summarize(records,now=Date.now(),seen){
  const list=Array.isArray(records)?records:[]
  const active=[]
  let recent=false
  for(const record of list){
    if(!record||typeof record!=='object')continue
    if(record.status==='running'){active.push(record);recent=true;seen?.set(record.id,'running');continue}
    const done=finishedAt(record,seen,now)
    if(now-done<RECENT_MS)recent=true
    if(now-done<HOLD_MS)active.push(record)
  }
  const newest=list.find(r=>r?.progress)
  const idle={visible:false,poll:recent?'fast':'slow',idle:backendLabel(newest?.progress)}
  if(!active.length)return idle
  const head=backendLabel(active[0].progress)
  const all=active.flatMap(record=>experimentRows(record,now))
  const total=all.length
  const complete=all.filter(r=>r.status==='complete').length
  const failed=all.filter(r=>r.status==='failed').length
  const running=active.some(r=>r.status==='running')
  const phase=running?'running':failed||active.some(r=>r.status==='failed')?'failed':'complete'
  const errors=active.filter(r=>r.status==='failed'&&r.error).map(r=>r.error)
  const started=Math.min(...active.map(r=>time(r.progress?.started_at)??time(r.createdAt)??now))
  const ended=Math.max(...active.map(r=>time(r.progress?.finished_at)??now))
  const elapsed=Math.max(0,(running?now:ended)-started)/1000
  const where=head.backend==='modal'?'on Modal':head.fallback?'locally (Modal unavailable)':'locally'
  const summary=phase==='running'?`${complete} of ${total} experiments complete, running ${where}`
    :phase==='failed'?`Run failed ${where}${errors[0]?': '+errors[0]:''}`
    :`${total} experiment${total===1?'':'s'} complete ${where} in ${formatSeconds(elapsed)}`
  return {visible:true,poll:'fast',phase,...head,rows:all.slice(0,MAX_ROWS),more:Math.max(0,total-MAX_ROWS),
    total,complete,failed,progress:total?complete/total:0,elapsed,elapsedText:formatSeconds(elapsed),summary,error:errors[0]??''}
}

// Canned records for rehearsal and screenshots.
export function demoRecords(mode,now,t0){
  const iso=ms=>new Date(ms).toISOString()
  const exp=(id,level,parcels,status,startOff,dur,extra={})=>({experiment_id:id,pressure_hpa:level,parcels,duration_hours:75,status,
    started_at:status==='queued'?undefined:iso(t0+startOff),finished_at:status==='complete'||status==='failed'?iso(t0+startOff+dur):undefined,...extra})
  const specs=[]
  if(mode==='idle')return [{id:'demo-old',specs,status:'complete',createdAt:iso(t0-600000),progress:{backend:'modal',workers:2,experiments:[],started_at:iso(t0-600000),finished_at:iso(t0-598000)}}]
  if(mode==='running')return [{id:'demo',specs,status:'running',createdAt:iso(t0),progress:{backend:'modal',workers:2,started_at:iso(t0-2400),experiments:[
    exp('centraleurope-bwd-850',850,225,'complete',-2400,1400,{compute_s:0.19,container_s:1.4}),
    exp('centraleurope-bwd-700',700,225,'running',-2400),
    exp('sahara-fwd-850',850,144,'running',-900),
    exp('sahara-fwd-700',700,144,'queued')]}}]
  if(mode==='complete'){const r=demoRecords('running',now,t0)[0];r.status='complete';r.progress.finished_at=iso(now-500)
    r.progress.experiments=r.progress.experiments.map((e,i)=>({...e,status:'complete',started_at:e.started_at??iso(t0-800),compute_s:[0.19,0.21,0.12,0.13][i],container_s:[1.4,1.5,1.1,1.2][i]}));return [r]}
  if(mode==='fallback'){const r=demoRecords('running',now,t0)[0];r.progress={...r.progress,backend:'local',workers:2,fallback_reason:'Modal token not configured'};return [r]}
  if(mode==='failed'){const r=demoRecords('running',now,t0)[0];r.status='failed';r.error='Wind field does not cover the release time';r.progress.finished_at=iso(now-300)
    r.progress.experiments=r.progress.experiments.map((e,i)=>i===1?{...e,status:'failed',error:r.error}:i>1?{...e,status:'failed',error:'Cancelled'}:e);return [r]}
  // Looping rehearsal: 4 experiments start, finish one by one, hold, then idle.
  const cycle=16000,t=(now-t0)%cycle,start=now-t
  if(t>11000)return demoRecords('idle',now,start)
  const plan=[[850,225,0,2600,1.4],[700,225,300,4200,1.6],[850,144,900,5600,1.1],[700,144,1300,7200,1.2]]
  const experiments=plan.map(([level,parcels,s,f,c],i)=>{
    const status=t<s?'queued':t<f?'running':'complete'
    return exp(['centraleurope-bwd-850','centraleurope-bwd-700','sahara-fwd-850','sahara-fwd-700'][i],level,parcels,status,s,f-s,status==='complete'?{compute_s:+(c/7).toFixed(2),container_s:c}:{})
  })
  const done=experiments.every(e=>e.status==='complete')
  return [{id:'demo-'+start,specs,status:done?'complete':'running',createdAt:iso(start),progress:{backend:'modal',workers:2,started_at:iso(start),finished_at:done?iso(start+7200):undefined,experiments}}]
}

const CLOUD='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18.5h10.2a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7.1 9.6 4.5 4.5 0 0 0 7 18.5Z"/></svg>'
const CHIP='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2.5v3m6-3v3m-6 13v3m6-3v3M2.5 9h3m-3 6h3m13-6h3m-3 6h3"/></svg>'
const CHECK='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 4.5"/></svg>'
const CROSS='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 4.5 7 7m0-7-7 7"/></svg>'

const mounted=new Set()
// Fast-poll every mounted view, e.g. right after a submit.
export function pokeCloudActivity(){for(const view of mounted)view.poke()}

// Renders the live batch into `container` (inside the Experiment panel) and marks `indicator` (the nav button)
// with data-cloud=running|complete|failed. `onRecords` receives every polled record list.
export function mountCloudActivity({fetchImpl,now=()=>Date.now(),container,indicator,onRecords}={}){
  const noop={poke(){},destroy(){}}
  if(typeof location!=='undefined'&&location.protocol==='file:')return noop
  const params=new URLSearchParams(typeof location!=='undefined'?location.search:'')
  if(params.has('activityDemo')&&!fetchImpl){
    const mode=params.get('activityDemo')||'loop',t0=now()
    fetchImpl=async()=>({ok:true,json:async()=>demoRecords(mode,now(),t0)})
  }
  fetchImpl??=(...args)=>fetch(...args)
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches

  const el=document.createElement('section')
  el.className='ca'
  el.dataset.phase='idle'
  el.setAttribute('aria-label','Cloud runs')
  el.innerHTML=`<div class="ca-idle"><span class="ca-icon">${CLOUD}</span><span class="ca-idle-text">Modal · idle</span></div>
<div class="ca-wrap"><div class="ca-card"><div class="ca-head"><span class="ca-icon"></span><b class="ca-name"></b><span class="ca-detail"></span><span class="ca-count"></span></div>
<div class="ca-bar"><i></i></div><ol class="ca-rows"></ol><div class="ca-more"></div></div></div>
<div class="ca-sr" role="status" aria-live="polite"></div>`
  container?.appendChild(el)
  const $=s=>el.querySelector(s)
  const rowsEl=$('.ca-rows'),sr=$('.ca-sr')
  const seen=new Map(),rowEls=new Map()
  let timer,busy=false,destroyed=false,fastUntil=0,lastSummary='',clearTimer

  function renderRow(row,index){
    let li=rowEls.get(row.key)
    if(!li){
      li=document.createElement('li')
      li.innerHTML='<i class="ca-dot"></i><span class="ca-label"></span><span class="ca-state"><span class="ca-shimmer"></span><span class="ca-mark"></span><span class="ca-text"></span></span>'
      li.style.setProperty('--ca-delay',reduced?'0ms':Math.min(index,6)*55+'ms')
      rowEls.set(row.key,li)
    }
    li.dataset.status=row.status
    li.style.setProperty('--ca-level',row.color)
    li.querySelector('.ca-label').textContent=rowLabel(row)
    li.querySelector('.ca-text').textContent=row.detail
    if(li.dataset.mark!==row.status){
      li.dataset.mark=row.status
      li.querySelector('.ca-mark').innerHTML=row.status==='complete'?CHECK:row.status==='failed'?CROSS:''
    }
    li.title=row.title||''
    return li
  }

  function render(view){
    if(indicator){
      if(view.visible)indicator.dataset.cloud=view.phase
      else delete indicator.dataset.cloud
    }
    if(!view.visible){
      const idle=view.idle.backend==='unknown'?'Modal · idle':view.idle.name+' · idle'
      $('.ca-idle-text').textContent=idle
      if(el.dataset.phase!=='idle'){
        el.dataset.phase='idle'
        clearTimeout(clearTimer)
        clearTimer=setTimeout(()=>{if(el.dataset.phase==='idle'){rowsEl.replaceChildren();rowEls.clear()}},500)
      }
      return
    }
    clearTimeout(clearTimer)
    el.dataset.phase=view.phase
    el.classList.toggle('fallback',view.fallback)
    if(el.dataset.icon!==view.backend){el.dataset.icon=view.backend;$('.ca-head .ca-icon').innerHTML=(view.backend==='modal'?CLOUD:CHIP)+'<i class="ca-orbit"></i>'}
    $('.ca-name').textContent=view.name
    $('.ca-detail').textContent=view.detail
    $('.ca-head').title=view.fallback?'Modal unavailable: '+view.reason:view.backend==='modal'?(view.reason||'Running on Modal'):'Running on this machine'
    $('.ca-count').textContent=view.phase==='running'?`${view.complete}/${view.total}`:view.phase==='complete'?view.elapsedText:'failed'
    $('.ca-bar i').style.transform=`scaleX(${view.phase==='running'?Math.max(.04,view.progress):1})`
    const keep=new Set(view.rows.map(r=>r.key))
    for(const [key,li] of rowEls)if(!keep.has(key)){li.remove();rowEls.delete(key)}
    view.rows.forEach((row,i)=>{const li=renderRow(row,i);if(rowsEl.children[i]!==li)rowsEl.insertBefore(li,rowsEl.children[i]??null)})
    $('.ca-more').textContent=view.more?`+${view.more} more`:''
    el.classList.toggle('many',view.more>0)
    // Announce phase changes, not every elapsed-time tick.
    const phaseKey=view.phase+view.total
    if(phaseKey!==lastSummary)sr.textContent=view.summary
    lastSummary=phaseKey
  }

  async function tick(){
    if(destroyed||busy)return
    busy=true
    let view
    try{
      const response=await fetchImpl('/api/experiments',{cache:'no-store'})
      const records=response.ok?await response.json():[]
      view=summarize(records,now(),seen)
      render(view)
      onRecords?.(Array.isArray(records)?records:[])
    }catch{view={poll:'slow'}}
    busy=false
    if(destroyed)return
    clearTimeout(timer)
    timer=setTimeout(tick,view.poll==='fast'||now()<fastUntil?800:5000)
  }
  const api={
    poke(){fastUntil=now()+15000;clearTimeout(timer);tick()},
    destroy(){destroyed=true;mounted.delete(api);clearTimeout(timer);clearTimeout(clearTimer);el.remove();if(indicator)delete indicator.dataset.cloud}
  }
  mounted.add(api)
  tick()
  return api
}
