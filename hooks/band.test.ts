import { describe, expect, test } from 'claude-code/testing'

import { densityFor, viewOf } from './layout'
import { EMPTY, addTicket, ghIssueIn, kindsOf, normalize, prIn, prStatus, record, stateOf, ticketIn, ticketUrl } from './track'
import { GERMAN, useSettings } from './testing'

useSettings(GERMAN)

const YT = 'mcp__youtrack'
const LIN = 'mcp__claude_ai_Linear'

describe('Classification', () => {
  test('steps', async () => {
    expect(kindsOf('Edit', { file_path: 'app/Models/Ticket.php' })).toEqual(['edit'])
    expect(kindsOf('Write', { file_path: 'C:/Users/x/.claude/projects/p/memory/a.md' })).toEqual([])
    expect(kindsOf('Bash', { command: 'php artisan test --filter=Zeit' })).toEqual(['check'])
    expect(kindsOf('Bash', { command: 'npx vue-tsc --noEmit && git commit -am "x" && git push' })).toEqual([
      'check',
      'commit',
      'push',
    ])
    expect(kindsOf(`${YT}__add_issue_comment`, { issueId: 'SHOPWEB-243', text: 'live' })).toEqual(['note'])
    expect(kindsOf(`${LIN}__save_comment`, { issueId: 'WEB-13', body: 'x' })).toEqual(['note'])
    expect(kindsOf(`${LIN}__save_issue`, { id: 'WEB-13', state: 'Done' })).toEqual(['note'])
    expect(kindsOf(`${LIN}__list_issues`, {})).toEqual([])
    expect(kindsOf('mcp__basic-memory__write_note', { title: 'x' })).toEqual(['journal'])
    expect(kindsOf('mcp__basic-memory__read_note', {})).toEqual([])
    expect(kindsOf('Bash', { command: 'gh issue comment 42 -R acme/console -b "ok"' })).toEqual(['note'])
    expect(kindsOf('Bash', { command: 'gh pr create --title "WEB-13 Fix"' })).toEqual(['push'])
    expect(kindsOf('Bash', { command: 'git status' })).toEqual([])
  })

  test('Tickets', async () => {
    expect(ticketIn('Dann fangen wir mit PORTAL-42 an')).toBe('PORTAL-42')
    expect(ticketIn('mit portal43 an')).toBe('PORTAL-43')
    expect(ticketIn('UTF-8 und SHA-256 und ISO-9001')).toBe(undefined)
    expect(ticketIn('shopweb-243-zeitexport', true)).toBe('SHOPWEB-243')
    expect(ticketIn('schau dir acme/console#42 an')).toBe('console#42')
    expect(ticketIn('Punkt #3 der Liste')).toBe(undefined)
    expect(ghIssueIn('gh issue close 42 --repo acme/console')).toBe('console#42')
    expect(ticketUrl('WEB-13')).toBe('https://linear.app/acme/issue/WEB-13')
    expect(ticketUrl('SHOPWEB-243')).toBe(undefined)
    expect(ticketUrl('console#42', 'acme')).toBe('https://github.com/acme/console/issues/42')
  })

  test('old state gets new fields', async () => {
    const old = { ticket: 'WEB-1', seq: 3, lastEdit: 2, edits: 1, check: null, commit: null, push: null, note: null }
    const progress = normalize(old as never)
    expect(progress.tickets).toEqual(['WEB-1'])
    expect(progress.notes).toEqual({})
    expect(progress.pr).toBe(null)
  })
})

describe('Flow', () => {
  test('next action follows the steps', async () => {
    let progress = addTicket(record(EMPTY, 'edit', true), 'WEB-13')
    expect(viewOf(progress).action.text).toBe('Prüfen')
    progress = record(progress, 'check', true)
    expect(viewOf(progress).action.text).toBe('Committen')
    progress = record(progress, 'edit', true)
    expect(viewOf(progress).action.text).toBe('Neu prüfen')
    expect(viewOf(progress).action.tone).toBe('warning')
    progress = record(progress, 'check', false)
    expect(viewOf(progress).action.text).toBe('Fehler beheben')
    for (const kind of ['check', 'commit', 'push'] as const) {
      progress = record(progress, kind, true)
    }
    expect(viewOf(progress).action.text).toBe('Kommentieren')
    progress = record(progress, 'note', true)
    expect(viewOf(progress).action.text).toBe('Notiz schreiben')
    progress = record(progress, 'journal', true)
    expect(viewOf(progress).isComplete).toBe(true)
  })

  test('without a ticket', async () => {
    const view = viewOf(record(EMPTY, 'edit', true))
    expect(view.action.text).toBe('Ticket anlegen')
    expect(view.action.tone).toBe('warning')
  })

  test('multiple tickets count separately', async () => {
    let progress = record(EMPTY, 'edit', true)
    progress = addTicket(addTicket(addTicket(progress, 'WEB-13'), 'WEB-14'), 'WEB-15')
    for (const kind of ['check', 'commit', 'push'] as const) {
      progress = record(progress, kind, true)
    }
    progress = record(progress, 'note', true, 'WEB-13')
    const view = viewOf(progress)
    expect(view.extraTickets).toBe(2)
    expect(view.steps.find(step => step.kind === 'note')?.label).toBe('Ticket 1/3')
    expect(view.action.text).toBe('WEB-14 kommentieren')
    expect(stateOf(progress.notes['WEB-13'], progress.lastEdit)).toBe('done')
  })

  test('branch differs from the conversation', async () => {
    const progress = addTicket({ ...record(EMPTY, 'edit', true), branch: 'WEB-12' }, 'WEB-13')
    expect(viewOf(progress).branchHint).toBe('WEB-12')
  })

  test('PR states', async () => {
    const pr = prIn('Created https://github.com/acme/shop/pull/389')
    expect(pr?.number).toBe(389)
    expect(pr?.repo).toBe('acme/shop')
    expect(prStatus({ state: 'OPEN', isDraft: true }).state).toBe('draft')
    expect(prStatus({ state: 'MERGED' }).state).toBe('merged')
    expect(prStatus({ state: 'CLOSED' }).state).toBe('closed')
    const red = prStatus({ state: 'OPEN', statusCheckRollup: [{ conclusion: 'FAILURE' }] })
    expect(red).toEqual({ state: 'blocked', checks: 'fail' })
    expect(prStatus({ state: 'OPEN', statusCheckRollup: [{ status: 'IN_PROGRESS' }] }).checks).toBe('pending')

    let progress = addTicket(record(EMPTY, 'edit', true), 'WEB-13')
    for (const kind of ['check', 'commit', 'push'] as const) {
      progress = record(progress, kind, true)
    }
    progress = { ...progress, pr: { number: 389, repo: 'acme/shop', url: 'u', ...red } }
    expect(viewOf(progress).action.text).toBe('CI-Fehler beheben')
    expect(viewOf(progress).steps.find(step => step.kind === 'push')?.label).toBe('CI')
  })

  test('width: names go first, then the ticket', async () => {
    let progress = addTicket(record(EMPTY, 'edit', true), 'WEB-13')
    progress = record(progress, 'check', true)
    const view = viewOf(progress)
    expect(densityFor(view, 'WEB-13', 140)).toBe('full')
    expect(densityFor(view, 'WEB-13', 50)).toBe('dots')
    expect(densityFor(view, 'WEB-13', 30)).toBe('narrow')
  })
})

test('band draws one line on terminal and desktop, wide and narrow', GERMAN, async ($, on) => {
  on('tool.call', () => ({ result: { stdout: '', stderr: '', interrupted: false } }))
  await $.tool.call({ tool: 'Edit', file_path: 'app/a.php', old_string: 'a', new_string: 'b' })
  await $.tool.call({ tool: 'Bash', command: 'php artisan test' })

  for (const surface of ['terminal', 'desktop'] as const) {
    for (const bodyColumns of [200, 30]) {
      const ui = await $.ui.mount({
        plugin: 'shipline',
        surface,
        component: 'AbovePrompt',
        props: {
          hasSurvey: false, isCollapsed: false,
          isWorking: false,
          maxRows: 6,
          bodyColumns,
          scroll: { offset: 0, bodyRows: 6 },
          view: {},
        },
      })
      expect(JSON.stringify(await ui.drawn())).toContain('Ticket anlegen')
      if (bodyColumns === 200) {
        expect(JSON.stringify(await ui.drawn())).toContain(surface === 'desktop' ? 'Getestet' : 'Prüfung')
        expect(JSON.stringify(await ui.drawn())).toContain(surface === 'desktop' ? 'Ticket wählen' : 'Kein Ticket')
      } else {
        expect(await ui.find({ type: 'Text', text: 'Prüfung' })).toBe(undefined)
      }
      if (surface === 'desktop') {
        expect(await ui.find({ type: 'Svg' })).toBeDefined()
      }
      await ui.unmount()
    }
  }
})
