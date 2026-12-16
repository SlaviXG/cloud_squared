import {geoDistance,geoCircle,geoPath} from 'd3-geo'

export function command(text,selected) {
 const input=text.toLowerCase()
 const time=input.match(/\b(\d+)\s*(?:hours?|h)\b/)
 const hours=time?Number(time[1]):24
 const levels=/\bboth\b/.test(input)?[850,700]:[850,700].filter(l=>new RegExp('\\b'+l+'\\b').test(input))
 const unsupported=input.replace(/\b(850|700)\b/g,'').replace(/\b\d+\s*(hours?|h)\b/g,'')
 if(![6,12,24,36,48].includes(hours)||/\d|backward|reverse|yesterday|tomorrow/.test(unsupported)||
    !/track|forward|both|850|700|hours?|\dh/.test(input))throw Error('Try “Track 850 and 700 hPa for 24h”. Use 6, 12, 24, 36 or 48 hours.')
 if(!levels.length && !selected.length)throw Error('Select a pressure level.')
 return {hours,levels:levels.length?levels:selected}
}

export function tracker({canvas,projection,draw,checks,run,stop,open=false}){
 const panel=document.createElement('form')
 panel.id='tracker'
 panel.innerHTML=`
 <div class="area-title">
  <strong>Release area</strong>
  <span id="radius"></span>
  <button type="button" id="dismiss" aria-label="Close tracking" title="Close tracking"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
 </div>
 <div class="location"><span id="coords"></span><span>28 Mar · 12 UTC</span></div>
 <div class="command">
  <input aria-label="Forward tracking command" value="Track both levels for 24h" maxlength="120" spellcheck="false">
  <button id="send" title="Run forward simulation" aria-label="Run forward simulation"><svg viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button>
 </div>
 <output aria-live="polite" hidden></output>`
 document.body.append(panel)
 const pick=document.querySelector('#pick'), message=panel.querySelector('output'), send=panel.querySelector('#send')
 const hint=document.createElement('div')
 hint.id='drawHint'
 hint.hidden=true
 hint.innerHTML='Click for a point or drag a circle · 500 km max <button>Cancel</button>'
 hint.querySelector('button').onclick=cancel
 document.body.append(hint)
 let area={center:[1.5,30.5],radius:70},drawing=false,dragging=false,previous,wasOpen
 function report(){
  const [lon,lat]=area.center
  panel.querySelector('#coords').textContent=Math.abs(lat).toFixed(2)+'° '+(lat<0?'S':'N')+'   '+Math.abs(lon).toFixed(2)+'° '+(lon<0?'W':'E')
  panel.querySelector('#radius').textContent=area.radius?Math.round(area.radius)+' km radius':'Single point'
 }
 function status(text='',error=false){
  message.textContent=text
  message.hidden=!text
  message.classList.toggle('error',error)
 }
 function arm(value){
  drawing=value
  pick.setAttribute('aria-pressed',String(value))
  canvas.style.cursor=value?'crosshair':''
  pick.querySelector('span').textContent=value?'Cancel':'Draw area'
  hint.hidden=!value
  if(value){
   previous=area
   wasOpen=!panel.hidden
   show(false)
  }
  status()
  report()
 }
 function cancel(){
  if(drawing){
   area=previous
   dragging=false
   arm(false)
   show(wasOpen)
  }
 }
 function show(value){
  panel.hidden=!value
  draw()
 }
 show(open)
 panel.querySelector('#dismiss').onclick=()=>{show(false);canvas.focus({preventScroll:true})}
 report()
 pick.onclick=()=>{
  if(drawing)return cancel()
  if(document.body.classList.contains('lab-open'))document.querySelector('#experiments').click()
  stop()
  const levels=[850,700].filter((_,i)=>checks[i].checked)
  if(levels.length)panel.querySelector('input').value='Track '+(levels.length===2?'both levels':levels[0]+' hPa')+' for 24h'
  arm(true)
 }
 panel.onkeydown=e=>{
  e.stopPropagation()
  if(e.key==='Escape'){if(drawing)cancel();else show(false)}
 }
 window.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()})
 document.addEventListener('click',e=>{
  if(e.target.closest?.('#experiments,#backward,#forward'))cancel()
 },true)
 canvas.addEventListener('pointerdown',e=>{
  if(!drawing)return
  e.stopImmediatePropagation()
  const [x,y]=projection.translate()
  if(Math.hypot(x-e.clientX,y-e.clientY)>projection.scale())return
  dragging=e.pointerId
  canvas.setPointerCapture(e.pointerId)
  area={center:projection.invert([e.clientX,e.clientY]),radius:0}
  report();draw()
 },true)
 canvas.addEventListener('pointermove',e=>{
  if(dragging!==e.pointerId)return
  const km=6371*geoDistance(area.center,projection.invert([e.clientX,e.clientY]))
  area.radius=km<5?0:Math.min(km,500)
  report();draw()
 },true)
 function finish(e){
  if(dragging!==e.pointerId)return
  dragging=false;arm(false);show(true)
 }
 canvas.addEventListener('pointerup',finish)
 canvas.addEventListener('pointercancel',cancel)
 panel.onsubmit=async e=>{
  e.preventDefault()
  if(send.disabled)return
  arm(false)
  try{
   const selected=[850,700].filter((_,i)=>checks[i].checked)
   const request={...area,...command(panel.querySelector('input').value,selected)}
   stop();pick.disabled=send.disabled=true
   status('Running RK2 locally…')
   const response=await fetch('/api/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)})
   if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Tracking requires the local dev server.')
   const results=await response.json()
   if(results.error)throw Error(results.error)
   run(results)
   status(request.levels.join(' + ')+' hPa · '+request.hours+' h · '+results[0].trajectories.length+' per level · RK2')
  }catch(err){status(err.message,true)}
  finally{pick.disabled=send.disabled=false}
 }
 return ctx=>{
  if(panel.hidden && dragging===false)return
  ctx.save()
  ctx.beginPath()
  if(area.radius){
   geoPath(projection,ctx)(geoCircle().center(area.center).radius(area.radius/6371*180/Math.PI)())
  }else if(geoDistance(projection.invert(projection.translate()),area.center)<Math.PI/2){
   ctx.arc(...projection(area.center),8,0,Math.PI*2)
  }
  ctx.fillStyle=drawing?'#70dfed33':'#ffffff0e';ctx.fill()
  ctx.setLineDash(drawing?[5,3]:[3,3]);ctx.strokeStyle=drawing?'#91f5ff':'#ffffffc0';ctx.lineWidth=1.3;ctx.stroke()
  if(drawing && dragging!==false && geoDistance(projection.invert(projection.translate()),area.center)<Math.PI/2){
   const [x,y]=projection(area.center)
   ctx.setLineDash([]);ctx.fillStyle='#e1ffff';ctx.beginPath();ctx.arc(x,y,3,0,2*Math.PI);ctx.fill()
   ctx.font='600 12px system-ui';ctx.strokeStyle='#03101c';ctx.lineWidth=3
   const hint=area.radius?Math.round(area.radius)+' km':'Point'
   ctx.strokeText(hint,x+9,y-8);ctx.fillText(hint,x+9,y-8)
  }
  ctx.restore()
 }
}
