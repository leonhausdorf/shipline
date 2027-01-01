import { jiraPage, jiraSearch, jiraSites } from './jira'
import { describe, expect, test } from 'claude-code/testing'

import { ENGLISH, GERMAN } from './testing'
import { fitBand, isOneLine } from './vscode'

const LIN = 'mcp__claude_ai_Linear'
const PR_URL = 'https://github.com/acme/shop/pull/389'
const ISSUE = {
  id: 'ABC-12',
  title: 'Suche findet Umlaute nicht',
  description: 'Wer „Müller“ sucht, findet nichts. Siehe `search.ts`.',
  priority: { value: 2, name: 'High' },
  url: 'https://linear.app/acme/issue/ABC-12',
  status: 'In Progress',
  statusType: 'started',
  team: 'Webshop',
}
/** Two open issues as search_issues of YouTrack returns them. */
const YOUTRACK = [
  { id: 'INF-7', url: 'https://acme.youtrack.cloud/issue/INF-7', summary: 'Server umziehen', resolvedAt: null, customFields: { State: 'In Bearbeitung', Priority: 'Showstopper' } },
  { id: 'NET-3', url: 'https://acme.youtrack.cloud/issue/NET-3', summary: 'Login prüfen', resolvedAt: null, customFields: { State: 'Offen', Priority: 'Normal' } },
  // OPS is a Linear team too (testing.ts), as while moving from one system to the other.
  { id: 'OPS-1022', url: 'https://acme.youtrack.cloud/issue/OPS-1022', summary: 'Zentrale einrichten', resolvedAt: null, customFields: { State: 'Offen', Priority: 'Normal' } },
]
/** Jira as its REST interface writes issues; the connector was not at hand, so its answer is an assumption. */
const JIRA_SITES = [{ id: 'c1', url: 'https://acme.atlassian.net' }, { id: 'c1', url: 'https://acme.atlassian.net' }]
const JIRA = [
  { key: 'PAY-5', fields: { summary: 'Rechnung als PDF', status: { name: 'Wird geprüft', statusCategory: { key: 'indeterminate' } }, priority: { name: 'Highest' }, assignee: { displayName: 'Mara Lindt' }, duedate: '2027-01-04' } },
  // Of a known project, but not in my list.
  { key: 'PAY-90', fields: { summary: 'Mahnung verschicken', status: { name: 'Zu erledigen', statusCategory: { key: 'new' } }, priority: { name: 'Low' } } },
]
const JIRA_TOOLS = ['searchJiraIssuesUsingJql', 'getAccessibleAtlassianResources'].map(name => ({ name: `mcp__atlassian__${name}`, description: '', mcp: true }))
const YOUTRACK_TOOLS = ['search_issues', 'get_issue_fields_schema', 'log_work'].map(name => ({ name: `mcp__youtrack__${name}`, description: '', mcp: true }))
/** Open, but not mine: only a search for its number finds it. */
const NOT_MINE = { ...YOUTRACK[2]!, id: 'OPS-900', url: 'https://acme.youtrack.cloud/issue/OPS-900', summary: 'Firewall prüfen' }
const SHA = '259fdb9aa7ce2f2e5f1f0f3c9e0f7a4b1c2d3e4f'
const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 90, scroll: { offset: 0, bodyRows: 6 }, view: {} }
const PANE = { title: '', isFocused: false, bodyColumns: 50, placement: 'inline', scroll: { offset: 0, bodyRows: 20 }, view: {} }

const settle = async (): Promise<void> => {
  for (let i = 0; i < 1000; i++) await Promise.resolve()
}

/** Engine with Linear, git and gh as mocks; notes what reaches prompt, panes and clipboard. */
function engine(on: any, linear: { isDown: boolean } = { isDown: false }, youtrack: { isDown: boolean } = { isDown: false }): { filled: string[]; opened: string[]; copied: string[] } {
  const seen = { filled: [] as string[], opened: [] as string[], copied: [] as string[] }
  on('mcp.call', (_: unknown, e: any) => {
    if (e.server === 'youtrack') {
      if (youtrack.isDown) return { value: { content: [{ type: 'text', text: 'YouTrack is resting' }], isError: true } }
      const query = String(e.args?.query)
      const issuesPage = query.startsWith('issue ID') ? [...YOUTRACK, NOT_MINE].filter(one => query.endsWith(one.id)) : YOUTRACK
      return { value: { content: [{ type: 'text', text: JSON.stringify({ issuesPage, hasNextPage: false }) }], isError: false } }
    }
    if (e.server === 'atlassian') {
      const jql = String(e.args?.jql)
      const text = e.tool === 'getAccessibleAtlassianResources' ? JIRA_SITES : { issues: jql.startsWith('key') ? JIRA.filter(one => jql.includes(`"${one.key}"`)) : JIRA.slice(0, 1) }
      return { value: { content: [{ type: 'text', text: JSON.stringify(text) }], isError: false } }
    }
    if (e.server !== 'claude.ai Linear') return { deny: `no connected MCP tool "${e.tool}" on a server named "${e.server}"` }
    // The wording is made up on purpose: nothing may depend on it.
    if (linear.isDown || (e.tool === 'get_issue' && String(e.args?.id).startsWith('OPS-'))) {
      return { value: { content: [{ type: 'text', text: 'Nope' }], isError: true } }
    }
    const answers: Record<string, unknown> = {
      get_issue: ISSUE,
      list_comments: { comments: [{ author: { name: 'Mara Lindt' }, body: 'Index fehlt', createdAt: '2026-12-15T10:00:00Z' }] },
      list_issues: { issues: e.args?.parentId ? [] : [{ ...ISSUE, id: 'ABC-14', title: 'Export bauen' }] },
    }
    return { value: { content: [{ type: 'text', text: JSON.stringify(answers[e.tool] ?? {}) }], isError: false } }
  })
  on('process.run', (_: unknown, e: any) => {
    const line = (e.argv as string[]).join(' ')
    const stdout = line.startsWith('gh api graphql') && line.includes('reviewThreads')
      ? JSON.stringify({ data: { repository: { pullRequest: { reviewThreads: { nodes: [{ isResolved: false }, { isResolved: false }, { isResolved: true }] } } } } })
      : line.startsWith('gh pr view')
      ? JSON.stringify({ number: 389, url: PR_URL, title: 'Suche', state: 'OPEN', isDraft: false })
      : line === 'git rev-parse HEAD' ? SHA : line.startsWith('git remote') ? 'https://github.com/acme/shop.git' : line.includes('--abbrev-ref') ? 'suche' : ''
    return { value: { exitCode: stdout === '' ? 1 : 0, stdout, stderr: '' } }
  })
  on('tool.call', (_: unknown, e: any) => ({ result: { stdout: String(e.command ?? '').includes('gh pr create') ? PR_URL : '', stderr: '', interrupted: false } }))
  on('turn.complete', () => ({ text: '' }))
  on('clock.after', () => ({ value: undefined }))
  on('prompt.read', () => ({ value: { text: '', cursor: 0 } }))
  on('prompt.fill', (_: unknown, e: any) => { seen.filled.push(e.text); return { isFilled: true } })
  on('ui.open', (_: unknown, e: any) => { seen.opened.push(e.id); return { value: { isPlaced: true } } })
  on('ui.copy', (_: unknown, e: any) => { seen.copied.push(e.text); return { value: { isCopied: true } } })
  return seen
}

async function work($: any, ticket = true): Promise<void> {
  if (ticket) await $.tool.call({ tool: `${LIN}__get_issue`, id: 'ABC-12' })
  await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
  await $.tool.call({ tool: 'Bash', command: 'gh pr create --fill' })
  await $.turn.complete({ reason: 'answer', answer: '', durationMs: 1, isAborted: false, turnId: 't1' })
  await settle()
}
const band = ($: any, bodyColumns = 90): Promise<any> =>
  $.ui.mount({ plugin: 'shipline', surface: 'vscode', component: 'AbovePrompt', props: { ...BAND, bodyColumns } })
const overview = ($: any, surface = 'vscode'): Promise<any> =>
  $.ui.mount({ plugin: 'shipline', surface, component: 'Pane', requestId: 'shipline-overview', props: PANE })

/** What VS Code ignores or refuses; whatever relies on it would be invisible or misplaced there. */
function unsupported(node: any, found: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach(one => unsupported(one, found))
  else if (typeof node === 'object' && node !== null) {
    const props = node.props ?? {}
    for (const name of ['hover', 'position', 'top', 'bottom', 'left', 'right', 'size']) if (name in props) found.push(`${node.type}.${name}`)
    if (props.display === 'none') found.push(`${node.type}.display`)
    for (const [name, value] of Object.entries(props)) if (typeof value === 'number' && value < 0) found.push(`${node.type}.${name} negative`)
    if (node.type === 'Button' && typeof props.label !== 'string') found.push('Button without label')
    unsupported(node.children ?? props.children, found)
  }
  return found
}

describe('VS Code', () => {
  test('one line while the title keeps a readable rest, otherwise the actions wrap', async () => {
    expect(isOneLine(90, 350, 40)).toBe(true)
    expect(isOneLine(45, 350, 40)).toBe(false)
    // A short title needs less.
    expect(isOneLine(55, 350, 5)).toBe(true)
  })

  test('never more than two lines: tasks and Claude\'s badges give way, the pull request stays', async () => {
    const parts = { front: 100, buttons: 210, title: 30, tasks: [62], lead: [92, 110], own: [48, 48] }
    expect(fitBand(120, parts)).toEqual({ lines: 1, hasTasks: true, lead: 2, own: 2, title: 25 })
    expect(fitBand(70, parts)).toEqual({ lines: 2, hasTasks: true, lead: 2, own: 2, title: 18 })
    expect(fitBand(42, parts)).toEqual({ lines: 2, hasTasks: false, lead: 1, own: 1, title: 14 })
    expect(fitBand(20, parts).lead).toBe(1)
  })

  test('band is there before anything happened, the desktop app stays quiet', GERMAN, async ($, on) => {
    engine(on)
    const ui = await band($)
    const tree = await ui.drawn()
    expect(JSON.stringify(tree)).toContain('Noch keine Änderung')
    expect(unsupported(tree)).toEqual([])
    expect(await ui.find({ key: 'issues' })).toBeDefined()
    await ui.unmount()
  })

  test('issues beside the chat: list, search, hand over to Claude', GERMAN, async ($, on) => {
    const seen = engine(on)
    const ui = await band($)
    await ui.press({ key: 'issues' })
    await ui.unmount()
    await settle()
    expect(seen.opened).toEqual(['shipline-issues'])
    const pane = await $.ui.mount({ plugin: 'shipline', surface: 'vscode', component: 'Pane', requestId: 'shipline-issues', props: PANE } as never)
    const tree = await pane.drawn()
    for (const part of ['ABC-14', 'Export bauen', 'In Arbeit (1)', 'Meine offenen Tickets']) expect(JSON.stringify(tree)).toContain(part)
    expect(unsupported(tree)).toEqual([])
    await pane.press({ key: 'take-ABC-14' })
    expect(seen.filled.length).toBe(1)
    expect(seen.filled[0]).toContain('ABC-14')
    await pane.unmount()
  })

  test('issues and the active ticket also come from YouTrack', GERMAN, async ($, on) => {
    const seen = engine(on)
    on('tool.list', () => ({ value: YOUTRACK_TOOLS }) as never)
    on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }) as never)
    await $.prompt.submit({ text: 'Bitte INF-7 ansehen' } as never)
    await settle()
    let ui = await band($)
    let drawn = JSON.stringify(await ui.drawn())
    for (const part of ['INF-7', 'Server umziehen', 'https://acme.youtrack.cloud/issue/INF-7', 'Status: In Bearbeitung']) expect(drawn).toContain(part)
    await ui.press({ key: 'issues' })
    await ui.unmount()
    await settle()
    const pane = await $.ui.mount({ plugin: 'shipline', surface: 'vscode', component: 'Pane', requestId: 'shipline-issues', props: PANE } as never)
    drawn = JSON.stringify(await pane.drawn())
    for (const part of ['In Arbeit (1)', 'Offen (2)', 'Login prüfen']) expect(drawn).toContain(part)
    await pane.press({ key: 'take-NET-3' })
    expect(seen.filled[0]).toContain('NET-3')
    await pane.unmount()
    await settle()
    ui = await band($)
    expect(JSON.stringify(await ui.drawn())).toContain('Login prüfen')
    await ui.unmount()
    // The same key in both systems: the ticket decides, not the key.
    for (const [id, title] of [['OPS-1022', 'Zentrale einrichten'], ['OPS-900', 'Firewall prüfen']]) {
      await $.prompt.submit({ text: `Jetzt ${id}` } as never)
      await settle()
      ui = await band($)
      drawn = JSON.stringify(await ui.drawn())
      for (const part of [title, `https://acme.youtrack.cloud/issue/${id}`]) expect(drawn).toContain(part)
      await ui.unmount()
    }
  })

  test('issues and the active ticket also come from Jira', GERMAN, async ($, on) => {
    const seen = engine(on)
    on('tool.list', () => ({ value: JIRA_TOOLS }) as never)
    on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }) as never)
    await $.prompt.submit({ text: 'Bitte PAY-90 ansehen' } as never)
    await settle()
    let ui = await band($)
    let drawn = JSON.stringify(await ui.drawn())
    for (const part of ['PAY-90', 'Mahnung verschicken', 'https://acme.atlassian.net/browse/PAY-90', 'Status: Zu erledigen']) expect(drawn).toContain(part)
    await ui.press({ key: 'issues' })
    await ui.unmount()
    await settle()
    const pane = await $.ui.mount({ plugin: 'shipline', surface: 'vscode', component: 'Pane', requestId: 'shipline-issues', props: PANE } as never)
    drawn = JSON.stringify(await pane.drawn())
    for (const part of ['In Arbeit (1)', 'Rechnung als PDF']) expect(drawn).toContain(part)
    await pane.press({ key: 'take-PAY-5' })
    expect(seen.filled[0]).toContain('PAY-5')
    await pane.unmount()
    expect(JSON.stringify(await $.command.run({ command: 'shipline', args: '' } as never))).toContain('Jira: verbunden.')
  })

  test('Jira answers: both list shapes, sites and a search that cannot be changed', () => {
    const site = { id: 'c1', url: 'https://acme.atlassian.net' }
    expect(jiraSites(JIRA_SITES)).toEqual([site])
    expect(jiraSites([{ id: 'x', url: 'http://evil' }])).toEqual([])
    const flat = jiraPage({ issues: JIRA, isLast: false }, site)
    expect(flat.hasMore).toBe(true)
    expect(flat.issues.map(one => [one.id, one.statusType, one.priority, one.dueDate])).toEqual([['PAY-5', 'started', 1, '2027-01-04'], ['PAY-90', 'unstarted', 4, null]])
    expect(jiraPage({ issues: { nodes: JIRA, pageInfo: { hasNextPage: false } } }, site)).toEqual({ issues: flat.issues, hasMore: false })
    expect(() => jiraPage({ results: [] }, site)).toThrow()
    expect(jiraSearch('pdf" OR project = X')).toContain('text ~ "pdf OR project X" AND')
    expect(jiraSearch('pay-90')).toBe('key = "PAY-90"')
  })

  test('while Linear is down, a ticket of a shared key is not taken from YouTrack', GERMAN, async ($, on) => {
    const linear = { isDown: false }
    engine(on, linear)
    on('tool.list', () => ({ value: YOUTRACK_TOOLS }) as never)
    on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }) as never)
    await $.prompt.submit({ text: 'Hallo' } as never)
    await settle()
    linear.isDown = true
    await $.prompt.submit({ text: 'Bitte OPS-900 ansehen' } as never)
    await settle()
    const ui = await band($)
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('OPS-900')
    expect(drawn).not.toContain('Firewall prüfen')
    await ui.unmount()
  })

  test('/shipline names the system that failed', GERMAN, async ($, on) => {
    const youtrack = { isDown: false }
    engine(on, { isDown: false }, youtrack)
    on('tool.list', () => ({ value: YOUTRACK_TOOLS }) as never)
    on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }) as never)
    const state = async (): Promise<string> => JSON.stringify(await $.command.run({ command: 'shipline', args: '' } as never))
    await $.prompt.submit({ text: 'Bitte INF-7 ansehen' } as never)
    await settle()
    expect(await state()).toContain('YouTrack: verbunden.')
    youtrack.isDown = true
    await $.prompt.submit({ text: 'Jetzt NET-3' } as never)
    await settle()
    const failed = await state()
    expect(failed).toContain('YouTrack: YouTrack is resting')
    expect(failed).not.toContain('Linear: YouTrack is resting')
  })

  test('Issues leaves an open ticket panel and its search alone', GERMAN, async ($, on) => {
    engine(on)
    await work($)
    const props = { component: 'Pane', requestId: 'shipline-ticket', props: PANE }
    await $.command.run({ command: 'ticket', args: 'ABC-12' } as never)
    await settle()
    const panel = await $.ui.mount({ plugin: 'shipline', surface: 'vscode', ...props } as never)
    const before = JSON.stringify(await panel.drawn()).replace(/"handle":\d+/g, '')
    expect(before).toContain('Index fehlt')
    const ui = await band($)
    await ui.press({ key: 'issues' })
    await ui.unmount()
    await settle()
    expect(JSON.stringify(await panel.drawn()).replace(/"handle":\d+/g, '')).toBe(before)
    await panel.unmount()
  })

  test('without YouTrack the tools are not listed again at every message', GERMAN, async ($, on) => {
    engine(on)
    let lists = 0
    on('tool.list', () => {
      lists += 1
      return { value: ['save_issue', 'list_issue_statuses'].map(name => ({ name: `${LIN}__${name}`, description: '', mcp: true })) } as never
    })
    on('prompt.submit', (_: unknown, e: any) => ({ text: e.text }) as never)
    await $.prompt.submit({ text: 'eins' } as never)
    await settle()
    const known = lists
    for (const text of ['zwei', 'drei', 'vier']) {
      await $.prompt.submit({ text } as never)
      await settle()
    }
    expect(lists).toBe(known)
  })

  test('band shows ticket, PR and next step, only with what VS Code draws', GERMAN, async ($, on) => {
    const seen = engine(on)
    await work($)
    for (const columns of [30, 50, 90, 200]) {
      const ui = await band($, columns)
      const tree = await ui.drawn()
      const drawn = JSON.stringify(tree)
      for (const part of ['ABC-12', 'Suche findet', 'Status: In Progress', 'PR #389: Offen']) expect(drawn).toContain(part)
      expect(unsupported(tree)).toEqual([])
      // The next step is visible at every width, as a button with its name.
      expect((await ui.find({ key: 'insert' }))?.text).toBe('Prüfen')
      await ui.unmount()
    }
    const ui = await band($)
    await ui.press({ key: 'insert' })
    expect(seen.filled.length).toBe(1)
    expect(seen.filled[0]!.length).toBeGreaterThan(10)
    await ui.press({ key: 'overview' })
    expect(seen.opened).toEqual(['shipline-overview'])
    await ui.unmount()
  })

  test('overview explains what the desktop app shows on hover', GERMAN, async ($, on) => {
    const seen = engine(on)
    await work($)
    const ui = await overview($)
    const tree = await ui.drawn()
    const drawn = JSON.stringify(tree)
    for (const part of ['Legt diesen Auftrag ins Eingabefeld', 'Suche findet Umlaute nicht', 'Wer „Müller“ sucht', 'Mara Lindt', 'Index fehlt', '#389', '2 offene Kommentare', '259fdb9', 'Auf GitHub öffnen', 'Auf Linear öffnen']) {
      expect(drawn).toContain(part)
    }
    expect(unsupported(tree)).toEqual([])
    // Inline code in the description is drawn on its own, without the backticks.
    expect(drawn).toContain('search.ts')
    expect(drawn.includes('`')).toBe(false)
    await ui.press({ key: 'insert' })
    expect(seen.filled.length).toBe(1)
    await ui.press({ key: 'copy-sha' })
    expect(seen.copied).toEqual([SHA])
    expect((await ui.find({ key: 'copy-sha' }))?.text).toBe('Kopiert')
    await ui.unmount()
  })

  test('works without a ticket system, also before anything happened', { options: { ...ENGLISH.options, tickets: 'off', linear_teams: '' } }, async ($, on) => {
    engine(on)
    const empty = await overview($)
    expect(unsupported(await empty.drawn())).toEqual([])
    await empty.unmount()
    await work($, false)
    const ui = await band($)
    const drawn = JSON.stringify(await ui.drawn())
    // The title of the pull request stands in for the ticket.
    expect(drawn).toContain(PR_URL)
    expect(drawn).toContain('"overview"')
    expect(/[äöüß]/i.test(drawn)).toBe(false)
    await ui.unmount()
  })

  test('ticket panel and legend also draw there; the overview survives a terminal', GERMAN, async ($, on) => {
    engine(on)
    await work($)
    for (const requestId of ['shipline-ticket', 'shipline-icons']) {
      const ui = await $.ui.mount({ plugin: 'shipline', surface: 'vscode', component: 'Pane', requestId, props: PANE } as never)
      expect(unsupported(await ui.drawn())).toEqual([])
      await ui.unmount()
    }
    const terminal = await overview($, 'terminal')
    expect(JSON.stringify(await terminal.drawn())).toContain('Suche findet')
    await terminal.unmount()
  })
})
