// Natural Earth 1:50m Admin 0 Countries, the same source as country-labels.js.
// countries.geojson retains NAME_EN as name. Simplified together with mapshaper
// (27% keep-shapes, precision 0.0001), rings oriented clockwise for d3-geo.
// Test unprojected segments so rotating the globe never changes coverage.
function intersects(rings, x, y, x0, y0) {
  let inside = false
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [a,b] = ring[i-1], [c,d] = ring[i]
      if ((b > y) !== (d > y) && x < a + (c-a)*(y-b)/(d-b)) inside = !inside
      // A path can cross a small country between two ten-minute samples.
      if (x === x0 && y === y0) continue
      const det = (x-x0)*(d-b) - (y-y0)*(c-a)
      if (!det) continue
      const t = ((a-x0)*(d-b) - (b-y0)*(c-a))/det
      const u = ((a-x0)*(y-y0) - (b-y0)*(x-x0))/det
      if (t > 0 && t < 1 && u >= 0 && u <= 1) return true
    }
  }
  return inside
}

export function countryIndex({features}) {
  // Index individual islands by latitude. The Natural Earth polygons are
  // already split at the antimeridian.
  const rows = new Map()
  for (const feature of features) {
    const {type, coordinates} = feature.geometry
    for (const rings of type === 'Polygon' ? [coordinates] : coordinates) {
      const xs = rings[0].map(p=>p[0]), ys = rings[0].map(p=>p[1])
      const part = {feature, rings, west:Math.min(...xs), east:Math.max(...xs),
                    south:Math.min(...ys), north:Math.max(...ys)}
      for (let i = Math.floor(part.south); i <= part.north; i++) {
        if (!rows.has(i)) rows.set(i, [])
        rows.get(i).push(part)
      }
    }
  }

  function visit(x0, y0, x, y, hits) {
    if (Math.abs(x-x0) > 180) {
      const edge = x0 > 0 ? 180 : -180
      const lat = y0 + (y-y0)*(edge-x0)/(x + 2*edge - x0)
      visit(x0,y0,edge,lat,hits)
      visit(-edge,lat,x,y,hits)
      return
    }
    for (let i = Math.floor(Math.min(y0,y)); i <= Math.max(y0,y); i++) {
      for (const p of rows.get(i) || []) {
        if (Math.max(x,x0) < p.west || Math.min(x,x0) > p.east ||
            Math.max(y,y0) < p.south || Math.min(y,y0) > p.north || hits.has(p.feature)) continue
        if (intersects(p.rings,x,y,x0,y0)) hits.add(p.feature)
      }
    }
  }

  // Index new steps on demand. A seek reuses the history, filtering by
  // sample time so later passes cannot bleed into an earlier frame.
  return function coverage(run) {
    let indexed = -1
    const samples = new Map()
    return step => {
      while (indexed < step) {
        const n = ++indexed
        for (const {points} of run.trajectories) {
          const p = points[n]
          if (!p) continue
          const start = points[n-1] || p
          const hits = new Set()
          visit(start.lon_deg,start.lat_deg,p.lon_deg,p.lat_deg,hits)
          for (const country of hits) {
            if (!samples.has(country)) samples.set(country,[])
            samples.get(country).push({n,lon:p.lon_deg,lat:p.lat_deg})
          }
        }
      }
      return samples
    }
  }
}

export function coverageAt(layers, minutes, n) {
  const countries = new Map()
  for (const {coverage,color,pressure,count} of layers) {
    for (const [country,history] of coverage(n)) {
      if (history[0].n>n) continue
      if (!countries.has(country)) countries.set(country, [])
      const t = Math.min(1,(minutes[n] - minutes[history[0].n])/180)
      countries.get(country).push({pressure,color,count,history,fade:t*t*(3-2*t)})
    }
  }
  return countries
}

// Relative parcel residence, not surface PM or a physical dispersion model.
// Group nearby samples before drawing. All weights refer to simulation time.
export function densityCells({history,count},minutes,n) {
  const cells = new Map()
  for (const sample of history) {
    const {lon,lat,n:i} = sample
    if (i>n) break
    const key = Math.round(lon*8)+','+Math.round(lat*8)
    const dt = i ? minutes[i]-minutes[i-1] : 0
    const weight = dt/count * (.12 + .88*Math.exp((minutes[i]-minutes[n])/360))
    if (!weight) continue
    if (!cells.has(key)) cells.set(key,{lon:0,lat:0,weight:0})
    const cell = cells.get(key)
    cell.weight += weight
    cell.lon += (lon-cell.lon)*weight/cell.weight
    cell.lat += (lat-cell.lat)*weight/cell.weight
  }
  return cells.values()
}
