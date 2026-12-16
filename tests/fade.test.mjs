import test from 'node:test'
import assert from 'node:assert/strict'
import {easeOut, smooth, fader, loadProgress} from '../frontend/fade.js'

test('easing curves start at 0, end at 1 and clamp outside', () => {
  for (const ease of [easeOut, smooth]) {
    assert.equal(ease(0), 0)
    assert.equal(ease(1), 1)
    assert.equal(ease(-1), 0)
    assert.equal(ease(2), 1)
  }
  // Ease-out moves fastest at the start.
  assert.ok(easeOut(0.25) > 0.25)
})

test('a fader eases to its target and then rests', () => {
  const f = fader(0)
  assert.equal(f.at(0), 0)
  assert.equal(f.busy(0), false)
  assert.equal(f.set(1, 100, 1000), true)
  assert.equal(f.set(1, 150, 1000), false, 'same target does not restart')
  assert.equal(f.at(100), 0)
  const mid = f.at(600)
  assert.ok(mid > 0.5 && mid < 1)
  assert.equal(f.busy(600), true)
  assert.equal(f.at(1100), 1)
  assert.equal(f.busy(1100), false)
})

test('retargeting mid-fade reverses from the current value', () => {
  const f = fader(0)
  f.set(1, 0, 400)
  const here = f.at(200)
  f.set(0, 200, 400)
  assert.equal(f.at(200), here)
  assert.ok(f.at(300) < here)
  assert.equal(f.at(600), 0)
})

test('a zero duration jumps, for reduced motion', () => {
  const f = fader(0)
  f.set(1, 10, 0)
  assert.equal(f.at(10), 1)
  assert.equal(f.busy(10), false)
})

test('download progress uses the size that matches the bytes read', () => {
  assert.equal(loadProgress(50, {contentLength: 100}), 0.5)
  assert.equal(loadProgress(400, {contentLength: 100, encoded: true, decodedSize: 800}), 0.5)
  assert.equal(loadProgress(400, {decodedSize: 800}), 0.5)
  assert.equal(loadProgress(10, {}), null)
  // A gzip data: URL has no length: unknown, never the decoded size.
  assert.equal(loadProgress(10, {gzipBody: true, decodedSize: 800}), null)
  assert.equal(loadProgress(25, {gzipBody: true, contentLength: 100, decodedSize: 800}), 0.25)
  assert.equal(loadProgress(500, {contentLength: 100}), 1)
})
