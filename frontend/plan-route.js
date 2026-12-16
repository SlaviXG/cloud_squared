import {execFile} from 'node:child_process'
import {join} from 'node:path'

const MAX_BODY = 48 * 1024 * 1024

/** Spawn `python -m planner` with one JSON request on stdin. Resolves the parsed reply. */
export function runPlanner(root, body, {timeout = 60000} = {}) {
  return new Promise(resolve => {
    const child = execFile(join(root, '.venv/bin/python'), ['-m', 'planner'],
      {cwd: root, timeout, maxBuffer: 8 * 1024 * 1024}, (error, stdout) => {
        if (error) {
          resolve({error: error.killed ? 'The planner exceeded the 60 second limit.' :
            'The planner failed. Check the project Python environment (uv sync).'})
          return
        }
        try {
          resolve(JSON.parse(stdout))
        } catch {
          resolve({error: 'The planner returned invalid JSON.'})
        }
      })
    child.stdin.on('error', () => {})
    child.stdin.end(body)
  })
}

/** Connect middleware for POST /api/plan (dev server only). */
export function planRoute({root}) {
  let busy = false
  return async (req, res, next) => {
    if (req.url.split('?')[0] !== '/api/plan') return next()
    res.setHeader('Content-Type', 'application/json')
    const send = (status, payload) => {
      res.statusCode = status
      res.end(JSON.stringify(payload))
    }
    const origin = req.headers.origin
    if (req.method !== 'POST' || !/^application\/json\b/.test(req.headers['content-type'] || '') ||
      (origin && (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) || origin !== 'http://' + req.headers.host)))
      return send(403, {error: 'Use the local globe.'})
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > MAX_BODY) return send(413, {error: 'Request too large.'})
    }
    try {
      const parsed = JSON.parse(body)
      if (!['plan', 'explain'].includes(parsed?.mode)) return send(400, {error: "mode must be 'plan' or 'explain'."})
    } catch {
      return send(400, {error: 'Invalid JSON.'})
    }
    if (busy) return send(429, {error: 'The planner is already working on a request.'})
    busy = true
    try {
      const result = await runPlanner(root, body)
      send(result.error ? 502 : 200, result)
    } finally {
      busy = false
    }
  }
}
