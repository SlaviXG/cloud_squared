import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, readFileSync} from 'node:fs'
import {sampleWind, windFlow} from '../frontend/windflow.js'

// 3 x 2 grid over 0–2°E, 10–11°N, two levels, two hours. Value = step count, scale 0.5 m/s.
function tiny() {
  const header = {
    levels_hpa: [850, 700], times_utc: ['2024-03-28T12:00:00Z', '2024-03-28T13:00:00Z'],
    west: 0, east: 2, north: 11, south: 10, nx: 3, ny: 2, scale_ms: 0.5,
  }
  const data = new Int8Array(2 * 2 * 2 * 3 * 2)
  const put = (level, hour, row, col, u, v) => {
    const i = ((((level * 2 + hour) * 2 + row) * 3) + col) * 2
    data[i] = u; data[i + 1] = v
  }
  for (let level = 0; level < 2; level++) for (let hour = 0; hour < 2; hour++)
    for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++)
      put(level, hour, row, col, col * 4 + row * 2 + hour * 20 + level * 60, -(col + 1))
  return {header, data}
}

test('sampleWind reads grid nodes in m/s', () => {
  const {header, data} = tiny()
  // Row 0 is north (11°N), column 0 is west.
  assert.deepEqual(sampleWind(header, data, 0, 0, 0, 11), [0, -0.5])
  assert.deepEqual(sampleWind(header, data, 0, 0, 2, 10), [5, -1.5])
  assert.deepEqual(sampleWind(header, data, 1, 1, 1, 11), [42, -1])
})

test('sampleWind is bilinear in space and linear in time', () => {
  const {header, data} = tiny()
  // Centre of the west cell: mean of u steps 0, 4, 2, 6 = 3 -> 1.5 m/s; v steps -1, -2 -> -0.75.
  assert.deepEqual(sampleWind(header, data, 0, 0, 0.5, 10.5), [1.5, -0.75])
  // A quarter hour adds a quarter of 20 steps = 5 steps = 2.5 m/s.
  assert.deepEqual(sampleWind(header, data, 0, 0.25, 0.5, 10.5), [4, -0.75])
})

test('sampleWind clamps the hour and returns null outside the grid', () => {
  const {header, data} = tiny()
  assert.deepEqual(sampleWind(header, data, 0, -3, 1, 11), sampleWind(header, data, 0, 0, 1, 11))
  assert.deepEqual(sampleWind(header, data, 0, 9, 1, 11), sampleWind(header, data, 0, 1, 1, 11))
  assert.equal(sampleWind(header, data, 0, 0, -0.01, 10.5), null)
  assert.equal(sampleWind(header, data, 0, 0, 1, 11.01), null)
  assert.equal(sampleWind(header, data, 0, 0, 2.5, 10.5), null)
})

// Minimal stand-in for d3.geoOrthographic: only rotate, translate, scale and invert are used.
function orthographic() {
  let rot = [0, 0, 0], t = [480, 250], k = 250
  const D = Math.PI / 180
  const p = {
    rotate(v) { if (!v) return rot.slice(); rot = [v[0], v[1], v[2] || 0]; return p },
    translate(v) { if (!v) return t.slice(); t = v.slice(); return p },
    scale(v) { if (v === undefined) return k; k = v; return p },
    invert([x, y]) {
      const X = (x - t[0]) / k, Y = (t[1] - y) / k, rho = Math.hypot(X, Y)
      const l0 = -rot[0] * D, f0 = -rot[1] * D
      if (rho === 0) return [l0 / D, f0 / D]
      const c = Math.asin(Math.min(1, rho)), sc = Math.sin(c), cc = Math.cos(c)
      const lat = Math.asin(cc * Math.sin(f0) + Y * sc * Math.cos(f0) / rho)
      const lon = l0 + Math.atan2(X * sc, rho * Math.cos(f0) * cc - Y * Math.sin(f0) * sc)
      return [lon / D, lat / D]
    },
  }
  return p
}

function fakeContext() {
  const calls = {lineTo: 0, drawImage: 0}
  return {
    calls,
    setTransform() {}, clearRect() {}, beginPath() {}, moveTo() {}, stroke() {},
    lineTo() { calls.lineTo++ },
    drawImage() { calls.drawImage++ },
  }
}

test('windFlow animates streaks on a synthetic field and skips the far side', {skip: !globalThis.process}, () => {
  const {header, data} = tiny()
  const big = {...header, west: -20, east: 25, north: 55, south: 20, nx: 3, ny: 2}
  const layer = fakeContext()
  globalThis.document = {createElement: () => ({width: 0, height: 0, getContext: () => layer})}
  globalThis.innerWidth = 1280; globalThis.innerHeight = 800
  try {
    const flow = windFlow(big, data.buffer)
    const projection = orthographic().rotate([-5, -37]).scale(1400).translate([640, 400])
    const ctx = fakeContext()
    const date = new Date('2024-03-28T12:30:00Z')
    for (let i = 0; i < 20; i++) flow.draw(ctx, projection, {level: 850, date})
    assert.equal(ctx.calls.drawImage, 20)
    assert.ok(layer.calls.lineTo > 1000, `few streaks: ${layer.calls.lineTo}`)
    projection.rotate([150, 0]) // data on the far side: nothing to draw
    layer.calls.lineTo = 0
    for (let i = 0; i < 5; i++) flow.draw(ctx, projection, {level: 850, date})
    assert.equal(layer.calls.lineTo, 0)
    flow.reset()
    flow.draw(ctx, projection, {level: 925, date}) // unknown level is ignored
  } finally {
    delete globalThis.document
  }
})

const sample = '/private/tmp/claude-501/s/652222549708/scratchpad/t/era5-easter-2024-regional.wind'
test('sampleWind reads the regional ERA5 sample', {skip: !existsSync(`${sample}.json`)}, () => {
  const header = JSON.parse(readFileSync(`${sample}.json`, 'utf8'))
  const data = new Int8Array(readFileSync(`${sample}.bin`).buffer.slice(0))
  assert.equal(data.length, header.nx * header.ny * header.levels_hpa.length * header.times_utc.length * 2)
  let max = 0
  for (const level of [0, 1]) for (let lat = header.south; lat <= header.north; lat += 2.5)
    for (let lon = header.west; lon <= header.east; lon += 2.5) {
      const w = sampleWind(header, data, level, 12.5, lon, lat)
      assert.ok(w && Number.isFinite(w[0]) && Number.isFinite(w[1]))
      max = Math.max(max, Math.hypot(...w))
    }
  assert.ok(max > 3 && max <= header.max_speed_ms + 1e-9, `max ${max}`)
  assert.equal(sampleWind(header, data, 0, 0, header.east + 1, header.north), null)
})

// Global 90° grid with a uniform wind, like the global ERA5 header (wrap column at ±180).
function globalField(u, v) {
  const header = {
    levels_hpa: [850], times_utc: ['2024-03-28T12:00:00Z', '2024-03-28T13:00:00Z'],
    west: -180, east: 180, north: 90, south: -90, nx: 5, ny: 3, scale_ms: 0.5,
  }
  const data = new Int8Array(2 * 5 * 3 * 2)
  for (let i = 0; i < data.length; i += 2) { data[i] = u * 2; data[i + 1] = v * 2 }
  return {header, data}
}

// Records every drawn segment so long jumps across the screen can be measured.
function recordingContext() {
  const segments = []
  let x = 0, y = 0
  return {
    segments,
    setTransform() {}, clearRect() {}, beginPath() {}, stroke() {}, drawImage() {},
    moveTo(a, b) { x = a; y = b },
    lineTo(a, b) { segments.push([x, y, a, b]); x = a; y = b },
  }
}

const longest = segments => segments.reduce((m, [a, b, c, d]) => Math.max(m, Math.hypot(c - a, d - b)), 0)

function withFlow(field, run) {
  const layer = recordingContext()
  globalThis.document = {createElement: () => ({width: 0, height: 0, getContext: () => layer})}
  globalThis.innerWidth = 1280; globalThis.innerHeight = 800
  try {
    run(windFlow(field.header, field.data.buffer), layer, new Date('2024-03-28T12:30:00Z'))
  } finally {
    delete globalThis.document
  }
}

test('windFlow never draws long jumps while zooming and turning', {skip: !globalThis.process}, () => {
  withFlow(globalField(30, 10), (flow, layer, date) => {
    const projection = orthographic().rotate([-5, -37]).scale(600).translate([640, 400])
    const ctx = fakeContext()
    let worst = 0, drawn = 0
    for (let i = 0; i < 400; i++) {
      // Zooming changes the streak count; turning moves the visible hemisphere.
      projection.scale([600, 250, 900, 400][Math.floor(i / 7) % 4]).rotate([-5 + i * 0.7, -37 + (i % 50) * 0.3])
      layer.segments.length = 0
      flow.draw(ctx, projection, {level: 850, date})
      worst = Math.max(worst, longest(layer.segments))
      drawn += layer.segments.length
    }
    assert.ok(drawn > 10000, `few streaks: ${drawn}`)
    assert.ok(worst < 80, `segment of ${worst.toFixed(1)} px`)
  })
})

test('windFlow carries streaks across the date line', {skip: !globalThis.process}, () => {
  // Centred on 180°, a west wind moves streaks rightwards across the screen centre. Tails are
  // drawn newest first, so a moving segment runs from larger to smaller x. Just east of the
  // centre, streaks that crossed the date line should be as dense as just west of it.
  withFlow(globalField(40, 0), (flow, layer, date) => {
    const projection = orthographic().rotate([-180, 0]).scale(800).translate([640, 400])
    let east = 0, west = 0
    for (let i = 0; i < 100; i++) {
      layer.segments.length = 0
      flow.draw(fakeContext(), projection, {level: 850, date})
      assert.ok(longest(layer.segments) < 80)
    }
    for (const [a, , c] of layer.segments) {
      if (a - c <= 0.5) continue
      if (c >= 640 && a < 720) east++
      if (a < 640 && c >= 560) west++
    }
    assert.ok(west > 200, `few streaks: ${west}`)
    assert.ok(east > west * 0.8, `east of the date line ${east}, west ${west}`)
  })
})

test('windFlow streaks pass over a pole without jumps', {skip: !globalThis.process}, () => {
  withFlow(globalField(20, 40), (flow, layer, date) => {
    const projection = orthographic().rotate([0, -90]).scale(500).translate([640, 400])
    let worst = 0, drawn = 0
    for (let i = 0; i < 200; i++) {
      layer.segments.length = 0
      flow.draw(fakeContext(), projection, {level: 850, date})
      worst = Math.max(worst, longest(layer.segments))
      drawn += layer.segments.length
    }
    assert.ok(drawn > 5000, `few streaks: ${drawn}`)
    assert.ok(worst < 80, `segment of ${worst.toFixed(1)} px`)
  })
})
