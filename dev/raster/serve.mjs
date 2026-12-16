#!/usr/bin/env node
// Serves the live preview: draws every case once (run.mjs), then serves out/ and draws again whenever the code
// that draws changes, so a reload shows the change. Port from PORT, default 4517.
//
//   node dev/raster/serve.mjs        then open http://localhost:4517/

import { spawn } from 'node:child_process'
import { createReadStream, existsSync, watch } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const OUT = join(HERE, 'out')
const PORT = Number(process.env.PORT ?? 4517)
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' }

let running = null
let again = false
function build() {
  if (running !== null) return void (again = true)
  const started = Date.now()
  running = spawn(process.execPath, [join(HERE, 'run.mjs')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] })
  let text = ''
  running.stdout.on('data', chunk => (text += chunk))
  running.stderr.on('data', chunk => (text += chunk))
  running.on('close', () => {
    running = null
    console.log(`[${new Date().toLocaleTimeString('de-DE')}] gezeichnet in ${((Date.now() - started) / 1000).toFixed(0)} s: ${text.trim().split('\n')[0]}`)
    if (again) {
      again = false
      build()
    }
  })
}

let timer = 0
const changed = name => {
  if (name === null || String(name).startsWith('out') || String(name).includes('zz-raster')) return
  clearTimeout(timer)
  timer = setTimeout(build, 300)
}
watch(join(ROOT, 'hooks'), { recursive: true }, (_, name) => changed(name))
watch(HERE, (_, name) => changed(name))

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
  const file = normalize(join(OUT, path === '/' ? 'preview.html' : path))
  if (!file.startsWith(OUT) || !existsSync(file)) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    return response.end(running !== null ? 'Wird gerade gezeichnet, gleich neu laden.' : 'Nicht gefunden')
  }
  response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  createReadStream(file).pipe(response)
}).listen(PORT, '127.0.0.1', () => console.log(`shipline Vorschau: http://localhost:${PORT}/`))

build()
