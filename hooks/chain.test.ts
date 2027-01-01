import { describe, expect, test } from 'claude-code/testing'
import type { Progress } from '../types'
import { chainOf } from './chain'
import { fitTerminal, hasTerminalExtra, roomForExtra } from './fit'
import { setLanguage } from './i18n'
import { viewOf } from './layout'
import { GERMAN } from './testing'
import { EMPTY, addTicket, record } from './track'

const chain = (progress: Progress, parts = { tickets: true, journal: true }) => chainOf(viewOf(progress, parts), progress)
const PR = { number: 389, repo: 'acme/shop', url: 'https://github.com/acme/shop/pull/389', state: 'open' as const, checks: 'pass' as const }
const PROPS = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 150, scroll: { offset: 0, bodyRows: 6 }, view: {} }

setLanguage('de')

describe('all open steps in one request', () => {
  const edited = record(addTicket(EMPTY, 'WEB-18'), 'edit', true)

  test('names exactly what is open, in order, and never the merge', () => {
    const all = chain(edited)
    expect(all?.steps).toEqual(['check', 'commit', 'push', 'note', 'journal'])
    expect(all?.word).toBe('Bis zum PR')
    expect(all?.prompt).toContain('1. Lass die passenden Tests')
    expect(all?.prompt).toContain('3. Pushe den Branch und öffne einen neuen PR.')
    expect(all?.prompt).toContain('nicht mergen')
    // Checked already, no notes tool.
    expect(chain(record(edited, 'check', true), { tickets: true, journal: false })?.steps).toEqual(['commit', 'push', 'note'])
    // Work without a ticket starts with finding one; without a ticket system nobody asks for it.
    expect(chain(record(EMPTY, 'edit', true))?.steps[0]).toBe('ticket')
    expect(chain(record(EMPTY, 'edit', true), { tickets: false, journal: false })?.steps).toEqual(['check', 'commit', 'push'])
  })

  test('with an open pull request it pushes, after a merge it opens a new one', () => {
    expect(chain({ ...edited, pr: PR })?.word).toBe('Alles pushen')
    expect(chain({ ...edited, pr: PR })?.prompt).toContain('3. Pushe den Branch.\n')
    expect(chain({ ...edited, pr: { ...PR, state: 'merged' } })?.prompt).toContain('öffne einen neuen PR')
  })

  test('not without a second step, without work or with a problem', () => {
    expect(chain(EMPTY)).toBe(null)
    expect(chain(record(edited, 'check', false))).toBe(null)
    expect(chain({ ...edited, pr: { ...PR, state: 'closed' } })).toBe(null)
    const committed = record(record(record(EMPTY, 'edit', true), 'check', true), 'commit', true)
    expect(chain(committed, { tickets: false, journal: false })).toBe(null)
    expect(chain(record(committed, 'push', true))).toBe(null)
  })

  test('the button gives way before anything else does', () => {
    const parts = { id: 6, title: 30, badges: [70], hasPriority: true, status: 60, steps: 120, nextStep: 90, tasks: 50 }
    expect(roomForExtra(150, parts, [110, 36])).toBe(110)
    expect(roomForExtra(40, parts, [110, 36])).toBe(null)
    const text = { ticket: 'WEB-18', title: 'Suche findet Namen', details: [], steps: ['Prüfung', 'Commit'], action: 'Prüfen' }
    expect(hasTerminalExtra(150, text, 'Bis zum PR')).toBe(true)
    expect(hasTerminalExtra(40, text, 'Bis zum PR')).toBe(false)
    expect(fitTerminal(40, text).hasTicket).toBe(true)
  })

  test('a click puts the request into the prompt on every surface, and it hides while Claude works', GERMAN, async ($, on) => {
    const filled: string[] = []
    let finish: () => void = () => undefined
    on('tool.call', (async (_: unknown, e: { command?: string }) => {
      if (e.command === 'npm test') await new Promise<void>(done => { finish = done })
      return { result: { stdout: '', stderr: '', interrupted: false } }
    }) as never)
    on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }) as never)
    on('prompt.read', () => ({ value: { text: '', cursor: 0 } }) as never)
    on('prompt.fill', ((_: unknown, e: { text: string }) => { filled.push(e.text); return { isFilled: true } }) as never)
    await $.tool.call({ tool: 'mcp__claude_ai_Linear__get_issue', id: 'WEB-18' } as never)
    await $.tool.call({ tool: 'Edit', file_path: 'app/a.php', old_string: 'a', new_string: 'b' })
    const surfaces = ['desktop', 'terminal', 'vscode'] as const
    for (const surface of surfaces) {
      const ui = await $.ui.mount({ plugin: 'shipline', surface, component: 'AbovePrompt', props: PROPS })
      await ui.press({ key: 'chain' })
      await ui.unmount()
    }
    expect(filled.length).toBe(3)
    for (const text of filled) expect(text).toContain('in einem Zug bis zum PR')
    const running = $.tool.call({ tool: 'Bash', command: 'npm test' })
    for (let i = 0; i < 200; i++) await Promise.resolve()
    for (const surface of surfaces) {
      const ui = await $.ui.mount({ plugin: 'shipline', surface, component: 'AbovePrompt', props: PROPS })
      expect(JSON.stringify(await ui.drawn())).not.toContain('Bis zum PR')
      await ui.unmount()
    }
    finish()
    await running
  })
})
