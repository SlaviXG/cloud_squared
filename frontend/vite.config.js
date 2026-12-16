import {defineConfig} from 'vite'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {experimentRoutes} from './experiment-routes.js'
import {planRoute} from './plan-route.js'

const root=fileURLToPath(new URL('../',import.meta.url))

// Modal by default with local fallback (cloud/dispatch.py). Progress events
// arrive as JSON lines on stderr; the final result is JSON on stdout.
function runExperimentBatch(specs, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const child = execFile(join(root, '.venv/bin/python'), ['-m', 'cloud.dispatch'],
      {cwd: root, timeout: 150000, maxBuffer: 48 * 1024 * 1024}, (error, stdout) => {
        if (error) {
          reject(new Error(error.killed ? 'The run exceeded the time limit.' :
            'The solver failed. Check the project Python environment.'))
          return
        }
        try {
          const result = JSON.parse(stdout)
          if (!Array.isArray(result?.results)) throw new Error(result.error || 'Invalid solver result.')
          resolve(result.results)
        } catch (parseError) {
          reject(parseError)
        }
      })
    let pending = ''
    child.stderr.on('data', chunk => {
      pending += chunk
      const lines = pending.split('\n')
      pending = lines.pop()
      for (const line of lines) {
        if (!line.startsWith('{')) continue
        try { onProgress(JSON.parse(line)) } catch {}
      }
    })
    child.stdin.on('error', () => {})
    child.stdin.end(JSON.stringify(specs))
  })
}

function previewLinks(server){
  server.middlewares.use((req,res,next)=>{
    const [path,query]=req.url.split('?')
    if(path!=='/' && path!=='/impact.html')return next()
    res.writeHead(302,{Location:'/preview.html'+(query?'?'+query:'')})
    res.end()
  })
}

export default defineConfig({
  build:{rollupOptions:{input:'preview.html'}},
  plugins:[{
    name:'cloud2-preview-links',
    configureServer:previewLinks,
    configurePreviewServer:previewLinks
  },{
    name:'cloud2-local-track',
    configureServer(server){
      server.middlewares.use(planRoute({root}))
      server.middlewares.use(experimentRoutes({
        directory: join(root, '.cloud2-runs'),
        run: runExperimentBatch
      }))
      let busy=false
      server.middlewares.use('/api/track',async (req,res)=>{
        res.setHeader('Content-Type','application/json')
        function send(status,message){
          res.statusCode=status
          res.end(JSON.stringify({error:message}))
        }
        if(req.method!=='POST'||req.headers['content-type']!=='application/json'||
          !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(req.headers.origin)||
          req.headers.origin!=='http://'+req.headers.host)
          return send(403,'Use the local globe.')
        let body=''
        for await(const chunk of req){
          body+=chunk
          if(body.length>1024)return send(413,'Selection too large.')
        }
        if(busy)return send(429,'A local run is already in progress.')
        busy=true
        const child=execFile(root+'.venv/bin/python',['-m','physics.track'],
          {cwd:root,timeout:20000,maxBuffer:4*1024*1024},(err,stdout)=>{
            busy=false
            if(err)return send(500,'Check the local Python environment with uv sync.')
            res.end(stdout)
          })
        child.stdin.on('error',()=>{})
        child.stdin.end(body)
      })
    }
  }]
})
