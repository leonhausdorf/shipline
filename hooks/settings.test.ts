import { describe, expect, mock, test } from 'claude-code/testing'

import { languageFrom, setLanguage } from './i18n'
import { viewOf } from './layout'
import { teamsOf, workspaceOf } from './linear'
import { ENGLISH, useSettings } from './testing'
import { themed } from './theme'
import { EMPTY, configure, isLinear, isYouTrack, kindsOf, learnServers, record, ticketIn, ticketUrl } from './track'

const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 160, scroll: { offset: 0, bodyRows: 6 }, view: {} }
const settle = async (): Promise<void> => { for (let i = 0; i < 600; i++) await Promise.resolve() }
const drawn = async ($: any, surface: 'desktop' | 'terminal' = 'desktop'): Promise<string> => {
  await settle()
  const ui = await $.ui.mount({ plugin: 'shipline', surface, component: 'AbovePrompt', props: BAND })
  // Without the element keys: nobody sees them.
  const text = JSON.stringify(await ui.drawn()).replace(/"key":"[^"]*",?/g, '')
  await ui.unmount()
  return text
}
/** What every session answers, without Linear and without a repository. */
function host(on: any, tools: string[] = [], language?: string, taken?: string): void {
  mock.clock(on)
  mock.store(on)
  on('command.register', (_: unknown, e: { name: string }) => (e.name === taken ? { deny: `"/${taken}" refused: the plugin other registered it already` } : { value: { command: e.name } }))
  on('tool.register', (_: unknown, e: { name: string }) => ({ value: { tool: e.name } }))
  on('tool.list', () => ({ value: tools.map(name => ({ name, description: '', mcp: true })) }))
  on('settings.read', () => ({ value: language === undefined ? {} : { language } }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: { stdout: '' } }))
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_: unknown, e: { text: string }) => ({ text: e.text }))
  on('fs.exists', () => ({ value: false }))
}
const START = { cwd: '/', surface: 'desktop', isInteractive: true }

describe('Language', () => {
  test('setting before Claude Code, otherwise English', async () => {
    expect(languageFrom('de', ['English'])).toBe('de')
    expect(languageFrom('en', ['Deutsch'])).toBe('en')
    expect(['Deutsch', 'German', 'de', 'de-AT', 'german (formal)'].map(hint => languageFrom('auto', [hint]))).toEqual(['de', 'de', 'de', 'de', 'de'])
    expect(['Dutch', 'Danish', 'English', '', undefined].map(hint => languageFrom('auto', [hint]))).toEqual(['en', 'en', 'en', 'en', 'en'])
  })

  test('follows the language of Claude Code', async ($: any, on: any) => {
    host(on, [], 'Deutsch')
    on('process.run', () => ({ value: { exitCode: 0, stdout: 'main', stderr: '' } }))
    await $.session.start(START)
    await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
    expect(await drawn($)).toContain('Als Nächstes: Prüfen')
  })

  test('English', ENGLISH, async ($: any, on: any) => {
    host(on)
    on('mcp.call', () => ({ deny: 'no connected MCP tool' }))
    on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }))
    await $.prompt.submit({ text: 'Work on ABC-12' })
    await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    const text = await drawn($)
    for (const part of ['Last: Tested', 'Up next: Commit', 'Claude saves the changes as a commit.', 'Opens the ticket in the side panel', 'Please commit the changes from this session.']) {
      expect(text).toContain(part)
    }
    expect(/[äöüß„]/i.test(text)).toBe(false)
    const terminal = await drawn($, 'terminal')
    expect(terminal).toContain('Checks')
    expect(/[äöüß„]/i.test(terminal)).toBe(false)
  })
})

describe('Without settings', () => {
  test('starts although another plugin has /ticket, and /shipline says so', async ($: any, on: any) => {
    host(on, [], undefined, 'ticket')
    on('process.run', () => ({ value: { exitCode: 0, stdout: 'main', stderr: '' } }))
    await $.session.start(START)
    await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
    expect(await drawn($)).toContain('Up next: Run checks')
    expect(JSON.stringify(await $.command.run({ command: 'shipline', args: '' }))).toContain('/ticket belongs to another plugin')
  })

  test('no ticket and no notes required, everything is done after the push', async ($: any, on: any) => {
    host(on)
    on('process.run', (_: unknown, e: unknown) => ({ value: JSON.stringify(e).includes('rev-parse') ? { exitCode: 0, stdout: 'main', stderr: '' } : { exitCode: 1, stdout: '', stderr: '' } }))
    await $.session.start(START)
    await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
    const open = await drawn($)
    expect(open).toContain('Up next: Run checks')
    expect(/ticket/i.test(open)).toBe(false)
    await $.tool.call({ tool: 'Bash', command: 'npm test && git commit -am x && git push' })
    expect(await drawn($)).toContain('All steps are done')
    const terminal = await drawn($, 'terminal')
    expect(terminal).toContain('Done')
    expect(/ticket|notes/i.test(terminal)).toBe(false)
  })

  test('GitHub issue counts even without a ticket system', async () => {
    setLanguage('en')
    configure({})
    const view = viewOf({ ...record(EMPTY, 'edit', true), ticket: 'shop#4', tickets: ['shop#4'] }, { tickets: false, journal: false })
    expect(view.steps.map(step => step.kind)).toEqual(['check', 'commit', 'push', 'note'])
    useSettings(ENGLISH)
  })

  test('Linear detected by its tools, teams and address learned', async ($: any, on: any) => {
    const server = '7c1f0a52-0000-4000-8000-000000000001'
    host(on, [`mcp__${server}__save_issue`, `mcp__${server}__list_issue_statuses`, `mcp__${server}__get_issue`])
    on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }))
    const calls: string[] = []
    on('mcp.call', (_: unknown, e: any) => {
      calls.push(`${e.server === server} ${e.tool} ${e.args?.cursor ?? ''}`.trim())
      const answer = e.tool === 'list_teams'
        ? e.args.cursor === undefined ? { teams: [{ key: 'SEA' }], hasNextPage: true, cursor: 'p2' } : { teams: [{ key: 'SKY' }], hasNextPage: false }
        : { id: e.args.id, title: 'Export', status: 'Todo', statusType: 'unstarted', priority: 3, url: `https://linear.app/acme/issue/${e.args.id}/export` }
      return { value: { content: [{ type: 'text', text: JSON.stringify(answer) }], isError: false } }
    })
    await $.session.start(START)
    await settle()
    expect(calls).toEqual(['true list_teams', 'true list_teams p2'])
    await $.prompt.submit({ text: 'GPT-5 soll SKY-7 bauen' })
    const text = await drawn($)
    expect(text).toContain('SKY-7')
    expect(text).toContain('https://linear.app/acme/issue/SKY-7')
    // The ticket is loaded: priority in the band, its preview on hover.
    expect(text).toContain('Priority: Medium')
    expect(text).toContain('"size":"heading"')
  })

  test('a ticket in the very first message counts as soon as its team is known', async ($: any, on: any) => {
    host(on, ['mcp__claude_ai_Linear__save_issue', 'mcp__claude_ai_Linear__list_issue_statuses'])
    on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '' } }))
    let free = () => {}
    const loading = new Promise<void>(done => { free = done })
    on('mcp.call', async (_: unknown, e: any) => {
      if (e.tool === 'list_teams') await loading
      const answer = e.tool === 'list_teams' ? { teams: [{ key: 'SKY' }], hasNextPage: false } : { id: e.args.id, title: 'Export', status: 'Todo', statusType: 'unstarted', priority: 3, url: `https://linear.app/acme/issue/${e.args.id}/export` }
      return { value: { content: [{ type: 'text', text: JSON.stringify(answer) }], isError: false } }
    })
    await $.session.start(START)
    await $.prompt.submit({ text: 'Work on SKY-7' })
    expect(await drawn($)).not.toContain('SKY-7')
    free()
    await settle()
    expect(await drawn($)).toContain('https://linear.app/acme/issue/SKY-7')
  })
})

describe('Detection', () => {
  test('servers, keys and links', async () => {
    configure({ linear_teams: 'abc; WEB', ticket_prefixes: 'SHOP', ticket_url: 'https://example.com/browse/{id}', notes_tools: 'mcp__wiki__*' })
    expect(isLinear('mcp__x1__get_issue')).toBe(false)
    expect(learnServers(['Read', 'mcp__y1__log_work', 'mcp__y1__get_issue_fields_schema'])).toBe(true)
    expect(learnServers(['mcp__x1__save_issue', 'mcp__x1__list_issue_statuses'])).toBe(true)
    expect([isLinear('mcp__x1__get_issue'), isYouTrack('mcp__y1__get_issue'), isLinear('mcp__y1__get_issue')]).toEqual([true, true, false])
    expect(kindsOf('mcp__atlassian__addCommentToJiraIssue', {})).toEqual(['note'])
    expect(kindsOf('mcp__monitor__update_issue', {})).toEqual([])
    expect([ticketIn('shop 43 bitte'), ticketIn('ABC-1'), ticketIn('abc-1'), ticketIn('UTF-8')]).toEqual(['SHOP-43', 'ABC-1', undefined, undefined])
    expect(ticketUrl('SHOP-43')).toBe('https://example.com/browse/SHOP-43')
    expect([kindsOf('mcp__wiki__save', {}), kindsOf('mcp__wikis__save', {})]).toEqual([['journal'], []])
    configure({ ticket_url: 'javascript:{id}', ticket_prefixes: 'SHOP' })
    expect(ticketUrl('SHOP-43')).toBe(undefined)
    expect(workspaceOf('https://linear.app/acme/issue/ABC-1/x')).toBe('https://linear.app/acme')
    expect(teamsOf({ teams: [{ key: 'ABC' }], hasNextPage: true, cursor: 'x' })).toEqual({ keys: ['ABC'], cursor: 'x' })
    useSettings(ENGLISH)
  })
})

describe('Theme', () => {
  test('light colors only in the light theme and only for what is used', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path fill="#3fb950"/></svg>'
    expect(themed(svg)).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path fill="#3fb950"/><style>@media (prefers-color-scheme:light){[fill="#3fb950"]{fill:#116329}[stroke="#3fb950"]{stroke:#116329}}</style></svg>')
    expect(themed('<svg/>')).toBe('<svg/>')
  })
})
