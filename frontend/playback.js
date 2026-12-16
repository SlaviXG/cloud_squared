// A comparison shares an anchor and a time grid. Interrupted paths are prefixes.
export function preparePlayback(runs) {
  const paths = runs.flatMap(run => run.trajectories)
  const longest = paths.reduce((best, path) =>
    path.points.length > best.length ? path.points : best, [])
  const interrupted = paths.filter(path => path.status !== 'complete').length
  const stamps = longest.map(p => p.time_utc)
  const minutes = stamps.map(stamp => Math.abs(Date.parse(stamp) - Date.parse(stamps[0])) / 60000)
  const forward = runs[0].direction === 'forward'
  for (const run of runs) {
    if (run.direction !== runs[0].direction || run.data_kind !== runs[0].data_kind)
      throw new Error('Select the same direction and data kind for both pressure levels.')
    for (const path of run.trajectories) {
      if (path.points.some((p, i) => p.time_utc !== stamps[i]))
        throw new Error('Pressure levels must use the same start time and time steps.')
    }
  }
  if (minutes.some((m, i) => !Number.isFinite(m) || (i &&
      (forward ? Date.parse(stamps[i]) <= Date.parse(stamps[i - 1])
               : Date.parse(stamps[i]) >= Date.parse(stamps[i - 1])))))
    throw new Error('Trajectory timestamps do not match the experiment direction.')
  const last = Math.max(0, stamps.length - 1)
  function nearest(target) {
    let lo = 0, hi = last
    while (lo < hi) {
      const i = (lo + hi) >> 1
      if (minutes[i] < target) lo = i + 1
      else hi = i
    }
    return lo && target - minutes[lo - 1] < minutes[lo] - target ? lo - 1 : lo
  }
  function positionAt(elapsed) {
    // Split a continuous playhead into the stored step before it and the share of the next step.
    const index = nearest(elapsed)
    const left = index > 0 && minutes[index] > elapsed ? index - 1 : index
    const span = left < last ? minutes[left + 1] - minutes[left] : 0
    return {index:left, fraction:span ? Math.min(1, Math.max(0, (elapsed - minutes[left]) / span)) : 0}
  }
  const label = runs[0].data_kind === 'historical' ? 'Historical winds' : 'Synthetic winds'
  const source = !longest.length ? 'No valid paths' : interrupted ? label + ' · ' + interrupted + ' stopped' : label
  return {origin:longest[0], stamps, minutes, last, nearest, positionAt, source}
}
