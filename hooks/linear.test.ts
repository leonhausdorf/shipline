import { describe, expect, test } from 'claude-code/testing'

import { ticketPreview, warningChips } from './cards'
import { commitOf, webOf } from './git'
import { codeRuns, commentsOf, createdIn, cutWords, cycleName, foldText, isLinearTicket, issueOf, issuesOf, payloadOf, plainText, richText, sortRows, statusesOf, ticketInLink } from './linear'
import { GERMAN, useSettings } from './testing'

useSettings(GERMAN)

const LIN = 'mcp__claude_ai_Linear'
const ISSUE = {
  id: 'ABC-12',
  title: 'Suche findet Umlaute nicht',
  description: 'Wer „Müller“ sucht, findet nichts.',
  priority: { value: 2, name: 'High' },
  url: 'https://linear.app/acme/issue/ABC-12',
  status: 'In Progress',
  statusType: 'started',
  team: 'Webshop',
}
const text = (value: unknown) => ({ content: [{ type: 'text', text: JSON.stringify(value) }], isError: false })
const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 160, scroll: { offset: 0, bodyRows: 6 }, view: {} }
const PANE = {
  plugin: 'shipline',
  component: 'Pane',
  requestId: 'shipline-ticket',
  surface: 'desktop',
  props: { title: 'Ticket', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

type Call = { server: string; tool: string; args: Record<string, unknown> }

/** Linear and engine as a mock; returns the calls. */
function engine(on: any, options: { failWrites?: boolean; description?: string } = {}): Call[] {
  const calls: Call[] = []
  let status = 'In Progress'
  on('mcp.call', (_: unknown, e: any) => {
    const call = { server: e.server, tool: e.tool, args: e.args ?? {} }
    if (call.server !== 'claude.ai Linear') {
      return { deny: `no connected MCP tool "${call.tool}" on a server named "${call.server}"` }
    }
    calls.push(call)
    if (call.tool.startsWith('save_') && options.failWrites) {
      return { value: { content: [{ type: 'text', text: 'Keine Berechtigung' }], isError: true } }
    }
    if (call.tool === 'save_issue' && typeof call.args.state === 'string') status = call.args.state
    const answers: Record<string, unknown> = {
      get_issue: { ...ISSUE, id: call.args.id, status, ...(options.description === undefined ? {} : { description: options.description }) },
      list_comments: { comments: [{ author: { name: 'Mara Lindt' }, body: 'Index fehlt', createdAt: '2026-12-15T10:00:00Z' }] },
      list_issues: { issues: call.args.parentId ? [{ ...ISSUE, id: 'ABC-13', title: 'Index bauen' }] : [{ ...ISSUE, id: 'ABC-14', title: 'Export' }] },
      list_issue_statuses: [{ name: 'Done', type: 'completed' }, { name: 'In Progress', type: 'started' }],
    }
    return { value: text(answers[call.tool] ?? { id: 'x' }) }
  })
  on('tool.call', () => ({ result: {} }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('turn.complete', () => ({ text: '' }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }))
  return calls
}

const settle = () => new Promise<void>(resolve => { let n = 0; const tick = (): void => { n++ > 200 ? resolve() : void Promise.resolve().then(tick) }; tick() })

describe('Responses from Linear', () => {
  test('parsing', async () => {
    expect(issueOf(payloadOf(text(ISSUE))).priority).toBe(2)
    expect(issuesOf({ issues: [ISSUE] })[0]?.status).toBe('In Progress')
    expect(statusesOf([{ name: 'Done', type: 'completed' }, { name: 'Todo', type: 'unstarted' }])).toEqual(['Todo', 'Done'])
    expect(commentsOf({ comments: [{ body: 'x' }] })[0]?.author).toBe('Unbekannt')
    expect(sortRows([{ ...ISSUE, priority: 0 }, { ...ISSUE, id: 'ABC-1', priority: 1 }])[0]?.id).toBe('ABC-1')
    let fault = ''
    try { payloadOf({ content: [{ type: 'text', text: 'Entity not found' }], isError: true }) } catch (error) { fault = String(error) }
    expect(fault).toContain('Entity not found')
  })
  test('tickets and links', async () => {
    expect(isLinearTicket('ABC-12')).toBe(true)
    expect(isLinearTicket('console#4')).toBe(false)
    expect(isLinearTicket(null)).toBe(false)
    expect(ticketInLink('https://linear.app/acme/issue/ABC-12/suche')).toBe('ABC-12')
    expect(ticketInLink('https://example.com/issue/ABC-12')).toBe(undefined)
    expect(createdIn({ content: JSON.stringify({ id: 'OPS-54', team: 'Operations' }) })).toBe('OPS-54')
  })
})

describe('Ticket panel', () => {
  test('mentions from Linear become links, code stays as it was written', async () => {
    expect(richText('Siehe <issue id="x" label="ABC-40" href="https://linear.app/acme/issue/ABC-40" />.')).toBe('Siehe [ABC-40](https://linear.app/acme/issue/ABC-40).')
    expect(richText('Von <user id="u1" label="Mara" /> und <issue id="y" href="https://linear.app/acme/issue/ABC-41">ABC-41</issue>')).toBe('Von Mara und [ABC-41](https://linear.app/acme/issue/ABC-41)')
    expect(richText('<doc label="Plan" href="javascript:alert(1)" />')).toBe('Plan')
    expect(richText('Nutze `<Box label="x">` und\n```\n<issue label="ABC-1" />\n```')).toBe('Nutze `<Box label="x">` und\n```\n<issue label="ABC-1" />\n```')
    expect(richText('>>> ## Details\nText\n>>>')).toBe('**Details**\nText')
    expect(richText('a < b und c > d')).toBe('a < b und c > d')
  })

  test('a long description folds between two lines', async () => {
    expect(foldText('kurz', 500)).toBe('kurz')
    const long = Array.from({ length: 40 }, (_, index) => `Zeile ${index} mit etwas Text`).join('\n')
    const folded = foldText(long, 500)
    expect(folded.length <= 510).toBe(true)
    expect(folded.endsWith('mit etwas Text …')).toBe(true)
    expect(foldText(`Text\n\n\`\`\`\n${long}\n\`\`\``, 500).endsWith('\n```')).toBe(true)
  })
})

describe('Ticket preview', () => {
  const NOW = Date.parse('2026-12-16T12:00:00')
  const base = issueOf({ ...ISSUE, assignee: { name: 'Mara Lindholt' }, updatedAt: '2026-12-15T10:00:00Z' })
  const latest = (over = {}) => ({ of: 'ABC-12', updatedAt: base.updatedAt, at: NOW, comment: null, children: null, openBlockers: [], cycle: null, ...over })

  test('reads due date, SLA, blockers and release', async () => {
    const issue = issueOf({
      ...ISSUE,
      assignee: 'Mara Lindholt',
      dueDate: '2026-12-18',
      slaBreachesAt: '2026-12-17T08:00:00Z',
      relations: { blockedBy: [{ id: 'ABC-10', title: 'x' }], blocks: [] },
      releases: [{ version: '1.3.0', stage: { type: 'completed' } }, { version: '1.4.0', stage: { type: 'planned' } }],
    })
    expect(issue.assignee).toBe('Mara Lindholt')
    expect(issue.dueDate).toBe('2026-12-18')
    expect(issue.slaHighRiskAt).toBe(null)
    expect(issue.blockedBy).toEqual(['ABC-10'])
    expect(issue.release).toBe('1.4.0')
    expect(base.assignee).toBe('Mara Lindholt')
    expect(issueOf(ISSUE).assignee).toBe(null)
  })

  test('Markdown becomes one plain paragraph, cut at a word', async () => {
    const markdown = '## Umfang\n\nSiehe <issue id="x" label="ABC-9" href="u" /> und [die Doku](https://x).\n\n* **Liste** eins\n* Liste `zwei`\n\n![Bild](a.png)'
    expect(plainText(markdown)).toBe('Siehe ABC-9 und die Doku. Liste eins, Liste `zwei`.')
    expect(cutWords('Wer nach Rene sucht, soll auch René finden', 24)).toBe('Wer nach Rene sucht…')
    expect(cutWords('kurz', 24)).toBe('kurz')
  })

  test('inline code stays apart, also when cut open', async () => {
    expect(plainText('In ``plugin.json`` und ` ` die `version`')).toBe('In `plugin.json` und die `version`')
    expect(codeRuns('In `plugin.json` die Version')).toEqual([
      { text: 'In ', code: false },
      { text: 'plugin.json', code: true },
      { text: ' die Version', code: false },
    ])
    expect(codeRuns(cutWords('Siehe `hooks/register.tsx` und mehr', 20))).toEqual([
      { text: 'Siehe ', code: false },
      { text: 'hooks/regist', code: true },
      { text: '…', code: false },
    ])
  })

  test('warnings only when they apply, as chips', async () => {
    const alts = (issue: typeof base, known = latest()) => ticketPreview(issue, known, NOW).chips.map(chip => chip.alt)
    expect(warningChips(base, latest(), NOW)).toEqual([])
    // Blockers count only once they are known to be open.
    expect(warningChips({ ...base, blockedBy: ['ABC-10'] }, null, NOW)).toEqual([])
    expect(alts({ ...base, blockedBy: ['ABC-10', 'ABC-11'] }, latest({ openBlockers: ['ABC-10', 'ABC-11'] }))[0]).toBe('Blockiert durch ABC-10 und 1 weitere')
    expect(alts({ ...base, slaBreachesAt: '2026-12-16T11:00:00' })[0]).toBe('SLA überschritten')
    expect(alts({ ...base, slaHighRiskAt: '2026-12-16T11:00:00', slaBreachesAt: '2026-12-16T15:00:00' })[0]).toContain('SLA endet')
    // The due date colors its own chip instead of a line of its own.
    expect(alts({ ...base, dueDate: '2026-12-14' })).toEqual(['Mara Lindholt', 'Überfällig seit 2 Tagen'])
    expect(alts({ ...base, dueDate: '2026-12-15' })[1]).toBe('Überfällig seit 1 Tag')
    expect(alts({ ...base, dueDate: '2026-12-16' })[1]).toBe('Heute fällig')
    expect(alts({ ...base, dueDate: '2026-12-20' })[1]).toBe('Fällig am 20. Dez.')
    const red = ticketPreview({ ...base, dueDate: '2026-12-14' }, latest(), NOW).chips[1]!.source
    expect(red).toContain('#f85149')
    expect(red).toContain('Überfällig · 2 Tage')
    // The icon of a colored chip takes its color: no grey left.
    expect(red.includes('#8b949e')).toBe(false)
    // A closed ticket warns about nothing.
    expect(alts({ ...base, statusType: 'completed', dueDate: '2026-12-01', slaBreachesAt: '2026-12-01T00:00:00' })).toEqual(['Mara Lindholt'])
  })

  test('head as in the band, then assignee, due date, release or cycle, sub-issues', async () => {
    const plain = ticketPreview(base, latest(), NOW)
    expect(plain.head.id).toBe('ABC-12')
    expect(plain.head.priority).toContain('Priorität: Hoch')
    // Status written out, icon and word in the same color.
    expect(plain.head.status.alt).toBe('Status: In Progress')
    expect(plain.head.status.source.match(/#e2b203/g)?.length).toBeGreaterThan(1)
    expect(plain.chips.map(chip => chip.alt)).toEqual(['Mara Lindholt'])
    expect(plain.comment).toBe(null)
    expect(ticketPreview({ ...base, priority: 0 }, latest(), NOW).head.priority).toBe('')
    const full = ticketPreview({ ...base, assignee: null, dueDate: '2026-12-20', release: '1.4.0' }, latest({ children: { done: 2, total: 5 }, comment: { author: 'Jonas Vehrkamp', body: '**Geht** jetzt', at: '2026-12-15T14:02:00Z' } }), NOW)
    expect(full.chips.map(chip => chip.alt)).toEqual(['Niemand zuständig', 'Fällig am 20. Dez.', 'Release 1.4.0', '2 von 5 Unteraufgaben erledigt'])
    expect(full.comment?.text).toBe('Geht jetzt')
    // Without a release the cycle stands in its place.
    expect(ticketPreview({ ...base, cycleId: 'c1' }, latest({ cycle: 'Zyklus 51' }), NOW).chips.map(chip => chip.alt)).toEqual(['Mara Lindholt', 'Zyklus 51'])
    expect(cycleName({ cycles: [{ id: 'c1', number: 51, name: null }] }, 'c1', n => `Zyklus ${n}`)).toBe('Zyklus 51')
    expect(cycleName([{ id: 'c1', number: 51, name: 'Endspurt' }], 'c1', n => `Zyklus ${n}`)).toBe('Endspurt')
    expect(cycleName([], 'c1', n => `Zyklus ${n}`)).toBe(null)
    // Data of another ticket is not used.
    expect(ticketPreview(base, latest({ of: 'ABC-99', children: { done: 1, total: 2 } }), NOW).chips.length).toBe(1)
  })
})

describe('Commit in the preview', () => {
  const SHA = '259fdb9e1c7a4b02d6f3a8e9c0b1d2e3f4a5b6c7'
  test('remotes become web addresses', async () => {
    expect(webOf('git@github.com:acme/web.git')?.base).toBe('https://github.com/acme/web')
    expect(webOf('https://token@github.com/acme/web.git')?.base).toBe('https://github.com/acme/web')
    expect(webOf('ssh://git@git.example.com:2222/team/app.git')?.base).toBe('https://git.example.com/team/app')
    expect(webOf('git@ssh.dev.azure.com:v3/acme/Shop/web')?.base).toBe('https://dev.azure.com/acme/Shop/_git/web')
    expect(webOf('C:/repos/local')).toBe(null)
  })

  test('each host gets its own commit address and name', async () => {
    const one = (remote: string | null) => commitOf(SHA, remote)
    expect(one('git@github.com:acme/web.git')).toEqual({ sha: SHA, short: '259fdb9', url: `https://github.com/acme/web/commit/${SHA}`, host: 'GitHub' })
    expect(one('https://gitlab.com/acme/web.git').url).toBe(`https://gitlab.com/acme/web/-/commit/${SHA}`)
    expect(one('git@gitlab.example.com:acme/web.git').host).toBe('GitLab')
    expect(one('https://bitbucket.org/acme/web.git').url).toBe(`https://bitbucket.org/acme/web/commits/${SHA}`)
    expect(one('https://codeberg.org/acme/web.git').host).toBe('Codeberg')
    expect(one('https://gitea.example.com/acme/web.git')).toMatchObject({ host: 'Gitea', url: `https://gitea.example.com/acme/web/commit/${SHA}` })
    expect(one('https://git.example.com/acme/web.git').host).toBe('git.example.com')
    expect(one(null)).toEqual({ sha: SHA, short: '259fdb9', url: null, host: null })
  })
})

describe('Interaction', () => {
  test('band shows title, status and priority', GERMAN, async ($, on) => {
    engine(on)
    await $.tool.call({ tool: `${LIN}__get_issue`, id: 'ABC-12' } as never)
    await settle()
    const ui = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props: BAND } as never)
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('Suche findet')
    expect(drawn).toContain('Status: In Progress')
    expect(drawn).toContain('Priorität: Hoch')
    expect(await ui.find({ key: 'insert' })).toBeDefined()
    // Two renders in a row must not have a card under the same number, otherwise a closing one gets stuck.
    const again = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props: BAND } as never)
    const shifts = [drawn, JSON.stringify(await again.drawn())].map(tree => tree.split('"shift-').length - 1)
    expect(shifts.sort((a, b) => a - b)).toEqual([0, 32])
    await again.unmount()
    // Spacing on the outermost box makes the whole band taller.
    const root = (await ui.drawn()) as { props: Record<string, unknown> }
    expect(Object.keys(root.props).filter(name => /^(padding|margin|border)/.test(name))).toEqual([])
    expect(drawn).toContain('Als Nächstes: Weiter')
    // Every card explains its element; the button says what the click does.
    // Priority, number and status share one hover area with the ticket preview instead of three cards.
    expect(drawn).toContain('"key":"ticket-card"')
    expect(drawn.includes('"key":"priority-card"')).toBe(false)
    expect(drawn.includes('"key":"status-icon-card"')).toBe(false)
    expect(drawn).toContain('"size":"heading"')
    // The preview has no keyed box of its own: the app counts keyed boxes to reopen cards.
    expect(drawn.includes('"key":"preview"')).toBe(false)
    expect(drawn).toContain('Legt diesen Auftrag ins Eingabefeld')
    // Default tooltips would only exist in interactive images.
    expect(drawn).not.toContain('isInteractive')
    await ui.unmount()
  })

  test('title and steps sit side by side', GERMAN, async ($, on) => {
    engine(on)
    await $.tool.call({ tool: `${LIN}__get_issue`, id: 'ABC-12' } as never)
    await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
    await settle()
    for (const bodyColumns of [98, 160]) {
      const ui = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props: { ...BAND, bodyColumns } } as never)
      expect((await ui.find({ key: 'ticket-open' }))?.text).toContain('Suche findet')
      expect(JSON.stringify(await ui.drawn())).toContain('Als Nächstes: Prüfen')
      await ui.unmount()
    }
  })

  test('looking up and creating do not switch the ticket', GERMAN, async ($, on) => {
    engine(on)
    await $.tool.call({ tool: `${LIN}__get_issue`, id: 'ABC-12' } as never)
    await $.tool.call({ tool: `${LIN}__get_issue`, id: 'ABC-99' } as never)
    await $.tool.call({ tool: `${LIN}__save_issue`, title: 'Folgepunkt', team: 'Webshop' } as never)
    const ui = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props: BAND } as never)
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('ABC-12')
    expect(drawn.includes('ABC-99')).toBe(false)
    await ui.unmount()
  })

  test('panel: change status and comment', GERMAN, async ($, on) => {
    const calls = engine(on)
    await $.tool.call({ tool: `${LIN}__get_issue`, id: 'ABC-12' } as never)
    await $.command.run({ command: 'ticket', args: '' } as never)
    await settle()
    const ui = await $.ui.mount(PANE as never)
    const drawn = JSON.stringify(await ui.drawn())
    for (const part of ['Mara Lindt', 'Index bauen', 'Status von ABC-12', 'Kommentar in ABC-12']) {
      expect(drawn).toContain(part)
    }
    await ui.select({ key: 'status-ABC-12', value: 'Done' })
    await settle()
    expect(calls.filter(c => c.tool === 'save_issue').map(c => c.args)).toEqual([{ id: 'ABC-12', state: 'Done' }])
    expect(JSON.stringify(await ui.drawn())).toContain('ABC-12 steht auf Done')
    const field = await ui.find({ type: 'Input' })
    await ui.input({ key: field!.key!, text: 'Läuft' })
    await settle()
    expect(calls.filter(c => c.tool === 'save_comment').map(c => c.args)).toEqual([{ issueId: 'ABC-12', body: 'Läuft' }])
    await ui.unmount()
  })

  test('panel: a failed comment is kept', GERMAN, async ($, on) => {
    engine(on, { failWrites: true })
    await $.command.run({ command: 'ticket', args: 'ABC-12' } as never)
    await settle()
    const ui = await $.ui.mount(PANE as never)
    const field = await ui.find({ type: 'Input' })
    await ui.input({ key: field!.key!, text: 'Wichtiger Text' })
    await settle()
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('Nicht gespeichert: Keine Berechtigung')
    expect(drawn).toContain('Wichtiger Text')
    await ui.unmount()
  })

  test('panel: head of the hover card, description before the fields, a long one unfolds', GERMAN, async ($, on) => {
    engine(on, { description: `Siehe <issue id="x" label="ABC-40" href="https://linear.app/acme/issue/ABC-40" />.\n${'Noch eine Zeile.\n'.repeat(60)}Ganz am Ende.` })
    await $.command.run({ command: 'ticket', args: 'ABC-12' } as never)
    await settle()
    for (const surface of ['desktop', 'vscode', 'terminal']) {
      const ui = await $.ui.mount({ ...PANE, surface } as never)
      const drawn = JSON.stringify(await ui.drawn())
      expect(drawn).toContain('[ABC-40](https://linear.app/acme/issue/ABC-40)')
      expect(drawn).toContain('Niemand zuständig')
      expect(drawn.indexOf('"Beschreibung"') < drawn.indexOf('Status von ABC-12')).toBe(true)
      expect(drawn.includes('Ganz am Ende.')).toBe(false)
      await ui.press({ key: 'unfold' })
      expect(JSON.stringify(await ui.drawn())).toContain('Ganz am Ende.')
      await ui.press({ key: 'unfold' })
      await ui.unmount()
    }
  })

  test('panel without a ticket shows the picker', GERMAN, async ($, on) => {
    engine(on)
    await $.command.run({ command: 'ticket', args: '' } as never)
    await settle()
    const ui = await $.ui.mount(PANE as never)
    expect(JSON.stringify(await ui.drawn())).toContain('Meine offenen Tickets')
    await ui.press({ key: 'pick-ABC-14' })
    await settle()
    expect(JSON.stringify(await ui.drawn())).toContain('Status von ABC-14')
    await ui.unmount()
  })

  test('right-click queues selected text as a comment', GERMAN, async ($, on) => {
    const calls = engine(on)
    await $.tool.call({ tool: `${LIN}__get_issue`, id: 'ABC-12' } as never)
    const menu = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'ContextMenu', requestId: 'm', props: { selection: { text: 'Befund aus dem Chat' } } } as never)
    await menu.press({ key: 'quote-ticket' })
    await settle()
    await menu.unmount()
    const ui = await $.ui.mount(PANE as never)
    expect(JSON.stringify(await ui.drawn())).toContain('Befund aus dem Chat')
    expect(calls.some(c => c.tool === 'save_comment')).toBe(false)
    await ui.unmount()
  })
})
