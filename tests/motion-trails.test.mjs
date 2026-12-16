import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import test from 'node:test'
import {motionBands, motionProjector} from '../frontend/motion-trails.js'

const require = createRequire(new URL('../frontend/package.json', import.meta.url))
const {geoOrthographic, geoPath} = await import(require.resolve('d3-geo'))
const batch = (...coordinates) => ({type: 'MultiLineString', coordinates})

test('motion trails preserve band endpoints and follow the camera including roll', () => {
  const projection = geoOrthographic().translate([350, 410]).rotate([-8, -35, 25]).scale(1600)
  const line = Array.from({length: 14}, (_, i) => [i, 32 + i / 2])
  const [band] = motionBands([batch(line)])
  // The faint corridor keeps every third sample plus the end.
  assert.deepEqual(band[0].line.coordinates, [line[0], line[3], line[6], line[9], line[12], line.at(-1)])

  const points = []
  const ctx = {moveTo: (...point) => points.push(point), lineTo: (...point) => points.push(point)}
  motionProjector(ctx, projection, () => assert.fail('a front-side trail should project directly'))(band)
  assert.equal(points.length, 6)
  band[0].line.coordinates.forEach((point, i) => {
    const [x, y] = projection(point)
    assert.ok(Math.hypot(x - points[i][0], y - points[i][1]) < .001)
  })
})

test('motion trails delegate limb crossings to D3 and skip the far hemisphere', () => {
  const projection = geoOrthographic().translate([0, 0]).scale(100)
  const crossing = [[80, 0], [110, 0]]
  const farSide = [[170, 0], [-170, 0]]
  const [band] = motionBands([batch(crossing, farSide)])
  const commands = []
  const ctx = {
    moveTo: (x, y) => commands.push([x, y]),
    lineTo: (x, y) => commands.push([x, y]),
  }
  const path = geoPath(projection, ctx)
  const clipped = []
  motionProjector(ctx, projection, line => { clipped.push(line); path(line) })(band)

  assert.deepEqual(clipped.map(line => line.coordinates), [crossing])
  assert.ok(commands[0][0] < 100)
  assert.ok(Math.abs(commands.at(-1)[0] - 100) < .001)
})
