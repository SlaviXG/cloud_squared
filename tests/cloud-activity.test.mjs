import {test} from 'node:test'
import assert from 'node:assert/strict'
import {summarize, backendLabel, experimentRows, rowLabel, formatSeconds, finishedAt, demoRecords, HOLD_MS, RECENT_MS, MAX_ROWS} from '../frontend/cloud-activity.js'

const NOW = Date.parse('2026-12-16T15:00:00Z')
const iso = ms => new Date(ms).toISOString()
const exp = (id, level, status, extra = {}) => ({experiment_id: id, pressure_hpa: level, parcels: 225, duration_hours: 75, status, ...extra})
const record = (status, experiments, progress = {}) => ({id: 'r1', specs: [], status, createdAt: iso(NOW - 5000),
  progress: {backend: 'modal', workers: 2, started_at: iso(NOW - 5000), experiments, ...progress}})

test('idle when nothing is running or recent', () => {
  assert.equal(summarize([], NOW).visible, false)
  assert.equal(summarize(undefined, NOW).poll, 'slow')
  const old = record('complete', [exp('a', 850, 'complete')], {finished_at: iso(NOW - 60000)})
  const view = summarize([old], NOW)
  assert.equal(view.visible, false)
  assert.equal(view.poll, 'slow')
  assert.equal(view.idle.name, 'Modal')
})

test('running batch maps statuses, counts and progress', () => {
  const view = summarize([record('running', [
    exp('a', 850, 'complete', {started_at: iso(NOW - 4000), compute_s: 0.19, container_s: 1.4}),
    exp('b', 700, 'running', {started_at: iso(NOW - 2500)}),
    exp('c', 850, 'queued'),
    exp('d', 700, 'weird')])], NOW)
  assert.equal(view.visible, true)
  assert.equal(view.phase, 'running')
  assert.equal(view.poll, 'fast')
  assert.equal(view.name, 'Modal')
  assert.equal(view.detail, '2 workers')
  assert.deepEqual(view.rows.map(r => r.status), ['complete', 'running', 'queued', 'running'])
  assert.equal(view.rows[0].detail, '1.4 s in container')
  assert.equal(view.rows[0].color, '#ffb35e')
  assert.equal(view.rows[1].color, '#5de3ee')
  assert.equal(view.rows[1].detail, '2.5 s')
  assert.equal(view.rows[2].detail, 'queued')
  assert.equal(view.complete, 1)
  assert.equal(view.progress, 0.25)
  assert.match(view.summary, /1 of 4 .*on Modal/)
})

test('completed batch holds briefly, then polling backs off', () => {
  const done = finishedMs => record('complete', [exp('a', 850, 'complete', {compute_s: 0.2})], {finished_at: iso(NOW - finishedMs)})
  const held = summarize([done(1000)], NOW)
  assert.equal(held.visible, true)
  assert.equal(held.phase, 'complete')
  assert.equal(held.rows[0].detail, '0.20 s compute')
  const fading = summarize([done(HOLD_MS + 200)], NOW)
  assert.equal(fading.visible, false)
  assert.equal(fading.poll, 'fast')
  assert.equal(summarize([done(RECENT_MS + 200)], NOW).poll, 'slow')
})

test('missing progress derives rows from specs and remembers finish time', () => {
  const specs = [{experiment_id: 'x', pressure_hpa: 700, initial_particles: [{}, {}, {}]}]
  const running = {id: 'old', specs, status: 'running', createdAt: iso(NOW - 1000)}
  const view = summarize([running], NOW)
  assert.equal(view.backend, 'unknown')
  assert.equal(view.name, 'Local')
  assert.equal(rowLabel(view.rows[0]), '700 hPa · 3 parcels')
  const seen = new Map()
  const complete = {...running, status: 'complete'}
  // A finished record first seen on load stays quiet.
  assert.equal(summarize([{...complete, id: 'older'}], NOW, seen).visible, false)
  summarize([running], NOW - 800, seen)
  assert.equal(summarize([complete], NOW, seen).visible, true)
  assert.equal(finishedAt(complete, seen, NOW + 999), NOW)
  assert.equal(summarize([complete], NOW + HOLD_MS + 1, seen).visible, false)
  // Without a memory an unstamped finished record is not shown.
  assert.equal(summarize([complete], NOW).visible, false)
})

test('fallback label carries the reason', () => {
  const label = backendLabel({backend: 'local', workers: 2, fallback_reason: 'no token'})
  assert.equal(label.name, 'Local fallback')
  assert.equal(label.fallback, true)
  assert.equal(label.reason, 'no token')
  assert.equal(label.detail, '')
  assert.deepEqual(backendLabel({backend: 'local', workers: 1}), {backend: 'local', name: 'Local', detail: '1 worker', fallback: false, reason: ''})
  const view = summarize([record('running', [exp('a', 850, 'running')], {backend: 'local', fallback_reason: 'no token'})], NOW)
  assert.match(view.summary, /Modal unavailable/)
})

test('failed batch shows the error', () => {
  const view = summarize([{...record('failed', [exp('a', 850, 'failed', {error: 'boom'})], {finished_at: iso(NOW - 100)}), error: 'boom'}], NOW)
  assert.equal(view.phase, 'failed')
  assert.equal(view.rows[0].title, 'boom')
  assert.match(view.summary, /boom/)
})

test('caps visible rows and reports the rest', () => {
  const many = Array.from({length: MAX_ROWS + 3}, (_, i) => exp('e' + i, i % 2 ? 700 : 850, 'running'))
  const view = summarize([record('running', many)], NOW)
  assert.equal(view.rows.length, MAX_ROWS)
  assert.equal(view.more, 3)
  assert.equal(view.total, MAX_ROWS + 3)
})

test('formats durations and demo records summarise', () => {
  assert.equal(formatSeconds(0.194), '0.19 s')
  assert.equal(formatSeconds(12.4), '12 s')
  assert.equal(formatSeconds(125), '2 min 05 s')
  for (const mode of ['running', 'complete', 'fallback', 'failed']) {
    assert.equal(summarize(demoRecords(mode, NOW, NOW), NOW).visible, true, mode)
  }
  assert.equal(summarize(demoRecords('idle', NOW, NOW), NOW).visible, false)
  assert.ok(experimentRows(demoRecords('loop', NOW + 3000, NOW)[0], NOW + 3000).some(r => r.status === 'running'))
})
