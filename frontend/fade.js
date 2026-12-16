// Time-based fades for canvas layers. Pure: callers pass the clock, so tests need no browser.

export const easeOut = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3)
export const smooth = t => {
  const u = Math.max(0, Math.min(1, t))
  return u * u * (3 - 2 * u)
}

// A value that eases towards its latest target. Retargeting mid-fade starts from the current
// value, so a quick off/on toggle reverses smoothly instead of jumping.
export function fader(value = 0) {
  let from = value, to = value, start = 0, duration = 0
  return {
    get target() { return to },
    at(now) {
      if (duration <= 0 || now >= start + duration) return to
      return from + (to - from) * easeOut((now - start) / duration)
    },
    busy(now) { return duration > 0 && now < start + duration && from !== to },
    // Returns true when the target changed.
    set(target, now, ms) {
      if (target === to) return false
      from = this.at(now)
      to = target
      start = now
      duration = Math.max(0, ms)
      return true
    },
  }
}

// Fraction of the download done, or null when the total is unknown.
// A body the browser decodes in transit (Content-Encoding) counts decoded bytes, so compare
// with the expected decoded size. A gzip body read as is counts against Content-Length only.
export function loadProgress(received, {contentLength = 0, encoded = false, gzipBody = false, decodedSize = 0} = {}) {
  const total = encoded ? decodedSize : gzipBody ? contentLength : contentLength || decodedSize
  if (!total) return null
  return Math.max(0, Math.min(1, received / total))
}
