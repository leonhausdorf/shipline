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
  plan?: number
  live?: Record<string, unknown>
}

const DONE = ['edit', 'npm test && git commit -m x && git push && gh pr create']
const DESCRIPTION =
  'Wer nach „Rene“ sucht, soll auch „René“ finden. Gilt für Kundennamen und Ansprechpartner, nicht für Ticketnummern.\n\n## Umfang\n\n* Suche in der Kundenliste\n* Suche im Ticketfenster, siehe <issue id="x" label="WEB-40" href="https://linear.app/acme/issue/WEB-40" />\n\nAkzente werden beim Vergleich ignoriert, die Anzeige bleibt unverändert.'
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
  { name: 'Ticket mit Plan', ticket: 'WEB-42', acts: ['edit'], plan: 3, description: DESCRIPTION, comments: COMMENTS, assignee: 'Mara Lindholt' },
  { name: 'Linear nicht erreichbar', ticket: 'WEB-42', acts: ['edit'], linearDown: true },
  { name: 'YouTrack-Ticket', ticket: 'SHOPWEB-243', acts: ['edit'] },
  { name: 'Ohne Ticket', acts: ['edit'] },
  { name: 'Tests rot', ticket: 'WEB-42', acts: ['edit', '!npm test'], description: DESCRIPTION, comments: COMMENTS, assignee: 'Mara Lindholt' },
  { name: 'PR CI läuft', ticket: 'WEB-42', acts: DONE, pr: { statusCheckRollup: [{ status: 'IN_PROGRESS' }] }, description: DESCRIPTION, comments: COMMENTS, assignee: 'Mara Lindholt' },
  { name: 'PR Konflikt', ticket: 'WEB-42', acts: DONE, pr: { mergeStateStatus: 'DIRTY' } },
  { name: 'PR ohne Ticket', acts: DONE, pr: {} },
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
    on('mcp.call', (_: unknown, e: unknown) => {
      if (one.linearDown) {
        return { deny: 'no connected MCP tool' }
      }
      const call = JSON.stringify(e)
      const ok = (value: unknown) => ({ value: { isError: false, content: [{ type: 'text', text: JSON.stringify(value) }] } })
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
        return one.pr
          ? ok(JSON.stringify({ number: 389, url: 'https://github.com/acme/web/pull/389', state: 'OPEN', title: 'Suche ignoriert Akzente', ...one.pr }))
          : { value: { exitCode: 1, stderr: 'no pull requests found', stdout: '' } }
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
    for (const bodyColumns of WIDTHS) {
      const props = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns, scroll: { offset: 0, bodyRows: 6 }, view: {} }
      const ui = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props })
      let tree: unknown = null
      try {
        tree = await ui.drawn()
      } catch {
        tree = null
      }
      console.log(`RASTER${JSON.stringify({ name: one.name, bodyColumns, tree })}`)
      await ui.unmount()
    }
  })
}
