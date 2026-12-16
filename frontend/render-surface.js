const FULL_PIXELS = 3840 * 2160
const MOTION_PIXELS = 1920 * 1080

// Keep a uniform CSS-to-device scale while limiting the area of each backing store.
export function surfaceSize(width, height, requestedRatio, moving = false) {
  const pixels = moving ? MOTION_PIXELS : FULL_PIXELS
  const ratio = Math.min(requestedRatio, Math.sqrt(pixels / (width * height)))
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio)),
    ratio,
  }
}

export function watchResolution(view, onChange) {
  // A resolution query only tracks the ratio it was created for. Re-arm on each change.
  const subscribe = () => {
    const query = view.matchMedia(`(resolution: ${view.devicePixelRatio}dppx)`)
    query.addEventListener('change', () => {
      subscribe()
      onChange()
    }, {once: true})
  }
  subscribe()
}
