// Only settings that can actually be simulated with the current demonstration data.
export const fields = {
  levels: {label:'Pressure · hPa', choices:['850 + 700','850','700']},
  utc: {label:'Start · UTC', type:'datetime-local'},
  duration: {label:'Duration · h', choices:[6,12,24,36,48]},
  latitude: {label:'Latitude · °N', type:'number'},
  longitude: {label:'Longitude · °E', type:'number'},
  width: {label:'Parcel grid', choices:[1,3,5,9,15], format:n=>n+' × '+n+'  ('+n*n+')'},
  spacing: {label:'Grid spacing · °', type:'number'},
  integrator: {label:'Integrator', choices:['rk2','euler'],format:x=>x==='rk2'?'RK2 midpoint':'Euler'},
  step: {label:'Time step · min', choices:[1,5,10,15,20,30,60]}
}

export function baseline(specs) {
  const s=specs[0], p=s.initial_particles
  return {
    levels:specs.map(s=>s.pressure_hpa).join(' + '),
    utc:(s.release_time_utc??s.arrival_time_utc).slice(0,16),
    duration:s.duration_hours,latitude:p[0].lat_deg,longitude:p[0].lon_deg,
    width:Math.sqrt(p.length),spacing:Number(Math.abs(p[1].lon_deg-p[0].lon_deg).toFixed(6)),
    integrator:s.integrator,step:s.step_minutes
  }
}

// A proposal can change only known settings. Preserve any manual changes.
export function propose(plan, patch, author) {
  const next={...plan.values}, owners={...plan.owners}
  for(const [key,value] of Object.entries(patch)){
    if(!Object.hasOwn(fields,key))throw Error('Unknown setting: '+key)
    if(author==='example' && (plan.locks.has(key)||owners[key]==='you')) continue
    if(next[key]===value)continue
    next[key]=value
    if(value===plan.base[key]) delete owners[key]
    else owners[key]=author
  }
  return {...plan,values:next,owners}
}

export function makeRequests(plan,templates,id) {
  const v=plan.values
  for (const [key,field] of Object.entries(fields)){
    if(field.choices && !field.choices.includes(v[key]))throw Error('Choose a supported '+field.label+'.')
    if(field.type==='number'&&!Number.isFinite(v[key]))throw Error('Enter a value for '+field.label+'.')
  }
  const forward=templates[0].direction==='forward'
  const time=Date.parse(v.utc+'Z')
  const end=time+(forward?1:-1)*v.duration*3600000
  if(!Number.isFinite(time) || Math.min(time,end)<Date.parse('2024-03-28T12:00Z') ||
      Math.max(time,end)>Date.parse('2024-03-30T12:00Z'))
    throw Error('Keep both ends between 28 Mar 12:00 and 30 Mar 12:00 UTC, 2024.')
  const radius=(v.width-1)*v.spacing/2
  if(v.spacing<=0 || v.longitude-radius< -30 || v.longitude+radius>35 ||
     v.latitude-radius<15 || v.latitude+radius>60)
    throw Error('Use positive spacing and keep the starting grid inside 30°W–35°E, 15–60°N.')
  const offsets=[0]
  for(let i=1;i<=v.width/2;i++)offsets.push(-i,i)
  const particles=[]
  for(const y of offsets)for(const x of offsets){
    particles.push({id:'p'+particles.length,lon_deg:+(v.longitude+x*v.spacing).toFixed(6),
      lat_deg:+(v.latitude+y*v.spacing).toFixed(6)})
  }
  return v.levels.split(' + ').map(level=>{
    const s=templates.find(t=>t.pressure_hpa===Number(level))
    if(!s)throw Error('Pressure unavailable')
    const changes=Object.entries(plan.owners).map(([field,author])=>({
      field,author,from:plan.base[field],to:v[field]
    }))
    const draft={based_on:s.experiment_id,changes,locked:[...plan.locks]}
    if(plan.owners.step==='example')draft.rationale=plan.reason
    return {...s,draft,experiment_id:id+'-'+level,duration_hours:v.duration,
      [forward?'release_time_utc':'arrival_time_utc']:new Date(time).toISOString().replace('.000Z','Z'),
      initial_particles:particles,integrator:v.integrator,step_minutes:v.step}
  })
}
