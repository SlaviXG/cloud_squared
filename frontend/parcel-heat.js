import {geoDistance} from 'd3-geo'
import {densityCells} from './country-coverage.js'

// Accumulate translucent kernels independently per land polygon and pressure.
// The footprint is a visual smoothing radius in km, fixed as the globe zooms.
export function parcelHeat() {
  const surface = document.createElement('canvas')
  const buffer = surface.getContext('2d')
  const kernels = new Map()
  function kernel(color) {
    if (kernels.has(color)) return kernels.get(color)
    const tile = document.createElement('canvas')
    tile.width = tile.height = 96
    const ctx = tile.getContext('2d')
    const g = ctx.createRadialGradient(48,48,0,48,48,48)
    g.addColorStop(0,'white')
    g.addColorStop(.28,'rgba(255,255,255,.72)')
    g.addColorStop(.65,'rgba(255,255,255,.18)')
    g.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0,0,96,96)
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = color
    ctx.fillRect(0,0,96,96)
    kernels.set(color,tile)
    return tile
  }

  return (ctx,path,projection,countries,minutes,n,width,height) => {
    if (!n || !countries.size) return
    if (surface.width !== width) surface.width = width
    if (surface.height !== height) surface.height = height
    const [cx,cy] = projection.translate()
    const facing = projection.invert([cx,cy])
    const r = projection.scale()*185/6371
    for (const [country,levels] of countries) {
      ctx.save()
      ctx.beginPath()
      path(country)
      ctx.clip()
      for (const level of levels) {
        if (!level.fade) continue
        buffer.clearRect(0,0,width,height)
        const stamp = kernel(level.color)
        let left=width, top=height, right=0, bottom=0
        for (const {lon,lat,weight} of densityCells(level,minutes,n)) {
          const point = [lon,lat]
          const depth = Math.cos(geoDistance(facing,point))
          if (depth<=0) continue
          const [x,y] = projection(point)
          if (x < -r || y < -r || x > width+r || y > height+r) continue
          left=Math.min(left,x-r); right=Math.max(right,x+r)
          top=Math.min(top,y-r); bottom=Math.max(bottom,y+r)
          buffer.save()
          buffer.translate(x,y)
          buffer.rotate(Math.atan2(y-cy,x-cx))
          buffer.scale(depth,1)
          buffer.globalAlpha = 1-Math.exp(-weight/100)
          buffer.drawImage(stamp,-r,-r,2*r,2*r)
          buffer.restore()
        }
        if (right<=left || bottom<=top) continue
        ctx.globalAlpha = .78*level.fade
        ctx.drawImage(surface,left,top,right-left,bottom-top,left,top,right-left,bottom-top)
      }
      ctx.restore()
    }
  }
}
