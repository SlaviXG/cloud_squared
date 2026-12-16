import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {test} from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {applyProgress, experimentRoutes} from '../frontend/experiment-routes.js'

const fixture = name => JSON.parse(readFileSync(
  new URL('../contracts/fixtures/850.forward.' + name + '.json', import.meta.url)))
const spec = fixture('spec')
const result = fixture('result')

function storage(t) {
  const directory = mkdtempSync(join(tmpdir(), 'cloud2-runs-'))
  t.after(() => rmSync(directory, {recursive:true, force:true}))
  return directory
}

function submission() {
  const id = randomUUID()
  return {id, specs:[{...spec, experiment_id:id + '-850'}]}
}

async function request(routes, path, body, headers = {}, method) {
  const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : [])
  req.url = '/api/experiments' + path
  req.method = method ?? (body ? 'POST' : 'GET')
  req.headers = {
    host:'127.0.0.1:5173', origin:'http://127.0.0.1:5173',
    'content-type':'application/json', ...headers
  }
  const res = {
    statusCode:200,
    writeHead(status) { this.statusCode = status },
    end(json) { this.body = JSON.parse(json) }
  }
  await routes(req, res, () => assert.fail('Unhandled route ' + req.url))
  return {status:res.statusCode, body:res.body}
}

async function waitForOutcome(routes, id) {
  const deadline = performance.now() + 2000
  do {
    const {status, body} = await request(routes, '/' + id)
    assert.equal(status, 200)
    if (body.status !== 'running') return body
    await delay(5)
  } while (performance.now() < deadline)
  assert.fail('Experiment stayed in the running state')
}

test('concurrent retries share one run and preserve the original results across restarts', async t => {
  const directory = storage(t)
  const plan = submission()
  const path = '/' + plan.id
  let finish
  const pending = new Promise(resolve => { finish = resolve })
  const run = t.mock.fn(async () => pending)
  const routes = experimentRoutes({directory, run})
  const responses = await Promise.all([request(routes, '', plan), request(routes, '', plan)])
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 202])
  for (const {body} of responses) {
    assert.equal(body.id, plan.id)
    assert.equal(body.status, 'running')
    assert.deepEqual(body.specs, plan.specs)
  }
  assert.equal((await request(routes, path + '/result')).status, 409)
  assert.equal((await request(routes, '', submission())).status, 429)
  const conflict = {...plan, specs:[{...plan.specs[0], duration_hours:12}]}
  assert.equal((await request(routes, '', conflict)).status, 409)

  const results = [{...result, experiment_id:plan.specs[0].experiment_id}]
  finish(results)
  const completed = await waitForOutcome(routes, plan.id)
  assert.equal(completed.status, 'complete')
  assert.deepEqual(completed.specs, plan.specs)
  const restarted = experimentRoutes({directory, run})
  assert.deepEqual(await request(restarted, '', plan), {status:200, body:completed})
  assert.deepEqual(await request(restarted, path + '/result'), {status:200, body:results})
  assert.equal(run.mock.callCount(), 1)
  assert.deepEqual(run.mock.calls[0].arguments[0], plan.specs)
})

test('failed jobs retain their inputs and error, newest first, without a result', async t => {
  const directory = storage(t)
  const run = async () => { throw new Error('Simulation failed') }
  const routes = experimentRoutes({directory, run})
  t.mock.timers.enable({apis:['Date'], now:Date.UTC(2024, 2, 28)})
  const jobs = [submission(), submission()]
  for (const plan of jobs) {
    t.mock.timers.tick(1000)
    const reply = await request(routes, '', plan, {host:'localhost:5173', origin:'http://localhost:5173'})
    assert.equal(reply.status, 202)
    const record = await waitForOutcome(routes, plan.id)
    assert.equal(record.status, 'failed')
    assert.ok(record.error)
    assert.deepEqual(record.specs, plan.specs)
  }
  const restarted = experimentRoutes({directory, run})
  const list = await request(restarted, '')
  assert.equal(list.status, 200)
  assert.deepEqual(list.body.map(record => record.id), [jobs[1].id, jobs[0].id])
  assert.equal((await request(restarted, '/' + jobs[0].id + '/result')).status, 409)
})

test('only same-origin loopback JSON submissions can start work', async t => {
  const run = t.mock.fn()
  const routes = experimentRoutes({directory:storage(t), run})
  for (const [headers, expected] of [
    [{origin:'http://127.0.0.1:1234'}, 403],
    [{host:'example.org:5173', origin:'http://example.org:5173'}, 403],
    [{'content-type':'text/plain'}, 415]
  ]) {
    const {status} = await request(routes, '', submission(), headers)
    assert.equal(status, expected)
  }
  assert.equal(run.mock.callCount(), 0)
  assert.deepEqual((await request(routes, '')).body, [])
})

test('a run interrupted by server restart is marked failed without automatic replay', async t => {
  const directory = storage(t)
  const plan = submission()
  const run = t.mock.fn(() => new Promise(() => {}))
  const routes = experimentRoutes({directory, run})
  assert.equal((await request(routes, '', plan)).status, 202)
  const restarted = experimentRoutes({directory, run})
  const record = await request(restarted, '/' + plan.id)
  assert.equal(record.body.status, 'failed')
  assert.ok(record.body.error)
  assert.deepEqual(await request(restarted, '', plan), record)
  assert.equal(run.mock.callCount(), 1)
})

test('dispatcher progress events update the polled record live', async t => {
  const directory = storage(t)
  const plan = submission()
  const experimentId = plan.specs[0].experiment_id
  let emit, finish
  const started = new Promise(resolve => { emit = resolve })
  const pending = new Promise(resolve => { finish = resolve })
  const routes = experimentRoutes({directory, run: async (specs, onProgress) => {
    emit(onProgress)
    await pending
    return [{...result, experiment_id: experimentId}]
  }})
  assert.equal((await request(routes, '', plan)).status, 202)
  const onProgress = await started
  let body = (await request(routes, '/' + plan.id)).body
  assert.equal(body.progress.experiments[0].status, 'queued')
  assert.equal(body.progress.experiments[0].parcels, spec.initial_particles.length)

  onProgress({event:'backend', backend:'modal', workers:1})
  onProgress({event:'experiment', experiment_id:experimentId, status:'running', at:'2026-12-16T14:00:00.000Z'})
  body = (await request(routes, '/' + plan.id)).body
  assert.equal(body.progress.backend, 'modal')
  assert.equal(body.progress.workers, 1)
  assert.equal(body.progress.experiments[0].status, 'running')

  onProgress({event:'fallback', reason:'Modal lookup failed'})
  onProgress({event:'backend', backend:'local', workers:1})
  body = (await request(routes, '/' + plan.id)).body
  assert.equal(body.progress.backend, 'local')
  assert.equal(body.progress.fallback_reason, 'Modal lookup failed')
  assert.equal(body.progress.experiments[0].status, 'queued')
  assert.equal(body.progress.experiments[0].started_at, undefined)

  onProgress({event:'experiment', experiment_id:experimentId, status:'complete', compute_s:0.2, container_s:1.1})
  onProgress('not an event')
  finish()
  body = await waitForOutcome(routes, plan.id)
  assert.equal(body.status, 'complete')
  assert.equal(body.progress.experiments[0].status, 'complete')
  assert.equal(body.progress.experiments[0].compute_s, 0.2)
  assert.equal(body.progress.experiments[0].container_s, 1.1)
  assert.ok(body.progress.finished_at)
})

test('saved runs can be deleted locally, but not while running or cross-origin', async t => {
  const directory = storage(t)
  let finish
  const routes = experimentRoutes({directory, run: () => new Promise(resolve => { finish = resolve })})
  const plan = submission()
  assert.equal((await request(routes, '', plan)).status, 202)
  assert.equal((await request(routes, '/' + plan.id, null, {}, 'DELETE')).status, 409)
  finish([result])
  await waitForOutcome(routes, plan.id)
  assert.equal((await request(routes, '/' + plan.id, null, {origin:'http://example.org:5173'}, 'DELETE')).status, 403)
  const reply = await request(routes, '/' + plan.id, null, {}, 'DELETE')
  assert.equal(reply.status, 200)
  assert.equal((await request(routes, '/' + plan.id)).status, 404)
  assert.deepEqual((await request(routes, '')).body, [])
  assert.equal((await request(routes, '/' + plan.id, null, {}, 'DELETE')).status, 404)
})

test('a regional stand-in run is recorded on the progress', () => {
  const progress = {backend:'modal', workers:2, experiments:[]}
  applyProgress(progress, {event:'dataset', dataset_id:'era5-easter-2024-regional', note:'ran the regional crop'})
  assert.equal(progress.dataset_id, 'era5-easter-2024-regional')
  assert.equal(progress.note, 'ran the regional crop')
})
