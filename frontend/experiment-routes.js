import {mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

const route = '/api/experiments'
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const bodyLimit = 128 * 1024

export function experimentRoutes({directory, run}) {
  let active = null
  function save(record) {
    mkdirSync(directory, {recursive: true})
    const target = join(directory, record.id + '.json')
    writeFileSync(target + '.tmp', JSON.stringify(record))
    renameSync(target + '.tmp', target)
  }
  function read(id) {
    let record
    try {
      record = JSON.parse(readFileSync(join(directory, id + '.json'), 'utf8'))
    } catch (error) {
      if (error.code === 'ENOENT') return null
      throw error
    }
    if (record.status === 'running' && active !== id) {
      record.status = 'failed'
      record.error = 'The local server stopped during this run.'
      save(record)
    }
    return record
  }
  function publicRecord(record) {
    const {results, ...summary} = record
    return summary
  }
  function list() {
    let names
    try {
      names = readdirSync(directory)
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    return names.filter(name => name.endsWith('.json') && uuid.test(name.slice(0, -5)))
      .map(name => read(name.slice(0, -5))).filter(Boolean)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(publicRecord)
  }
  async function execute(record) {
    try {
      record.results = await run(record.specs)
      record.status = 'complete'
    } catch (error) {
      record.status = 'failed'
      record.error = error.message || 'Local simulation failed.'
    } finally {
      try {
        save(record)
      } finally {
        active = null
      }
    }
  }
  return async (req, res, next) => {
    const path = req.url.split('?')[0]
    if (path !== route && !path.startsWith(route + '/')) return next()
    const [, id, suffix, extra] = path.slice(route.length).split('/')
    function send(code, data) {
      res.writeHead(code, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'})
      res.end(JSON.stringify(data))
    }
    const fail = (code, error) => send(code, {error})
    try {
      if (req.method === 'GET') {
        if (path === route) return send(200, list())
        if (!uuid.test(id) || extra !== undefined || (suffix !== undefined && suffix !== 'result')) {
          return fail(404, 'Experiment not found.')
        }
        const record = read(id)
        if (!record) return fail(404, 'Experiment not found.')
        if (suffix === undefined) return send(200, publicRecord(record))
        if (record.status !== 'complete') return fail(409, record.error || 'Result is pending.')
        return send(200, record.results)
      }
      if (req.method !== 'POST' || path !== route) return fail(405, 'Method not allowed.')
      const {origin, host} = req.headers
      if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) || origin !== 'http://' + host) {
        return fail(403, 'Use the local globe.')
      }
      if (req.headers['content-type'] !== 'application/json') return fail(415, 'Expected JSON.')
      const chunks = []
      let bytes = 0
      for await (const chunk of req) {
        const buffer = Buffer.from(chunk)
        bytes += buffer.length
        if (bytes > bodyLimit) return fail(413, 'Experiment request is too large.')
        chunks.push(buffer)
      }
      let input
      try {
        input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        return fail(400, 'Invalid JSON.')
      }
      if (typeof input?.id !== 'string' || !uuid.test(input.id) ||
          !Array.isArray(input.specs) || input.specs.length < 1 || input.specs.length > 2 ||
          input.specs.some(spec => !spec || typeof spec !== 'object' || Array.isArray(spec))) {
        return fail(400, 'Provide a UUID and one or two experiment specs.')
      }
      const key = input.id.toLowerCase()
      const previous = read(key)
      if (previous) return isDeepStrictEqual(previous.specs, input.specs)
        ? send(200, publicRecord(previous))
        : fail(409, 'This experiment ID already has different inputs.')
      if (active) return fail(429, 'A local experiment is already running.')
      const record = {id: key, specs: input.specs, status: 'running', createdAt: new Date().toISOString()}
      save(record)
      active = key
      send(202, publicRecord(record))
      void execute(record).catch(error => console.error('Could not save local experiment.', error))
    } catch (error) {
      console.error('Local experiment storage error.', error)
      fail(500, 'Local experiment storage is unavailable.')
    }
  }
}
