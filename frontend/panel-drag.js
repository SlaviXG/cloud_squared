// Position a floating tool within the viewport, even after its content grows.
export function constrain(x, y, width, height, viewportWidth, viewportHeight) {
  const clamp = (value, available) => {
    const inset = Math.max(0, Math.min(10, available / 2))
    return Math.max(inset, Math.min(value, available - inset))
  }
  return [clamp(x, viewportWidth - width), clamp(y, viewportHeight - height)]
}

export function makeDraggable(panel, handle) {
  let drag, position
  function place(x, y) {
    const {width, height} = panel.getBoundingClientRect()
    position = constrain(x, y, width, height, window.innerWidth, window.innerHeight)
    panel.style.left = position[0] + 'px'
    panel.style.top = position[1] + 'px'
    panel.style.right = 'auto'
  }
  function fit() {
    if (!panel.hidden && position) place(...position)
  }
  handle.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary || e.target.closest('button')) return
    const box = panel.getBoundingClientRect()
    handle.setPointerCapture(e.pointerId)
    drag = {id:e.pointerId, dx:e.clientX-box.left, dy:e.clientY-box.top}
    handle.classList.add('dragging')
  }
  handle.onpointermove = e => {
    if (drag?.id === e.pointerId) place(e.clientX-drag.dx, e.clientY-drag.dy)
  }
  handle.onlostpointercapture = handle.onpointercancel = handle.onpointerup = e => {
    if (drag?.id !== e.pointerId) return
    drag = null
    handle.classList.remove('dragging')
  }
  handle.onkeydown = e => {
    if (e.target !== handle) return
    const delta = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
    if (!delta) return
    e.preventDefault()
    const {left, top} = panel.getBoundingClientRect()
    const step = e.shiftKey ? 60 : 12
    place(left+step*delta[0],top+step*delta[1])
  }
  handle.ondblclick = e => {
    if (e.target.closest('button')) return
    position = null
    panel.style.removeProperty('left')
    panel.style.removeProperty('right')
    panel.style.removeProperty('top')
  }
  window.addEventListener('resize',fit)
  if (window.ResizeObserver) new window.ResizeObserver(fit).observe(panel)
  return fit
}
