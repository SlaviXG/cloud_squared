import assert from 'node:assert/strict'
import test from 'node:test'
import {surfaceSize, watchResolution} from '../frontend/render-surface.js'

test('large displays stay within 4K per backing surface', () => {
  for (const [width, height, dpr, ratio] of [[1920, 1080, 2, 2], [2560, 1440, 2, 1.5], [3840, 2160, 1, 1]]) {
    assert.deepEqual(surfaceSize(width, height, dpr), {width: 3840, height: 2160, ratio})
  }
  assert.deepEqual(surfaceSize(1600, 1000, 2), {width: 3200, height: 2000, ratio: 2})
  const ultrawide = surfaceSize(3440, 1440, 2)
  assert.ok(ultrawide.width * ultrawide.height <= 3840 * 2160)
})

test('camera motion keeps a 1080p pixel budget at large sizes', () => {
  assert.deepEqual(surfaceSize(3840, 2160, 1, true), {width: 1920, height: 1080, ratio: .5})
  assert.deepEqual(surfaceSize(2560, 1440, 1, true), {width: 1920, height: 1080, ratio: .75})
  assert.deepEqual(surfaceSize(1600, 1000, 1, true), {width: 1600, height: 1000, ratio: 1})
})

test('resolution listener re-arms for each display move', () => {
  const subscriptions = []
  const view = {
    devicePixelRatio: 2,
    matchMedia(query) {
      const media = new EventTarget()
      subscriptions.push({media, query})
      return media
    },
  }
  let changes = 0
  watchResolution(view, () => changes++)
  for (const [index, dpi] of [[0, 1], [1, 1.5], [2, 2]]) {
    view.devicePixelRatio = dpi
    subscriptions[index].media.dispatchEvent(new Event('change'))
    subscriptions[index].media.dispatchEvent(new Event('change'))
    assert.equal(changes, index + 1)
    assert.equal(subscriptions.at(-1).query, `(resolution: ${dpi}dppx)`)
  }
})
