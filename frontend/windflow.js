import {surfaceSize} from './render-surface.js'

// ERA5 wind direction as thin flowing streaks over the speed layer and under the trails.
// Display only: the solver reads the NetCDF. Same header and int8 grid as windfield.js.
// Streaks move in screen time; the wind they follow is taken at the playback time.

const DEG = Math.PI / 180
const TAIL = 8 // points kept per streak, newest first
const BUCKETS = 4 // alpha steps along a tail
const MAX_PARTICLES = 2000
const PIXELS_PER_PARTICLE = 650 // screen area per streak where wind data is visible
const PIXELS_PER_MS = 0.2 // screen pixels per 60 fps frame per m/s, at any zoom
const COLOR = '235,245,255'
const ALPHA = 0.45
const WIDTH = 0.9
// A tail segment longer than this is not one frame of motion (at most 3 frames x 0.2 px x
// ~100 m/s = 60 px), so it is never drawn. Guards against any stale or wrapped point.
const MAX_SEGMENT = 80

// Sampler over the packed grid: bilinear in space, linear in time, hour clamped.
function makeSampler(header, data) {
  const {west, east, north, south, nx, ny} = header
  const hours = header.times_utc.length
  const scale = header.scale_ms
  const kx = (nx - 1) / (east - west), ky = (ny - 1) / (north - south)
  const plane = nx * ny * 2
  let a = 0, b = 0, f = 0
  return {
    setFrame(levelIndex, hour) {
      const h = Math.max(0, Math.min(hours - 1, Number.isFinite(hour) ? hour : 0))
      const t0 = Math.floor(h), t1 = Math.min(hours - 1, t0 + 1)
      a = (levelIndex * hours + t0) * plane
      b = (levelIndex * hours + t1) * plane
      f = h - t0
    },
    // Writes [u, v] m/s into out and returns true, or false outside the grid.
    at(lon, lat, out) {
      if (!(lon >= west && lon <= east && lat >= south && lat <= north)) return false
      const x = (lon - west) * kx, y = (north - lat) * ky
      let c = Math.floor(x), r = Math.floor(y)
      if (c > nx - 2) c = nx - 2
      if (r > ny - 2) r = ny - 2
      const fx = x - c, fy = y - r
      const i00 = (r * nx + c) * 2, i01 = i00 + 2, i10 = i00 + nx * 2, i11 = i10 + 2
      const w00 = (1 - fx) * (1 - fy), w01 = fx * (1 - fy), w10 = (1 - fx) * fy, w11 = fx * fy
      const ua = data[a + i00] * w00 + data[a + i01] * w01 + data[a + i10] * w10 + data[a + i11] * w11
      const va = data[a + i00 + 1] * w00 + data[a + i01 + 1] * w01 + data[a + i10 + 1] * w10 + data[a + i11 + 1] * w11
      if (f === 0) {
        out[0] = ua * scale; out[1] = va * scale
        return true
      }
      const ub = data[b + i00] * w00 + data[b + i01] * w01 + data[b + i10] * w10 + data[b + i11] * w11
      const vb = data[b + i00 + 1] * w00 + data[b + i01 + 1] * w01 + data[b + i10 + 1] * w10 + data[b + i11 + 1] * w11
      out[0] = (ua + (ub - ua) * f) * scale
      out[1] = (va + (vb - va) * f) * scale
      return true
    },
  }
}

// [u, v] in m/s at a lon/lat and fractional hour since times_utc[0], or null outside the grid.
export function sampleWind(header, data, levelIndex, hour, lon, lat) {
  const sampler = makeSampler(header, data)
  sampler.setFrame(levelIndex, hour)
  const out = [0, 0]
  return sampler.at(lon, lat, out) ? out : null
}

function cart(lonlat) {
  const l = lonlat[0] * DEG, p = lonlat[1] * DEG, c = Math.cos(p)
  return [c * Math.cos(l), c * Math.sin(l), Math.sin(p)]
}

function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function windFlow(header, buffer) {
  const {nx, ny, levels_hpa, times_utc, west, east, north, south} = header
  const data = new Int8Array(buffer)
  if (data.length !== nx * ny * levels_hpa.length * times_utc.length * 2)
    throw Error('Wind grid size does not match its header.')
  const sampler = makeSampler(header, data)
  const start = Date.parse(times_utc[0])
  const sinS = Math.sin(south * DEG), sinN = Math.sin(north * DEG)

  // Particle state. Tails are stored as unit vectors so they stay on the globe while it turns.
  const lon = new Float64Array(MAX_PARTICLES), lat = new Float64Array(MAX_PARTICLES)
  const age = new Int32Array(MAX_PARTICLES), life = new Int32Array(MAX_PARTICLES)
  const len = new Uint8Array(MAX_PARTICLES)
  const xyz = new Float32Array(MAX_PARTICLES * TAIL * 3)
  const sx = new Float32Array(MAX_PARTICLES * TAIL), sy = new Float32Array(MAX_PARTICLES * TAIL)
  const ok = new Uint8Array(MAX_PARTICLES * TAIL)
  const wind = new Float64Array(2)
  let head = 0, count = 0, fresh = true
  age.fill(1 << 30) // never spawned

  // Orthographic frame: screen (tx + r p, ty + r q) is c sqrt(1 - p² - q²) + ex p + ey q.
  let tx = 0, ty = 0, r = 1, width = 0, height = 0
  const c = [0, 0, 1], ex = [1, 0, 0], ey = [0, -1, 0]
  let key = '', sizingNeeded = true

  let canvas = null, layer = null, dpr = 0
  let last = 0, staticKey = ''

  function frame(projection, moving) {
    const rot = projection.rotate(), t = projection.translate(), s = projection.scale()
    const w = globalThis.innerWidth || 0, h = globalThis.innerHeight || 0
    const next = `${s} ${t[0]} ${t[1]} ${rot[0]} ${rot[1]} ${rot[2] || 0} ${w} ${h}`
    if (next === key && (!sizingNeeded || moving)) return
    key = next
    tx = t[0]; ty = t[1]; r = s; width = w; height = h
    const k = Math.sqrt(0.75)
    const cc = cart(projection.invert([tx, ty]))
    const px = cart(projection.invert([tx + 0.5 * r, ty]))
    const py = cart(projection.invert([tx, ty + 0.5 * r]))
    for (let i = 0; i < 3; i++) {
      c[i] = cc[i]
      ex[i] = (px[i] - cc[i] * k) / 0.5
      ey[i] = (py[i] - cc[i] * k) / 0.5
    }
    sizingNeeded = moving
    if (moving && count) return
    // Streak density follows the visible area that carries wind data.
    let hits = 0
    const grid = 16
    for (let j = 0; j < grid; j++) for (let i = 0; i < grid; i++)
      if (screenToLonLat((i + 0.5) * w / grid, (j + 0.5) * h / grid)) hits++
    const wanted = Math.min(MAX_PARTICLES, Math.round(hits / (grid * grid) * w * h / PIXELS_PER_PARTICLE))
    // Streaks dropped by a zoom or turn are killed. The tail ring head is shared, so a streak
    // left idle and then revived would join its new point to slots from an earlier life
    // anywhere on the globe: the long "teleport" lines seen while zooming.
    for (let i = wanted; i < count; i++) { len[i] = 0; age[i] = 1 << 30 }
    count = wanted
  }

  let outLon = 0, outLat = 0
  function screenToLonLat(x, y) {
    const p = (x - tx) / r, q = (y - ty) / r, d = 1 - p * p - q * q
    if (d <= 0.004) return false
    const z = Math.sqrt(d)
    const X = c[0] * z + ex[0] * p + ey[0] * q
    const Y = c[1] * z + ex[1] * p + ey[1] * q
    const Z = c[2] * z + ex[2] * p + ey[2] * q
    outLon = Math.atan2(Y, X) / DEG
    outLat = Math.asin(Math.max(-1, Math.min(1, Z))) / DEG
    return outLon >= west && outLon <= east && outLat >= south && outLat <= north
  }

  function onScreen(lo, la) {
    const l = lo * DEG, p = la * DEG, cp = Math.cos(p)
    const X = cp * Math.cos(l), Y = cp * Math.sin(l), Z = Math.sin(p)
    if (X * c[0] + Y * c[1] + Z * c[2] <= 0.06) return false
    const x = tx + r * (X * ex[0] + Y * ex[1] + Z * ex[2])
    const y = ty + r * (X * ey[0] + Y * ey[1] + Z * ey[2])
    return x >= 0 && x <= width && y >= 0 && y <= height
  }

  function spawn(i) {
    let found = false
    for (let k = 0; k < 4 && !found; k++)
      found = screenToLonLat(Math.random() * width, Math.random() * height)
    for (let k = 0; k < 4 && !found; k++) {
      // Area-uniform inside the lon/lat box.
      outLon = west + Math.random() * (east - west)
      outLat = Math.asin(sinS + Math.random() * (sinN - sinS)) / DEG
      found = onScreen(outLon, outLat)
    }
    lon[i] = outLon; lat[i] = outLat
    life[i] = 30 + Math.floor(Math.random() * 60)
    // A failed seed stays hidden for a few frames and then tries again.
    age[i] = found ? 0 : life[i] + TAIL - 4
    len[i] = found ? 1 : 0
    if (found) write(i)
    return found
  }

  function write(i) {
    const l = lon[i] * DEG, p = lat[i] * DEG, cp = Math.cos(p), o = (i * TAIL + head) * 3
    xyz[o] = cp * Math.cos(l); xyz[o + 1] = cp * Math.sin(l); xyz[o + 2] = Math.sin(p)
  }

  function step(steps) {
    // Degrees per frame per m/s, so a given wind moves the same pixels at any zoom.
    const f = PIXELS_PER_MS * steps / (r * DEG)
    head = (head + 1) % TAIL
    for (let i = 0; i < count; i++) {
      if (fresh) {
        if (spawn(i)) age[i] = Math.floor(Math.random() * life[i])
        continue
      }
      const a = ++age[i]
      if (a > life[i] + TAIL) {
        spawn(i)
        continue
      }
      if (len[i] === 0) continue
      // Past its life a streak stands still so its tail drains away instead of popping.
      if (a <= life[i]) {
        if (sampler.at(lon[i], lat[i], wind) && onScreen(lon[i], lat[i])) {
          const cl = Math.max(0.05, Math.cos(lat[i] * DEG))
          let lo = lon[i] + wind[0] * f / cl, la = lat[i] + wind[1] * f
          // Over a pole: come down the other side. Then wrap at the date line, so a global
          // grid keeps carrying the streak instead of stopping it at 180°.
          if (la > 90) { la = 180 - la; lo += 180 } else if (la < -90) { la = -180 - la; lo += 180 }
          lon[i] = lo - 360 * Math.floor((lo + 180) / 360)
          lat[i] = la
        } else age[i] = life[i]
      }
      write(i)
      if (len[i] < TAIL) len[i]++
    }
    fresh = false
  }

  function project(stride) {
    for (let i = 0; i < count; i += stride) {
      for (let j = 0; j < len[i]; j++) {
        const slot = (head - j + TAIL) % TAIL, o = (i * TAIL + slot) * 3, n = i * TAIL + j
        const X = xyz[o], Y = xyz[o + 1], Z = xyz[o + 2]
        ok[n] = X * c[0] + Y * c[1] + Z * c[2] > 0.02 ? 1 : 0
        sx[n] = tx + r * (X * ex[0] + Y * ex[1] + Z * ex[2])
        sy[n] = ty + r * (X * ey[0] + Y * ey[1] + Z * ey[2])
      }
    }
  }

  function strokeTails(g, stride) {
    g.lineWidth = WIDTH
    g.lineCap = 'butt' // a draining streak repeats its point; round caps would leave dots
    for (let b = 0; b < BUCKETS; b++) {
      // Segment j joins the j-th and (j+1)-th newest points.
      const j0 = Math.floor(b * (TAIL - 1) / BUCKETS), j1 = Math.floor((b + 1) * (TAIL - 1) / BUCKETS)
      if (j1 <= j0) continue
      g.strokeStyle = `rgba(${COLOR},${(ALPHA * (1 - b / BUCKETS)).toFixed(3)})`
      g.beginPath()
      for (let i = 0; i < count; i += stride) {
        const top = Math.min(j1, len[i] - 1), base = i * TAIL
        let pen = false
        for (let j = j0; j <= top; j++) {
          const n = base + j
          if (!ok[n]) { pen = false; continue }
          if (pen && Math.abs(sx[n] - sx[n - 1]) + Math.abs(sy[n] - sy[n - 1]) <= MAX_SEGMENT) g.lineTo(sx[n], sy[n])
          else { g.moveTo(sx[n], sy[n]); pen = true }
        }
      }
      g.stroke()
    }
  }

  // Short static arrows on a coarse screen grid for prefers-reduced-motion.
  function strokeArrows(g) {
    const gap = 34
    g.lineWidth = WIDTH
    g.lineCap = 'round'
    g.strokeStyle = `rgba(${COLOR},${ALPHA})`
    g.beginPath()
    for (let y = gap / 2; y < height; y += gap) for (let x = gap / 2; x < width; x += gap) {
      if (!screenToLonLat(x, y) || !sampler.at(outLon, outLat, wind)) continue
      const l = outLon * DEG, p = outLat * DEG, sl = Math.sin(l), cl = Math.cos(l), sp = Math.sin(p)
      // Wind as a tangent vector: u along east, v along north.
      const Wx = -sl * wind[0] - sp * cl * wind[1]
      const Wy = cl * wind[0] - sp * sl * wind[1]
      const Wz = Math.cos(p) * wind[1]
      let dx = Wx * ex[0] + Wy * ex[1] + Wz * ex[2], dy = Wx * ey[0] + Wy * ey[1] + Wz * ey[2]
      const speed = Math.hypot(wind[0], wind[1]), d = Math.hypot(dx, dy)
      if (d < 1e-6 || speed < 0.5) continue
      const half = Math.min(13, 3 + speed * 0.45) / 2
      dx /= d; dy /= d
      const x0 = x - dx * half, y0 = y - dy * half, x1 = x + dx * half, y1 = y + dy * half
      g.moveTo(x0, y0); g.lineTo(x1, y1)
      g.moveTo(x1 - dx * 3 - dy * 2, y1 - dy * 3 + dx * 2); g.lineTo(x1, y1)
      g.lineTo(x1 - dx * 3 + dy * 2, y1 - dy * 3 - dx * 2)
    }
    g.stroke()
  }

  function surface(moving) {
    if (!canvas) {
      canvas = document.createElement('canvas')
      layer = canvas.getContext('2d')
    }
    const requested = globalThis.devicePixelRatio || 1
    const {width: w, height: h, ratio} = surfaceSize(width, height, moving ? Math.min(requested, 1) : requested, moving)
    if (canvas.width !== w || canvas.height !== h) {
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h
      dpr = 0
    }
    if (dpr !== ratio) {
      dpr = ratio
      layer.setTransform(dpr, 0, 0, dpr, 0, 0)
      staticKey = ''
    }
    return layer
  }

  return {
    header,
    // ctx is the main 2D context in CSS pixels. The streaks are drawn on a private canvas
    // and copied with one drawImage, so any globalCompositeOperation on ctx applies to them as a whole.
    draw(ctx, projection, {level = 850, date, moving = false} = {}) {
      const index = levels_hpa.indexOf(level)
      if (index < 0 || !date) return
      const hour = (+date - start) / 3600000
      sampler.setFrame(index, hour)
      frame(projection, moving)
      if (!width || !height) return
      const g = surface(moving)
      if (reducedMotion()) {
        const next = `${key} ${index} ${Math.round(hour * 10)}`
        if (next !== staticKey) {
          staticKey = next
          g.clearRect(0, 0, width, height)
          strokeArrows(g)
        }
      } else {
        staticKey = ''
        const now = typeof performance === 'object' ? performance.now() : Date.now()
        const elapsed = now - last
        // Reproject every frame with the camera. Advance the simulation less often during gestures.
        if (!moving || !last || elapsed >= 30) {
          const steps = last ? Math.max(0.25, Math.min(3, elapsed / (1000 / 60))) : 1
          last = now
          step(steps)
        }
        const stride = moving ? 3 : 1
        project(stride)
        g.clearRect(0, 0, width, height)
        strokeTails(g, stride)
      }
      ctx.drawImage(canvas, 0, 0, width, height)
    },
    // Respawn every streak, for example after a new dataset or a large camera jump.
    reset() {
      fresh = true
      key = ''
      staticKey = ''
      last = 0
      len.fill(0)
      age.fill(1 << 30)
    },
  }
}
