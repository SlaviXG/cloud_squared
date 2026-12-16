// Display-only smoothing of stored trajectory points. The solver output is unchanged:
// the curve passes through every stored point and only fills the gaps between them.

// Unwrap longitudes so a path that crosses the antimeridian stays continuous.
function unwrap(positions) {
  const out = []
  for (const [lon, lat] of positions) {
    const prev = out.at(-1)
    out.push([prev ? prev[0] + ((lon - prev[0] + 540) % 360 - 180) : lon, lat])
  }
  return out
}

// Uniform Catmull-Rom suits trajectories because stored points are equally spaced in time.
function spline(p, i, t) {
  const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]
  const t2 = t * t, t3 = t2 * t
  return [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t +
    (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))
}

// Sparse runs such as the six-step ERA5 sample get more samples per step than dense ones.
export function samplesPerStep(segments) {
  return Math.max(1, Math.min(16, Math.ceil(240 / Math.max(1, segments))))
}

export function smoothTrajectory(positions, samples = samplesPerStep(positions.length - 1)) {
  const p = unwrap(positions)
  const dense = p.length ? [p[0]] : []
  for (let i = 0; i < p.length - 1; i++) {
    for (let s = 1; s < samples; s++) dense.push(spline(p, i, s / samples))
    dense.push(p[i + 1])
  }
  return {
    samples,
    dense,
    // Stored points up to step n, then the curve up to the playhead inside the next step.
    upTo(n, fraction = 0) {
      const coordinates = dense.slice(0, n * samples + 1)
      if (!fraction || n + 1 >= p.length) return {coordinates, head: p[n]}
      const head = spline(p, n, fraction)
      const inside = Math.floor(fraction * samples)
      coordinates.push(...dense.slice(n * samples + 1, n * samples + inside + 1), head)
      return {coordinates, head}
    },
  }
}
