// Cases for the raster check. run.mjs copies this file to hooks/zz-raster.test.ts, lets `claude plugin test`
// draw the band of each case and reads the drawn tree from the output. All names and data are made up.

import { test } from 'claude-code/testing'

import { GERMAN } from './testing'

type Comment = { author: string; body: string; at: string }
type Case = {
  name: string
  ticket?: string
  title?: string
  status?: [string, string]
  priority?: number
  assignee?: string | null
  description?: string
  comments?: Comment[]
  linearDown?: boolean
  acts?: string[]
  pr?: Record<string, unknown>
  /** Open review comments on the pull request. */
  threads?: number
  /** Comment and notes are written too, so only the pull request is left. */
  isNoted?: boolean
  plan?: number
  live?: Record<string, unknown>
  /** Days from today: negative overdue, 0 today, positive later. */
  due?: number
  sla?: 'risk' | 'breached'
  blockedBy?: string[]
  children?: [done: number, total: number]
  release?: string
  /** Draw the windows too. */
  panes?: boolean
}

const DAY = 86_400_000
const day = (offset: number): string => {
  const date = new Date(Date.now() + offset * DAY)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const DONE = ['edit', 'npm test && git commit -m x && git push && gh pr create']
const DESCRIPTION =
  'Wer nach „Rene“ sucht, soll auch „René“ finden. Gilt für Kundennamen und Ansprechpartner in `search.ts`, nicht für Ticketnummern.\n\n## Umfang\n\n* Suche in der Kundenliste\n* Suche im Ticketfenster, siehe <issue id="x" label="WEB-40" href="https://linear.app/acme/issue/WEB-40" />\n\nAkzente werden beim Vergleich ignoriert, die Anzeige bleibt unverändert.'
const COMMENTS: Comment[] = [
  { author: 'Jonas Vehrkamp', body: '„René“ und „Zoé“ fehlen weiter in der Trefferliste, „Müller“ geht.', at: '2026-12-15T14:02:00Z' },
  { author: 'Mara Lindholt', body: 'Ich schau es mir an.', at: '2026-12-14T09:10:00Z' },
]

export const CASES: Case[] = [
  { name: 'Ticket voll', ticket: 'WEB-42', acts: ['edit'], description: DESCRIPTION, comments: COMMENTS, assignee: 'Mara Lindholt' },
  {
    name: 'Ticket langer Titel, niemand zuständig',
    ticket: 'WEB-118',
    title: 'Export der Trefferliste als CSV mit allen sichtbaren Spalten und der aktuellen Sortierung',
    status: ['Todo', 'unstarted'],
    priority: 3,
    assignee: null,
    description: DESCRIPTION,
    comments: COMMENTS,
  },
  { name: 'Ticket ohne Beschreibung und Kommentar', ticket: 'WEB-7', title: 'Logo im Footer verlinken', status: ['In Review', 'started'], priority: 0, assignee: 'Mara Lindholt' },
  {
    name: 'Ticket blockiert und überfällig',
    ticket: 'WEB-42',
    acts: ['edit'],
    description: DESCRIPTION,
    comments: COMMENTS,
    assignee: 'Mara Lindholt',
    blockedBy: ['WEB-40', 'WEB-41'],
    due: -2,
    children: [2, 5],
    release: '1.4.0',
  },
  { name: 'Ticket fällig, SLA in Gefahr', ticket: 'WEB-42', acts: ['edit'], description: DESCRIPTION, assignee: 'Mara Lindholt', due: 0, sla: 'risk', children: [5, 5] },
  { name: 'Ticket mit Frist und Release', ticket: 'WEB-42', acts: ['edit'], description: DESCRIPTION, comments: COMMENTS, assignee: 'Mara Lindholt', due: 3, release: '1.4.0', children: [1, 3], panes: true },
  { name: 'Ticket SLA überschritten', ticket: 'WEB-42', acts: ['edit'], assignee: 'Mara Lindholt', sla: 'breached' },
  { name: 'Ticket mit Plan', ticket: 'WEB-42', acts: ['edit'], plan: 3, description: DESCRIPTION, comments: COMMENTS, assignee: 'Mara Lindholt' },
  { name: 'Linear nicht erreichbar', ticket: 'WEB-42', acts: ['edit'], linearDown: true },
  { name: 'YouTrack-Ticket', ticket: 'SHOPWEB-243', acts: ['edit'] },
  { name: 'Ohne Ticket', acts: ['edit'] },
  { name: 'Tests rot', ticket: 'WEB-42', acts: ['edit', '!npm test'], description: DESCRIPTION, comments: COMMENTS, assignee: 'Mara Lindholt' },
  { name: 'PR CI läuft', ticket: 'WEB-42', acts: DONE, pr: { statusCheckRollup: [{ status: 'IN_PROGRESS' }] }, description: DESCRIPTION, comments: COMMENTS, assignee: 'Mara Lindholt' },
  { name: 'PR Konflikt', ticket: 'WEB-42', acts: DONE, pr: { mergeStateStatus: 'DIRTY' } },
  { name: 'PR ohne Ticket', acts: DONE, pr: {} },
  { name: 'PR wartet auf Review', ticket: 'WEB-42', acts: DONE, isNoted: true, pr: { mergeStateStatus: 'BLOCKED', reviewDecision: 'REVIEW_REQUIRED', statusCheckRollup: [{ conclusion: 'SUCCESS' }] } },
  { name: 'PR freigegeben', ticket: 'WEB-42', acts: DONE, isNoted: true, pr: { mergeStateStatus: 'CLEAN', reviewDecision: 'APPROVED', statusCheckRollup: [{ conclusion: 'SUCCESS' }] } },
  { name: 'PR mit offenen Kommentaren', ticket: 'WEB-42', acts: DONE, isNoted: true, threads: 3, pr: { mergeStateStatus: 'CLEAN', reviewDecision: 'APPROVED', statusCheckRollup: [{ conclusion: 'SUCCESS' }] } },
  { name: 'PR mit roter CI', ticket: 'WEB-42', acts: DONE, isNoted: true, pr: { mergeStateStatus: 'BLOCKED', statusCheckRollup: ['lint', 'test (windows-latest)', 'e2e', 'types'].map(name => ({ name, conclusion: 'FAILURE' })) } },
  { name: 'PR hinter dem Ziel-Branch', ticket: 'WEB-42', acts: DONE, isNoted: true, pr: { mergeStateStatus: 'BEHIND', reviewDecision: 'APPROVED', statusCheckRollup: [{ conclusion: 'SUCCESS' }] } },
  { name: 'PR Entwurf', ticket: 'WEB-42', acts: DONE, isNoted: true, pr: { isDraft: true, statusCheckRollup: [{ conclusion: 'SUCCESS' }] } },
  { name: 'PR gemergt', ticket: 'WEB-42', acts: DONE, isNoted: true, pr: { state: 'MERGED', statusCheckRollup: [{ conclusion: 'SUCCESS' }] } },
  {
    name: 'Claude meldet sich',
    ticket: 'WEB-42',
    acts: ['edit'],
    live: { badges: [{ icon: 'agents', label: '3 Agenten' }, { icon: 'bug', label: '2 Befunde', tone: 'warning' }], next: { label: 'Befunde ansehen', prompt: 'Zeig mir die Befunde' } },
  },
  { name: 'Deployment läuft', ticket: 'WEB-42', acts: DONE, pr: { statusCheckRollup: [{ conclusion: 'SUCCESS' }] }, live: { badges: [{ icon: 'deploy', label: 'Deploy läuft', tone: 'info' }] } },
]

const WIDTHS = [98, 60]
for (const one of CASES) {
  test(`raster: ${one.name}`, GERMAN, async ($: any, on: any) => {
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('mcp.call', (_: unknown, e: unknown) => {
      if (one.linearDown) {
        return { deny: 'no connected MCP tool' }
      }
      const call = JSON.stringify(e)
      const ok = (value: unknown) => ({ value: { isError: false, content: [{ type: 'text', text: JSON.stringify(value) }] } })
      if (call.includes('"parentId"')) {
        const [done, total] = one.children ?? [0, 0]
        return ok({ issues: Array.from({ length: total }, (_, i) => ({ id: `WEB-${900 + i}`, title: 'Teil', status: i < done ? 'Done' : 'Todo', statusType: i < done ? 'completed' : 'unstarted', priority: 0 })) })
      }
      const blocker = (one.blockedBy ?? []).find(id => call.includes(`"${id}"`))
      if (call.includes('get_issue') && blocker !== undefined) {
        return ok({ id: blocker, title: 'Vorarbeit', status: 'In Progress', statusType: 'started', priority: { value: 3 }, url: '', team: 'Web', description: '' })
      }
      if (call.includes('list_comments')) {
        return ok({ comments: (one.comments ?? []).map(c => ({ author: { name: c.author }, body: c.body, createdAt: c.at })) })
      }
      if (call.includes('get_issue')) {
        return ok({
          id: one.ticket,
          title: one.title ?? 'Suche findet Namen mit Akzent',
          status: one.status?.[0] ?? 'In Progress',
          statusType: one.status?.[1] ?? 'started',
          priority: { value: one.priority ?? 2 },
          assignee: one.assignee ?? null,
          url: `https://linear.app/acme/issue/${one.ticket}`,
          team: 'Web',
          description: one.description ?? '',
          updatedAt: '2026-12-15T14:02:00Z',
          dueDate: one.due === undefined ? null : day(one.due),
          slaHighRiskAt: one.sla === undefined ? null : new Date(Date.now() - 3_600_000).toISOString(),
          slaBreachesAt: one.sla === 'breached' ? new Date(Date.now() - 600_000).toISOString() : one.sla === 'risk' ? new Date(Date.now() + 7_200_000).toISOString() : null,
          relations: { blockedBy: (one.blockedBy ?? []).map(id => ({ id, title: 'Vorarbeit' })), blocks: [], relatedTo: [], duplicateOf: null },
          releases: one.release === undefined ? [] : [{ name: one.release, version: one.release, stage: { name: 'Planned', type: 'planned' } }],
        })
      }
      const listed = (id: string, title: string, status: string, statusType: string, value: number) => ({ id, title, status, statusType, priority: { value }, team: 'Web' })
      if (one.panes && call.includes('list_issues')) {
        return ok({
          issues: [
            listed('WEB-42', 'Suche findet Namen mit Akzent', 'In Progress', 'started', 2),
            listed('WEB-51', 'Login merkt sich das letzte Konto', 'In Review', 'started', 3),
            listed('WEB-118', 'Export der Trefferliste als CSV mit allen sichtbaren Spalten und der aktuellen Sortierung', 'Todo', 'unstarted', 3),
            listed('WEB-7', 'Logo im Footer verlinken', 'Backlog', 'backlog', 0),
          ],
        })
      }
      return ok({ issues: [], statuses: [], comments: [], teams: [] })
    })
    let failing = false
    on('tool.call', () => (failing ? { result: { stdout: '' }, isError: true } : { result: { stdout: one.pr ? 'https://github.com/acme/web/pull/389' : '' } }))
    on('turn.complete', () => ({ text: '' }))
    on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
    on('clock.after', () => ({ value: undefined }))
    on('command.register', () => ({ value: { command: 'x' } }))
    on('tool.register', (_: unknown, e: { name: string }) => ({ value: { tool: e.name } }))
    on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
    on('process.run', (_: unknown, e: unknown) => {
      const argv = JSON.stringify(e)
      const ok = (stdout: string) => ({ value: { exitCode: 0, stderr: '', stdout } })
      if (argv.includes('"gh"')) {
        if (argv.includes('reviewThreads')) {
          return ok(JSON.stringify({ data: { repository: { pullRequest: { reviewThreads: { nodes: Array.from({ length: one.threads ?? 0 }, () => ({ isResolved: false })) } } } } }))
        }
        return one.pr
          ? ok(JSON.stringify({ number: 389, url: 'https://github.com/acme/web/pull/389', state: 'OPEN', title: 'Suche ignoriert Akzente', ...one.pr }))
          : { value: { exitCode: 1, stderr: 'no pull requests found', stdout: '' } }
      }
      if (argv.includes('rev-parse') && argv.includes('"HEAD"') && !argv.includes('abbrev-ref')) {
        return ok('259fdb9e1c7a4b02d6f3a8e9c0b1d2e3f4a5b6c7')
      }
      if (argv.includes('get-url')) {
        return ok('git@github.com:acme/web.git')
      }
      return argv.includes('--git-dir') || argv.includes('is-inside') ? ok('true') : ok('main')
    })
    const settle = async (): Promise<void> => {
      for (let i = 0; i < 400; i++) await Promise.resolve()
    }
    const turn = () => $.turn.complete({ reason: 'answer', answer: '', durationMs: 1, isAborted: false, turnId: 't' })
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await settle()
    if (one.ticket) {
      await $.prompt.submit({ text: `Weiter mit ${one.ticket}` })
    }
    for (const act of one.acts ?? []) {
      if (act === 'edit') {
        await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
      } else {
        failing = act.startsWith('!')
        await $.tool.call({ tool: 'Bash', command: act.replace('!', '') })
        failing = false
      }
    }
    if (one.isNoted) {
      await $.tool.call({ tool: 'mcp__claude_ai_Linear__save_comment', issueId: one.ticket, body: 'x' })
      await $.tool.call({ tool: 'mcp__basic-memory__write_note', title: 'x' })
    }
    await turn()
    await settle()
    if (one.plan !== undefined) {
      const texts = ['Suche nachstellen', 'Akzente im Index angleichen', 'Tests für Akzente ergänzen', 'Im Browser prüfen und mit der alten Suche vergleichen', 'Pull Request öffnen', 'Ticket aktualisieren']
      await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items: texts.map((content, i) => ({ content, status: i < one.plan! ? 'completed' : i === one.plan ? 'in_progress' : 'pending' })) })
    }
    if (one.live) {
      await $.tool.call({ tool: 'mcp__shipline__band', ...one.live })
    }
    await settle()
    const draw = async (label: string, spec: { surface: string; component: string; props: { bodyColumns: number }; requestId?: string }): Promise<void> => {
      let tree: unknown = null
      const ui = await $.ui.mount({ plugin: 'shipline', ...spec })
      try {
        await settle()
        tree = await ui.drawn()
      } catch {
        tree = null
      }
      console.log(`RASTER${JSON.stringify({ name: one.name, label, surface: spec.surface, bodyColumns: spec.props.bodyColumns, tree })}`)
      await ui.unmount()
    }
    const band = (surface: string, bodyColumns: number) => ({ surface, component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns, scroll: { offset: 0, bodyRows: 6 }, view: {} } })
    const pane = (surface: string, requestId: string) => ({ surface, component: 'Pane', requestId, props: { title: '', isFocused: false, bodyColumns: surface === 'terminal' ? 70 : 50, placement: 'inline', scroll: { offset: 0, bodyRows: 40 }, view: {} } })
    for (const bodyColumns of WIDTHS) {
      await draw('Leiste', band('desktop', bodyColumns))
    }
    for (const bodyColumns of [110, 60]) {
      await draw('Leiste', band('vscode', bodyColumns))
    }
    await draw('Leiste', band('terminal', 120))
    await draw('Übersicht', pane('vscode', 'shipline-overview'))
    if (one.panes) {
      const press = async (spec: unknown, key: string): Promise<void> => {
        const ui = await $.ui.mount({ plugin: 'shipline', ...(spec as object) })
        await ui.press({ key })
        await settle()
        await ui.unmount()
      }
      await $.command.run({ command: 'ticket', args: '' })
      await settle()
      for (const surface of ['desktop', 'vscode', 'terminal']) {
        await draw('Ticketfenster', pane(surface, 'shipline-ticket'))
        await draw('Legende', pane(surface, 'shipline-icons'))
      }
      await press(pane('desktop', 'shipline-ticket'), 'choose')
      for (const surface of ['desktop', 'vscode', 'terminal']) {
        await draw('Ticket wählen', pane(surface, 'shipline-ticket'))
      }
      await press(band('vscode', 110), 'issues')
      await draw('Ticketliste', pane('vscode', 'shipline-issues'))
    }
  })
}
