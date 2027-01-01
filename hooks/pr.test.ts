import { expect, test } from 'claude-code/testing'
import { GERMAN } from './testing'

const PROPS = {
  hasSurvey: false, isCollapsed: false,
  isWorking: false,
  maxRows: 6,
  bodyColumns: 200,
  scroll: { offset: 0, bodyRows: 6 },
  view: {},
}

test('band draws with PR state on desktop and terminal', GERMAN, async ($, on) => {
  on('tool.call', (_$, e) => {
    const command = 'command' in e ? String(e.command) : ''
    const stdout = command.includes('gh pr create') ? 'https://github.com/acme/shop/pull/389\n' : ''
    return { result: { stdout, stderr: '', interrupted: false } }
  })
  on('turn.complete', () => ({ text: '' }) as never)
  on('process.run', () => ({
    value: {
      exitCode: 0,
      stdout: JSON.stringify({ number: 389, url: 'https://github.com/acme/shop/pull/389', state: 'OPEN', isDraft: false }),
      stderr: '',
    },
  }) as never)
  await $.tool.call({ tool: 'Edit', file_path: 'app/a.php', old_string: 'a', new_string: 'b' })
  await $.tool.call({ tool: 'mcp__claude_ai_Linear__get_issue', id: 'WEB-18' } as never)
  await $.tool.call({ tool: 'Bash', command: 'php artisan test && git commit -am x && git push && gh pr create --fill' })
  await $.turn.complete({ reason: 'answer', answer: 'fertig', durationMs: 1, isAborted: false, turnId: 't1' } as never)
  // PR state and deployment are fetched in the background.
  for (let i = 0; i < 400; i++) await Promise.resolve()
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ plugin: 'shipline', surface, component: 'AbovePrompt', props: PROPS })
    const drawn = await ui.drawn()
    expect(JSON.stringify(drawn)).toContain('389')
    if (surface === 'desktop') {
      expect(JSON.stringify(drawn)).toContain('PR #389: Offen')
    } else {
      expect(JSON.stringify(drawn)).toContain('○')
      expect(JSON.stringify(drawn)).toContain('›')
    }
    await ui.unmount()
  }
})

test('open review comments stand in the band on every surface', GERMAN, async ($, on) => {
  on('tool.call', () => ({ result: { stdout: 'https://github.com/acme/shop/pull/389\n', stderr: '', interrupted: false } }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('process.run', ((_: unknown, e: { argv: string[] }) => {
    const threads = { data: { repository: { pullRequest: { reviewThreads: { nodes: [{ isResolved: false }, { isResolved: false }] } } } } }
    const view = { number: 389, url: 'https://github.com/acme/shop/pull/389', state: 'OPEN', isDraft: false }
    return { value: { exitCode: 0, stdout: JSON.stringify(e.argv.includes('graphql') ? threads : view), stderr: '' } }
  }) as never)
  await $.tool.call({ tool: 'mcp__claude_ai_Linear__save_comment', issueId: 'WEB-18', body: 'x' } as never)
  await $.tool.call({ tool: 'Bash', command: 'git push && gh pr create --fill' })
  await $.turn.complete({ reason: 'answer', answer: 'fertig', durationMs: 1, isAborted: false, turnId: 't1' } as never)
  for (let i = 0; i < 400; i++) await Promise.resolve()
  for (const [surface, text] of [['desktop', '2 offene Kommentare'], ['terminal', '2 Kommentare'], ['vscode', '2 offene Kommentare']] as const) {
    const ui = await $.ui.mount({ plugin: 'shipline', surface, component: 'AbovePrompt', props: PROPS })
    expect(JSON.stringify(await ui.drawn())).toContain(text)
    await ui.unmount()
  }
})
