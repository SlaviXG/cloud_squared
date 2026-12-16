import {test} from 'node:test'
import assert from 'node:assert/strict'
import {specCard, formatUtc, assistantTurn, errorText, freeBand, bandHeight, parseMarkdown, parseInline, mountChat} from '../frontend/chat.js'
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

test('chat anchors bottom-left above the footer and grows upward within the band', () => {
  // Toggle and panel bottom sit 14 px above the footer top; height fits under the header.
  const band = freeBand(205, 897, 980)
  assert.equal(band[1], 980 - 897 + 14)
  assert.equal(bandHeight(band, 980), 980 - 219 - 97)
  assert.equal(bandHeight([400, 400], 600), 160)
  assert.equal(bandHeight([400, 400], 600, 100), 100)
})

test('markdown subset parses bold, italic, code, lists and headings', () => {
  assert.deepEqual(parseInline('a **b** *c* `d`'), [
    {type: 'text', text: 'a '}, {type: 'strong', text: 'b'}, {type: 'text', text: ' '},
    {type: 'em', text: 'c'}, {type: 'text', text: ' '}, {type: 'code', text: 'd'}])
  assert.deepEqual(parseInline('snake_case_name'), [{type: 'text', text: 'snake_case_name'}])
  const tree = parseMarkdown('### Plan\nLine one\nline two\n\n- **850** hPa\n- 700 hPa\n\n1. Run\n2. Explain')
  assert.deepEqual(tree.map(b => b.type), ['h', 'p', 'ul', 'ol'])
  assert.deepEqual(tree[0].inlines, [{type: 'text', text: 'Plan'}])
  assert.deepEqual(tree[1].inlines.map(i => i.type), ['text', 'br', 'text'])
  assert.equal(tree[2].items.length, 2)
  assert.deepEqual(tree[2].items[0][0], {type: 'strong', text: '850'})
  assert.equal(tree[3].items[1][0].text, 'Explain')
})

test('markdown keeps HTML in model text as literal text', () => {
  const tree = parseMarkdown('<script>alert(1)</script> **<img src=x onerror=1>**')
  assert.deepEqual(tree, [{type: 'p', inlines: [
    {type: 'text', text: '<script>alert(1)</script> '}, {type: 'strong', text: '<img src=x onerror=1>'}]}])
  const types = new Set(parseMarkdown('# <b>x</b>\n- <a href=javascript:1>y</a>').flatMap(
    b => (b.items ? b.items.flat() : b.inlines).map(i => i.type)))
  assert.deepEqual([...types].sort(), ['text'])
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
