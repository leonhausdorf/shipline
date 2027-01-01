// Raster check for the band and its cards.
//
//   node dev/raster/run.mjs                 all cases
//   node dev/raster/run.mjs "Ticket|PR"     only cases whose name contains one of the words
//   RASTER_THEME=light ...                  the pictures in the light theme
//   RASTER_FOCUS="title|ticket-id" ...      also focus.png and focus-grid.png with only the cards of these anchors
//
// 1. Lets `claude plugin test` draw every case of cases.ts with the real plugin code.
// 2. Draws the trees in a headless browser with the rules of the desktop app (page.js).
// 3. Measures every distance on every surface against the scale of hooks/space.ts (space.js), in two fonts, and every
//    card against its grid (page.js); writes to dev/raster/out:
//    bands.png (all bands), others.png (windows and VS Code), cards.png (every card once, with the grid on top), report.txt, index.html.
// Exit code 0 without findings, 1 with findings, 2 if something is missing to check at all.

import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir, platform } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const OUT = join(HERE, 'out')
const TEMP_TEST = join(ROOT, 'hooks', 'zz-raster.test.ts')
/** RASTER_THEME=light draws the pictures in the light theme; distances are the same. */
const THEME = process.env.RASTER_THEME === 'light' ? 'light' : 'dark'
const only = process.argv[2] ?? ''

function newest(dir, file) {
  if (!existsSync(dir)) return null
  const versions = readdirSync(dir)
    .filter(name => /^\d+\.\d+\.\d+$/.test(name))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
  for (const version of versions) {
    for (const sub of readdirSync(join(dir, version))) {
      const candidate = join(dir, version, sub, file)
      if (existsSync(candidate)) return candidate
    }
    if (existsSync(join(dir, version, file))) return join(dir, version, file)
  }
  return null
}

/** The CLI of the desktop app is newer than the one on the PATH, and only new ones know every UI field. */
function claudeBinary() {
  if (process.env.CLAUDE_BIN) return process.env.CLAUDE_BIN
  if (platform() === 'win32' && process.env.APPDATA) {
    const found = newest(join(process.env.APPDATA, 'Claude', 'claude-code'), 'claude.exe')
    if (found) return found
  }
  if (platform() === 'darwin') {
    const found = newest(join(process.env.HOME ?? '', 'Library', 'Application Support', 'Claude', 'claude-code'), 'claude')
    if (found) return found
  }
  return 'claude'
}

function browserBinary() {
  if (process.env.RASTER_BROWSER) return process.env.RASTER_BROWSER
  const candidates = {
    win32: ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'],
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium'],
    linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'],
  }[platform()] ?? []
  return candidates.find(existsSync) ?? null
}

function draw() {
  copyFileSync(join(HERE, 'cases.ts'), TEMP_TEST)
  try {
    const run = spawnSync(claudeBinary(), ['plugin', 'test', '.'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    const text = `${run.stdout ?? ''}${run.stderr ?? ''}`
    if (run.error) throw new Error(`claude plugin test startet nicht: ${run.error.message}`)
    const failed = text.match(/^\s*(\d+) fail/m)
    if (failed && failed[1] !== '0') {
      // Name, assertion and expectation of each failed test; the drawn trees in between are too long to read.
      const lines = text.split('\n').filter(line => /\(fail\)|Error|Expected|Received|reported:|refused/.test(line) && !line.includes('RASTER{'))
      throw new Error(`claude plugin test meldet ${failed[1]} Fehler:\n${lines.map(line => line.slice(0, 300)).join('\n')}`)
    }
    return text
      .split('\n')
      .filter(line => line.includes('RASTER{'))
      .map(line => JSON.parse(line.slice(line.indexOf('RASTER{') + 6)))
      .filter(one => only === '' || only.split('|').some(word => one.name.includes(word)))
  } finally {
    rmSync(TEMP_TEST, { force: true })
  }
}

function page(data) {
  const css = readFileSync(join(HERE, 'page.css'), 'utf8')
  const js = ['space.js', 'page.js'].map(name => readFileSync(join(HERE, name), 'utf8')).join('\n')
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>shipline Raster</title><style>${css}</style></head>
<body><h1>shipline · Raster</h1><p class="lead">Aus dem echten Plugin-Code gezeichnet (claude plugin test), dargestellt nach den Regeln der Desktop-App.</p>
<div id="focus"></div><h2>Band</h2><div id="bands"></div><h2>Fenster und VS Code</h2><div id="others"></div><h2>Karten mit Raster</h2><div id="cards"></div>
<script>const DATA = ${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script>${js}</script></body></html>`
}

/** The live preview: the same drawing, with hover, theme and zoom. Open out/preview.html in a browser. */
function preview(data) {
  const css = ['page.css', 'preview.css'].map(name => readFileSync(join(HERE, name), 'utf8')).join('\n')
  const js = ['space.js', 'page.js', 'preview.js'].map(name => readFileSync(join(HERE, name), 'utf8')).join('\n')
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>shipline Vorschau</title><style>${css}</style></head>
<body class="preview"><header id="bar"><strong>shipline · Vorschau</strong><span class="seg"><button data-theme="dark">Dunkel</button><button data-theme="light">Hell</button></span><span class="seg"><button data-zoom="1">100 %</button><button data-zoom="1.2">120 %</button></span><input id="filter" placeholder="Fälle filtern, z. B. Ticket|PR" aria-label="Fälle filtern"></header>
<main id="stage"><div id="focus" hidden></div><div id="bands"></div><div id="others"></div><div id="cards" hidden></div></main>
<script>const DATA = ${JSON.stringify(data).replace(/</g, '\\u003c')}</script><script>${js}</script></body></html>`
}

/** Minimal DevTools client: open the page, measure, take screenshots. */
async function inBrowser(file, work) {
  const binary = browserBinary()
  if (binary === null) throw Object.assign(new Error('Kein Chrome, Edge oder Chromium gefunden. RASTER_BROWSER setzen.'), { missing: true })
  const profile = mkdtempSync(join(tmpdir(), 'shipline-raster-'))
  const child = spawn(binary, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1400,900', 'about:blank'], { stdio: 'ignore' })
  const wait = ms => new Promise(done => setTimeout(done, ms))
  try {
    let port = null
    for (let i = 0; i < 80 && port === null; i++) {
      await wait(100)
      const file = join(profile, 'DevToolsActivePort')
      if (existsSync(file)) port = readFileSync(file, 'utf8').split('\n')[0]
    }
    if (port === null) throw new Error('Browser startet nicht')
    const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(one => one.type === 'page')
    const socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((done, fail) => ((socket.onopen = done), (socket.onerror = fail)))
    let id = 0
    const pending = new Map()
    socket.onmessage = message => {
      const data = JSON.parse(message.data)
      if (data.id && pending.has(data.id)) pending.get(data.id)(data)
    }
    const send = (method, params = {}) =>
      new Promise((done, fail) => {
        pending.set(++id, data => (data.error ? fail(new Error(`${method}: ${data.error.message}`)) : done(data.result)))
        socket.send(JSON.stringify({ id, method, params }))
      })
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 2, mobile: false })
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: THEME }] })
    await send('Page.navigate', { url: pathToFileURL(file).href })
    await wait(800)
    await send('Runtime.evaluate', { expression: `document.documentElement.dataset.theme = '${THEME}'` })
    const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
    const shot = async (selector, name) => {
      const rect = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height } })()`)
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...rect, scale: 1 } })
      writeFileSync(join(OUT, name), Buffer.from(data, 'base64'))
    }
    try {
      return await work({ evaluate, shot })
    } finally {
      await send('Browser.close').catch(() => undefined)
    }
  } finally {
    // Chromium starts helper processes; on Windows only taskkill ends the whole tree.
    if (platform() === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' })
    else child.kill()
    await wait(300)
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    } catch {
      // A helper process may still hold a file; the temp folder is cleared by the system.
    }
  }
}

/** In the terminal a distance is a number of cells; a fraction is rounded by chance. */
function cells(one) {
  const out = []
  const walk = node => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (node === null || typeof node !== 'object') return
    for (const [key, value] of Object.entries(node.props ?? {})) {
      if (/^(gap|columnGap|rowGap|margin|padding)/.test(key) && !Number.isInteger(value)) out.push({ case: `${one.name}, ${one.label}`, width: one.bodyColumns, rule: 'Terminal: ganze Zellen', seen: `${key} ${value}` })
    }
    walk(node.children ?? [])
  }
  walk(one.tree)
  return out
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const data = draw()
  if (data.length === 0) throw new Error(`Kein Fall passt zu „${only}“`)
  const file = join(OUT, 'index.html')
  writeFileSync(file, page(data))
  writeFileSync(join(OUT, 'preview.html'), preview(data))
  let table = []
  const findings = await inBrowser(file, async ({ evaluate, shot }) => {
    // Widths depend on the font: measure only once it is loaded.
    const found = await evaluate('document.fonts.ready.then(() => check())')
    await shot('#bands', 'bands.png')
    await shot('#others', 'others.png')
    await shot('#cards', 'cards.png')
    table = await evaluate('gaps')
    const focus = process.env.RASTER_FOCUS ?? ''
    if (focus !== '' && (await evaluate(`focus(${JSON.stringify(focus)}, false)`)) > 0) {
      await shot('#focus', 'focus.png')
      await evaluate(`focus(${JSON.stringify(focus)}, true)`)
      await shot('#focus', 'focus-grid.png')
    }
    return found
  })
  // Terminal: whole cells only, read from the tree.
  for (const one of data.filter(one => one.surface === 'terminal' && one.tree !== null)) findings.push(...cells(one))
  const counts = new Map()
  for (const one of table) {
    const key = `${one.surface === 'vscode' ? 'VS Code' : 'Desktop'}, ${one.axis === 'down' ? 'untereinander' : 'nebeneinander'}`
    if (one.kind === 'loose') continue
    const row = counts.get(key) ?? new Map()
    row.set(one.px, (row.get(one.px) ?? 0) + 1)
    counts.set(key, row)
  }
  const measured = [...counts].map(([key, row]) => `${key}: ${[...row].sort((a, b) => a[0] - b[0]).map(([px, times]) => `${px} px (${times}×)`).join(', ')}`)
  const lines = findings.map(f => `${f.case} (${f.width} Spalten)${f.anchor ? `, Karte ${f.anchor.replace(/-card$/, '')}` : ''}: ${f.rule}. Gemessen: ${f.seen}`)
  const unique = [...new Set(lines)]
  const summary = `${data.length} Bänder aus ${new Set(data.map(d => d.name)).size} Fällen geprüft, ${unique.length} Befunde.`
  writeFileSync(join(OUT, 'report.txt'), [summary, '', 'Gemessene Abstände', ...measured, '', ...unique].join('\n') + '\n')
  console.log(summary)
  for (const line of unique) console.log(`- ${line}`)
  console.log(`Bilder: ${join(OUT, 'bands.png')}, ${join(OUT, 'cards.png')}`)
  return unique.length === 0 ? 0 : 1
}

main().then(
  code => process.exit(code),
  error => {
    console.error(error.message)
    process.exit(2)
  },
)
