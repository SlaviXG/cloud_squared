import {mountLocalRuns} from './local-runs.js'
import {makeDraggable} from './panel-drag.js'
import css from './lab.css?inline'
import {fields,baseline,propose,makeRequests} from './experiment-plan.js'
import f850 from '../contracts/fixtures/850.forward.spec.json'
import f700 from '../contracts/fixtures/700.forward.spec.json'
import b850 from '../contracts/fixtures/850.spec.json'
import b700 from '../contracts/fixtures/700.spec.json'

const templates={forward:[f850,f700],backward:[b850,b700]}
function fresh(direction){
  const base=baseline(templates[direction])
  return {base,values:{...base},owners:{},locks:new Set(),reason:''}
}

export function mountLab(initialDirection,open=false,onToggle,onSample,onReplay){
  const launcher=document.querySelector('#experiments')
  let separate=false,activeRecord
  const host=document.createElement('div')
  const root=host.attachShadow({mode:'open'})
  const live=document.querySelector('#liveControls')
  host.append(live)
  document.body.append(host)
  live.hidden=false
  root.innerHTML=`<style>${css}</style>

    <aside aria-label="Experiment draft">
      <div class="top" tabindex="0" role="group" aria-label="Move experiment panel with arrow keys" title="Drag to move · Double-click to reset position">
        <div><strong>Experiment</strong><div class="sub" id="onmap"></div></div>
        <button id="close" title="Close (Esc)" aria-label="Close experiment">×</button></div>
      <div class="scroll">
        <button id="sample">View ERA5 · Easter 2024</button>
        <div class="sub" id="sampleInfo" hidden></div>
        <slot></slot>
        ${import.meta.env.DEV?`<details id="saved" name="experiments">
          <summary>Saved runs</summary>
          <div class="bar"><span class="sub" id="runStatus" role="status"></span><button id="refresh">Refresh</button></div>
          <div id="runs"></div>
        </details>`:''}
        <details id="draft" name="experiments">
        <summary>Experiment draft</summary>
        <div class="tools"><button id="example">Try agent example</button><button id="reset">Reset draft</button></div>
        <p id="reason"></p>
        <div id="rows"></div>
        <div class="sub">Synthetic winds · Seed 42 · Fixed grid<br>Locks protect fields from agent edits.</div>
        </details>
      </div>
      <div class="bottom">
        <div><div id="summary"></div><div id="work" class="sub"></div></div>
        <div class="bar">
          <button id="save">Export JSON</button>
          ${import.meta.env.DEV?'<button id="run">Run locally</button>':''}
        </div>
        <div id="problem" role="status" hidden></div>
      </div>
    </aside>`
  const el=selector=>root.querySelector(selector)
  el('#sample').onclick=()=>{
    collapse(true,false)
    onSample()
    launcher.focus({preventScroll:true})
  }
  const plans={forward:fresh('forward'),backward:fresh('backward')}
  let direction=initialDirection
  const controls={}
  const groups={levels:'Atmosphere',latitude:'Starting grid',integrator:'Numerics'}
  const display=(key,value)=>fields[key].format?.(value)??String(value).replace('T',' ')
  const lockIcon=locked=>`<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="4" y="9" width="12" height="9" rx="2"/><path d="${locked?'M6 9V6a4 4 0 0 1 8 0v3':'M6 9V6a4 4 0 0 1 8 0'}"/></svg>`
  for(const [key,field] of Object.entries(fields)){
    if(groups[key])el('#rows').insertAdjacentHTML('beforeend','<h3>'+groups[key]+'</h3>')
    const container=document.createElement('div')
    const editor=field.choices
      ? '<select>'+field.choices.map(v=>`<option value="${v}">${display(key,v)}</option>`).join('')+'</select>'
      : `<input type="${field.type}" step="${field.type==='number'?'0.01':'60'}">`
    container.innerHTML=`<div class="row"><label for="${key}">${field.label}</label>${editor}
      <button class="lock" aria-label="Lock ${field.label} for agent"></button></div><span class="change"></span>`
    el('#rows').append(container)
    const input=container.querySelector('input,select')
    const lock=container.querySelector('button')
    input.id=key
    controls[key]={input,lock,diff:container.querySelector('.change')}
    input.oninput=()=>{
      const numeric=typeof plans[direction].base[key]==='number'
      const value=numeric?(input.value===''?NaN:Number(input.value)):input.value
      plans[direction]=propose(plans[direction],{[key]:value},'you')
      if(!plans[direction].owners.step || plans[direction].owners.step==='you')plans[direction].reason=''
      render(input)
    }
    lock.onclick=()=>{
      const locks=plans[direction].locks
      if(locks.has(key))locks.delete(key)
      else locks.add(key)
      render()
    }
  }

  function render(active){
    const plan=plans[direction]
    const count=Object.keys(plan.owners).length
    el('#onmap').textContent=(separate?'Template · ':'On map · ')+(direction==='forward'?'Forward':'Backward')+' · '+plan.base.duration+' h · '+plan.base.step+' min'
    if(activeRecord){
      const spec=activeRecord.specs[0]
      el('#onmap').textContent='Local '+activeRecord.id.slice(0,8)+' · '+spec.duration_hours+' h · '+spec.step_minutes+' min'
    }
    el('#reason').textContent=plan.reason
    el('#reason').hidden=!plan.reason
    launcher.dataset.changed=String(count>0)
    el('#summary').textContent=count?count+' changed':separate?'Saved template':'Matches map'
    el('label[for=utc]').textContent=direction==='forward'?'Release · UTC':'Arrival · UTC'
    for(const [key,{input,lock,diff}] of Object.entries(controls)){
      if(input!==active)input.value=Number.isNaN(plan.values[key])?'':plan.values[key]
      const locked=plan.locks.has(key)
      lock.setAttribute('aria-pressed',String(locked))
      lock.title=locked?'Allow agent edits':'Prevent agent edits'
      lock.innerHTML=lockIcon(locked)
      const who=plan.owners[key]
      diff.dataset.who=who||''
      diff.hidden=!who
      diff.textContent=who?(who==='example'?'Agent example':'You')+' · '+display(key,plan.base[key])+' → '+display(key,plan.values[key]):''
    }
    const problem=el('#problem')
    try{
      const jobs=makeRequests(plan,templates[direction],'draft')
      const updates=jobs.reduce((sum,s)=>sum+s.initial_particles.length*Math.ceil(60*s.duration_hours/s.step_minutes),0)
      el('#work').textContent=jobs.length+(jobs.length===1?' run':' runs')+' · '+updates.toLocaleString('en-GB')+' parcel steps'
      problem.hidden=true
      el('#save').disabled=false
    }catch(error){
      el('#work').textContent='Check inputs'
      problem.textContent=error.message
      problem.hidden=false
      el('#save').disabled=true
    }
    if(import.meta.env.DEV)el('#run').disabled=el('#save').disabled || el('#run').hasAttribute('aria-busy')
  }
  el('#example').onclick=()=>{
    const plan=plans[direction]
    const next=propose(plan,{step:5},'example')
    next.reason=next.owners.step==='example'
      ?'Example proposal · Use a five-minute step to check whether the endpoints change. All other draft values stay fixed.'
      :'Time step protected. The example left your settings unchanged.'
    plans[direction]=next
    render()
  }
  el('#reset').onclick=()=>{
    const locks=plans[direction].locks
    plans[direction]={...fresh(direction),locks}
    render()
  }
  el('#save').onclick=()=>{
    const plan=plans[direction]
    const specs=makeRequests(plan,templates[direction],crypto.randomUUID())
    const a=document.createElement('a')
    const url=URL.createObjectURL(new Blob([JSON.stringify(specs,null,2)],{type:'application/json'}))
    a.href=url
    a.download='cloud2-'+direction+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  const stopLoading=import.meta.env.DEV?mountLocalRuns(root,
    id=>makeRequests(plans[direction],templates[direction],id),
    (runs,record)=>{
      onReplay(runs,record)
      collapse(true)
      launcher.focus({preventScroll:true})
    }
  ):null
  const fit=makeDraggable(el('aside'),el('.top'))
  function collapse(hidden,notify=true){
    el('aside').hidden=hidden
    launcher.setAttribute('aria-expanded',String(!hidden))
    document.body.classList.toggle('lab-open',!hidden)
    if(hidden && stopLoading){
      stopLoading()
      el('#saved').open=false
    }
    if(!hidden)fit()
    if(notify)onToggle?.()
  }
  el('#close').onclick=()=>{collapse(true);launcher.focus()}
  launcher.onclick=()=>collapse(!el('aside').hidden)
  host.addEventListener('keydown',event=>{
    event.stopPropagation()
    if(event.key==='Escape')el('#close').click()
  })
  collapse(!open,false)
  render()
  return (next,custom=false,historical=false,record,sample)=>{
    activeRecord=record
    live.hidden=el('#draft').hidden=el('.bottom').hidden=historical
    if(import.meta.env.DEV)el('#saved').hidden=historical
    el('#sampleInfo').hidden=!historical
    el('#sample').hidden=!new URLSearchParams(location.search).has('synthetic') && historical
    el('#sample').textContent=historical?'Return to synthetic winds':'View ERA5 · Easter 2024'
    if(historical){
      const spec=record?.specs[0] ?? sample?.parameters ?? {duration_hours:1,step_minutes:10}
      const directionLabel=next==='forward'?'Forward':'Backward'
      el('#onmap').textContent='ERA5 · '+directionLabel+' · '+spec.duration_hours+' h · '+spec.step_minutes+' min'
      el('#sampleInfo').textContent=record
        ?'Historical winds over Algeria · '+(spec.release_time_utc ?? spec.arrival_time_utc).replace('T',' ').replace('Z',' UTC')
        :spec.duration_hours>6
          ?'Historical winds · Release over western Algeria · '+new Date(spec.release_time_utc).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'})+' UTC · '+sample.trajectories.length+' parcels per level'
          :'Historical winds over Algeria · 30 Mar 2024 · 00:00–01:00 UTC · One parcel per level'
      launcher.dataset.changed='false'
      return
    }
    direction=next
    separate=custom
    render()
  }
}
