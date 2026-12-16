import versor from 'versor'

const vectors = new WeakMap()
const dot = (v, x, y, z) => v[0] * x + v[1] * y + v[2] * z

export function motionBands(bands) {
  // Keep the endpoints of each band. Dense curves are already sampled closely in time.
  return bands.map(({coordinates}, i) => coordinates.map(line => {
    // Thin only the faint corridor. The bright tails keep every sample while the camera moves.
    const stride = i === 0 ? 3 : 1
    const sampled = line.filter((_, j) => j % stride === 0 || j === line.length - 1)
    const xyz = new Float32Array(sampled.length * 3)
    sampled.forEach((point, j) => {
      if (!vectors.has(point)) vectors.set(point, versor.cartesian(point))
      xyz.set(vectors.get(point), j * 3)
    })
    return {xyz, line: {type: 'LineString', coordinates: sampled}}
  }))
}

export function motionProjector(ctx, projection, clippedPath) {
  const [x, y] = projection.translate(), radius = projection.scale()
  const facing = versor.cartesian(projection.invert([x, y]))
  const right = axis(x + radius / 2, y)
  const down = axis(x, y + radius / 2)

  // At half a radius the depth on the unit sphere is sqrt(3/4).
  function axis(px, py) {
    return versor.cartesian(projection.invert([px, py]))
      .map((v, i) => 2 * radius * (v - facing[i] * Math.sqrt(.75)))
  }

  return band => {
    for (const {xyz, line} of band) {
      let front = false, back = false
      for (let i = 0; i < xyz.length; i += 3) {
        if (dot(facing, xyz[i], xyz[i + 1], xyz[i + 2]) > 0) front = true
        else back = true
        if (front && back) break
      }
      if (!front) continue
      // Let D3 intersect the limb. On one hemisphere the short arcs stay on that side.
      if (back) {
        clippedPath(line)
        continue
      }
      ctx.moveTo(x + dot(right, xyz[0], xyz[1], xyz[2]), y + dot(down, xyz[0], xyz[1], xyz[2]))
      for (let i = 3; i < xyz.length; i += 3) {
        const a = xyz[i], b = xyz[i + 1], c = xyz[i + 2]
        ctx.lineTo(x + dot(right, a, b, c), y + dot(down, a, b, c))
      }
    }
  }
}
