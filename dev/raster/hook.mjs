#!/usr/bin/env node
// Stop hook: runs the raster check (run.mjs) whenever the code that draws the band or its cards changed
// since the last clean run. Findings block the end of the turn, so they are fixed before anyone looks.
//
// - Checked: hooks/*.ts and *.tsx without tests, plus this folder. Unchanged code is not checked again.
// - Blocks at most once per state: if the code is the same as at the last blocked run and Claude stops again,
//   the findings go to the user as a message instead of blocking forever.
// - Without Claude Code CLI or a Chromium browser it does not block, it only says so.

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const STATE = join(HERE, 'out', 'state.json')

function fingerprint() {
  const hash = createHash('sha256')
  const files = [
    ...readdirSync(join(ROOT, 'hooks'), { recursive: true })
      .map(String)
      .filter(name => /\.tsx?$/.test(name) && !name.endsWith('.test.ts'))
      .map(name => join(ROOT, 'hooks', name)),
    ...['cases.ts', 'page.js', 'space.js', 'page.css', 'run.mjs'].map(name => join(HERE, name)),
  ].sort()
  for (const file of files) {
    hash.update(file.slice(ROOT.length))
    hash.update(readFileSync(file))
  }
  return hash.digest('hex').slice(0, 16)
}

const read = () => {
  try {
    return JSON.parse(readFileSync(STATE, 'utf8'))
  } catch {
    return {}
  }
}
const save = state => {
  mkdirSync(dirname(STATE), { recursive: true })
  writeFileSync(STATE, JSON.stringify(state, null, 2))
}
const tell = message => process.stdout.write(JSON.stringify({ systemMessage: message }))

let input = {}
try {
  input = JSON.parse(readFileSync(0, 'utf8') || '{}')
} catch {
  input = {}
}

if (!existsSync(join(ROOT, 'hooks', 'register.tsx'))) process.exit(0)
const now = fingerprint()
const state = read()
if (state.passed === now) process.exit(0)

const run = spawnSync(process.execPath, [join(HERE, 'run.mjs')], { cwd: ROOT, encoding: 'utf8', timeout: 110_000 })
const text = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim()

if (run.status === 0) {
  save({ passed: now })
  process.exit(0)
}
if (run.status !== 1) {
  // Nothing to check with (no browser, no CLI) or the drawing itself failed: say so, do not block.
  tell(`Rasterprüfung lief nicht: ${text.split('\n').slice(0, 6).join(' ')}`)
  process.exit(0)
}

const lines = text.split('\n')
const report = [`Rasterprüfung: ${lines[0]}`, ...lines.slice(1, 21), lines.length > 21 ? `… ${lines.length - 21} weitere in dev/raster/out/report.txt` : ''].filter(Boolean).join('\n')
if (input.stop_hook_active && state.blocked === now) {
  // Same code as at the last block: do not loop, hand it to the user.
  tell(`${report}\nNicht behoben, Claude hat ohne Änderung beendet.`)
  process.exit(0)
}
save({ ...state, blocked: now })
process.stderr.write(`${report}\nBitte die Befunde beheben oder begründen, warum eine Regel hier nicht gilt. Bilder: dev/raster/out/cards.png und bands.png.\n`)
process.exit(2)
