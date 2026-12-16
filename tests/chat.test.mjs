import {test} from 'node:test'
import assert from 'node:assert/strict'
import {specCard, formatUtc, assistantTurn, errorText, freeBand, mountChat} from '../frontend/chat.js'
import {planRoute} from '../frontend/plan-route.js'

const spec = {
  experiment_id: 'dust-fwd-850', pressure_hpa: 850, direction: 'forward',
  dataset_id: 'era5-easter-2024-regional', release_time_utc: '2024-03-27T15:00:00Z',
  duration_hours: 72, step_minutes: 30, integrator: 'rk2', seed: 0,
  initial_particles: [{id: 'p0', lon_deg: 0, lat_deg: 30}, {id: 'p1', lon_deg: 1, lat_deg: 30}]
}

test('spec card shows level, badge, anchor and counts', () => {
  const card = specCard(spec)
  assert.equal(card.level, '850 hPa')
  assert.equal(card.badge, 'ERA5')
  assert.equal(card.anchor, '27 Mar 2024 15:00 UTC')
  assert.equal(card.parcels, '2 parcels')
  const back = specCard({...spec, direction: 'backward', dataset_id: 'synthetic-playback',
    release_time_utc: undefined, arrival_time_utc: '2024-03-30T06:30:00Z'})
  assert.equal(back.badge, 'SYNTHETIC')
  assert.equal(back.anchorLabel, 'Arrival')
  assert.equal(back.anchor, '30 Mar 2024 06:30 UTC')
})

test('helpers format history and errors', () => {
  assert.equal(formatUtc(undefined), '—')
  assert.equal(assistantTurn('Hi'), 'Hi')
  assert.match(assistantTurn('Plan', [spec]), /\[Proposed: dust-fwd-850: 850 hPa forward/)
  assert.match(errorText('No ANTHROPIC_API_KEY is set.'), /works without it/)
})

test('chat sits in the band between header and footer', () => {
  assert.deepEqual(freeBand(205, 897, 980), [219, 97])
  assert.deepEqual(freeBand(undefined, undefined, 980), [200, 120])
  assert.deepEqual(freeBand(100, 1200, 980), [114, 14])
})

test('mountChat is a no-op on file:// pages', () => {
  globalThis.location = {protocol: 'file:'}
  try { assert.equal(mountChat({}), null) } finally { delete globalThis.location }
})

test('plan route ignores other paths and rejects bad requests', async () => {
  const route = planRoute({root: '/nonexistent/'})
  let nextCalled = false
  await route({url: '/api/runs'}, {}, () => { nextCalled = true })
  assert.ok(nextCalled)
  const res = {headers: {}, setHeader(k, v) { this.headers[k] = v }, end(body) { this.body = body }}
  await route({url: '/api/plan', method: 'GET', headers: {}}, res, () => {})
  assert.equal(res.statusCode, 403)
})
