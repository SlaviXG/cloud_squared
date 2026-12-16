// Natural Earth 1:50m Admin 0 Countries, public domain.
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson
// Display name, label longitude and latitude, square root of spherical area (radians).
import countries from './countries.json'
import {geoDistance} from 'd3-geo'

const overlaps=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top
const clamp=x=>Math.min(1,Math.max(0,x))

export function countryLabels(ctx,projection,normal,marker,obstacles,scale=1){
 const radius=projection.scale()
 const center=projection.translate()
 const facing=projection.invert(center)
 const occupied=obstacles.slice()
 const labels=[]
 const detail=clamp((radius/normal-.64)/.56)
 const close=clamp((radius/normal-1.02)/.2)
 if(marker && geoDistance(facing,marker)<Math.PI/2){
  const [x,y]=projection(marker)
  occupied.push({left:x-9*scale,top:y-12*scale,right:x+70*scale,bottom:y+12*scale})
 }
 for(const [name,lon,lat,size] of countries){
  // Keep the source country above the playback bar at the initial scale.
  const point=name==='Algeria'?[.4,32.2]:[lon,lat]
  const depth=Math.cos(geoDistance(facing,point))
  if(depth<.22)continue
  const [x,y]=projection(point)
  if(x<0||y<0||x>innerWidth||y>innerHeight)continue
  // Foreshortening reduces usable space near the limb. At high zoom allow
  // even tiny states to be inspected by centering them.
  const span=radius*size*Math.sqrt(depth)/scale
  const distance=Math.hypot(x-center[0],y-center[1])/scale
  const focus=clamp(1-distance/75)*detail
  const level=size<.019 ? close : detail
  const alpha=Math.max(clamp((span-26)/22),level*.86,focus)*clamp((depth-.22)/.25)
  if(alpha<.15)continue
  const fontSize=span>100?13:span>50?12:11
  const text=span>80?name.toUpperCase():name
  const font='500 '+fontSize*scale+'px system-ui'
  ctx.font=font
  const half=ctx.measureText(text).width/2+5*scale
  const lineHeight=10*scale
  const rect={left:x-half,right:x+half,top:y-lineHeight,bottom:y+lineHeight}
  if(rect.left<0||rect.right>innerWidth||rect.top<0||rect.bottom>innerHeight)continue
  if(Math.hypot(Math.abs(x-center[0])+half,Math.abs(y-center[1])+lineHeight)>radius)continue
  labels.push({text,x,y,font,rect,alpha,priority:alpha+Math.min(span/80,1)+focus*3})
 }
 ctx.save()
 ctx.textAlign='center'
 ctx.textBaseline='middle'
 ctx.strokeStyle='#091b29c0'
 ctx.lineWidth=3*scale
 ctx.lineJoin='round'
 ctx.fillStyle='#c0d1db'
 for(const label of labels.sort((a,b)=>b.priority-a.priority)){
  const {text,x,y,font,rect,alpha}=label
  if(occupied.some(box=>overlaps(rect,box)))continue
  occupied.push(rect)
  ctx.font=font
  ctx.globalAlpha=alpha*.9
  ctx.strokeText(text,x,y)
  ctx.fillText(text,x,y)
 }
 ctx.restore()
}
