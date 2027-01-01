import { describe, expect, test, mock } from 'claude-code/testing'

import type { PrState, Progress } from '../types'
import { ACTS, ACT_GROUPS, actsOf, settledOf } from './acts'
import { badgeSvg, joinedStep, planBadge, progressIcon } from './badges'
import { PLATFORMS, cloudState, isCurrent, pickDeploy, readDeploy, settleOwn, startsDeploy } from './deploy'
import { fitDesktop } from './fit'
import { activeOf, brokenOf, flowOf } from './flow'
import { mergeNeed, viewOf } from './layout'
import { liveFrom, planAfter } from './live'
import { EMPTY, addTicket, isBaseBranch, kindsOf, openThreads, prStatus, record, ticketIn } from './track'
import { GERMAN, useSettings } from './testing'

useSettings(GERMAN)

function shipped(state: PrState, checks: 'pending' | 'pass' | 'fail' | null = null, ticket: string | null = 'ABC-12'): Progress {
  let progress = record(EMPTY, 'edit', true)
  if (ticket !== null) {
    progress = addTicket(progress, ticket)
  }
  for (const kind of ['check', 'commit', 'push'] as const) {
    progress = record(progress, kind, true)
  }
  return { ...progress, pr: { number: 7, repo: 'a/b', url: 'https://github.com/a/b/pull/7', state, checks } }
}

describe('Edge cases', () => {
  test('PR without a ticket', async () => {
    expect(viewOf(shipped('open', null, null)).action.text).toBe('Ticket zuordnen')
    expect(viewOf(shipped('blocked', 'fail', null)).action.text).toBe('CI-Fehler beheben')
    expect(viewOf(shipped('merged', null, null)).steps.map(step => step.kind)).toEqual(['check', 'commit', 'push', 'journal'])
  })

  test('each PR problem has its own action', async () => {
    const text = (state: PrState, checks: 'fail' | 'pending' | null = null): string => viewOf(shipped(state, checks)).action.text
    expect(text('conflict')).toBe('Konflikt lösen')
    expect(text('changes')).toBe('Review umsetzen')
    expect(text('closed')).toBe('PR geschlossen')
    expect(text('review')).toBe('Kommentieren')
    expect(text('open', 'pending')).toBe('CI läuft')
  })

  test('an open PR is done only after the merge', async () => {
    const finished = (state: PrState, checks: 'pass' | 'pending' | null = 'pass') => record(record(shipped(state, checks), 'note', true), 'journal', true)
    const shown = (progress: Progress) => {
      const view = viewOf(progress)
      const { now, next } = flowOf(view, progress, null, null)
      return [view.isComplete, view.action.text, view.action.prompt !== '', now?.word ?? null, next?.word ?? null, next?.tone ?? null]
    }
    const last = 'Notiert'
    expect(shown(finished('review'))).toEqual([false, 'Wartet auf Review', false, last, 'Wartet auf Review', 'missing'])
    expect(shown(finished('approved'))).toEqual([false, 'Mergen', true, last, 'Mergen', 'next'])
    expect(shown(finished('open', null))).toEqual([false, 'Mergen', true, last, 'Mergen', 'next'])
    expect(shown(finished('behind'))).toEqual([false, 'Branch aktualisieren', true, last, 'Aktualisieren', 'next'])
    expect(shown(finished('draft'))).toEqual([false, 'Zum Review freigeben', true, last, 'Freigeben', 'next'])
    expect(shown(finished('merged'))).toEqual([true, 'Fertig', false, 'Fertig', null, null])
    // While CI runs, nothing suggests to merge.
    expect(shown(finished('open', 'pending'))).toEqual([false, 'CI läuft', false, last, null, null])
    // New work comes before the merge.
    expect(viewOf(record(finished('approved'), 'edit', true)).action.text).toBe('Neu prüfen')
    // Without gh the state stays unknown; then the push is the end, as before.
    const unknown = finished('open')
    expect(viewOf({ ...unknown, pr: { ...unknown.pr!, state: null, checks: null } }).isComplete).toBe(true)
    expect(mergeNeed(null)).toBe(null)
    // Open comments come before the merge, also after an approval, and while a review is due.
    for (const state of ['approved', 'review', 'draft', 'behind'] as const) {
      const progress = shipped(state, 'pass')
      expect(mergeNeed({ ...progress.pr!, threads: 2 })).toBe('comments')
      expect(mergeNeed({ ...progress.pr!, threads: 0 })).not.toBe('comments')
    }
    expect(mergeNeed({ ...shipped('merged').pr!, threads: 2 })).toBe(null)
  })

  test('after a new change the normal flow counts again', async () => {
    const fixing = record(shipped('blocked', 'fail'), 'edit', true)
    expect(viewOf(fixing).action.text).toBe('Neu prüfen')
    let after = record(shipped('merged'), 'edit', true)
    after = record(record(after, 'check', true), 'commit', true)
    expect(viewOf(after).action.text).toBe('Neuen PR öffnen')
  })

  test('when idle only the PR counts', async () => {
    const idle: Progress = { ...EMPTY, pr: { number: 7, repo: 'a/b', url: 'u', state: 'open', checks: 'pass' } }
    expect(viewOf(idle).action.text).toBe('')
    expect(viewOf({ ...idle, pr: { ...idle.pr!, state: 'blocked', checks: 'fail' } }).action.text).toBe('CI-Fehler beheben')
  })

  test('no commit and push without a repository', async () => {
    const progress = { ...addTicket(record(EMPTY, 'edit', true), 'ABC-12'), isRepo: false }
    expect(viewOf(progress).steps.map(step => step.kind)).toEqual(['check', 'note', 'journal'])
  })

  test('GitHub states', async () => {
    const pass = [{ conclusion: 'SUCCESS' }]
    expect(prStatus({ state: 'OPEN', mergeStateStatus: 'DIRTY' }).state).toBe('conflict')
    expect(prStatus({ state: 'OPEN', mergeStateStatus: 'BLOCKED', reviewDecision: 'REVIEW_REQUIRED', statusCheckRollup: pass }).state).toBe('review')
    expect(prStatus({ state: 'OPEN', reviewDecision: 'CHANGES_REQUESTED', statusCheckRollup: pass }).state).toBe('changes')
    expect(prStatus({ state: 'OPEN', mergeStateStatus: 'CLEAN', reviewDecision: 'APPROVED', statusCheckRollup: pass }).state).toBe('approved')
    expect(prStatus({ state: 'OPEN', mergeStateStatus: 'BEHIND', reviewDecision: 'APPROVED', statusCheckRollup: pass }).state).toBe('behind')
    expect(prStatus({ state: 'OPEN', mergeStateStatus: 'BEHIND', reviewDecision: 'REVIEW_REQUIRED', statusCheckRollup: pass }).state).toBe('review')
    expect(prStatus({ state: 'OPEN', mergeStateStatus: 'BLOCKED', reviewDecision: 'APPROVED', statusCheckRollup: pass }).state).toBe('blocked')
    expect(prStatus({ state: 'OPEN', mergeStateStatus: 'BLOCKED', statusCheckRollup: [{ status: 'IN_PROGRESS' }] })).toEqual({ state: 'open', checks: 'pending' })
  })

  test('worktree counts, settings do not; GPT-5 is not a ticket', async () => {
    expect(kindsOf('Edit', { file_path: 'C:/x/.claude/worktrees/abc/a.php' })).toEqual(['edit'])
    expect(kindsOf('Edit', { file_path: 'C:/x/.claude/settings.json' })).toEqual([])
    expect(ticketIn('Nimm GPT-5 für ABC-12')).toBe('ABC-12')
    expect(ticketIn('hotfix/audit-2026', true)).toBe(undefined)
    expect(isBaseBranch('main')).toBe(true)
    expect(isBaseBranch('mara/abc-12')).toBe(false)
  })
})

describe('Now and up next', () => {
  const words = (progress: Progress, running: 'check' | 'commit' | 'push' | null = null): Array<string | null> => {
    const flow = flowOf(viewOf(progress), progress, running, null)
    return [flow.now?.word ?? null, flow.next?.word ?? null]
  }

  test('follows the work', async () => {
    let progress = addTicket(record(EMPTY, 'edit', true), 'ABC-12')
    expect(words(progress)).toEqual(['Umsetzung', 'Prüfen'])
    expect(words(progress, 'check')).toEqual(['Prüft', 'Commit'])
    progress = record(progress, 'check', true)
    expect(words(progress)).toEqual(['Geprüft', 'Commit'])
    progress = record(progress, 'commit', true)
    expect(words(progress)).toEqual(['Committet', 'Push'])
    expect(words(record(progress, 'edit', true))).toEqual(['Umsetzung', 'Neu prüfen'])
    expect(words(record(progress, 'check', false))).toEqual(['Prüfung', 'Beheben'])
  })

  test('PR, CI and shipping', async () => {
    expect(words(shipped('open', 'pending'))).toEqual(['Gepusht', 'Kommentar'])
    expect(words(shipped('blocked', 'fail'))).toEqual([null, 'Beheben'])
    expect(words(shipped('conflict'))).toEqual([null, 'Auflösen'])
    expect(words(shipped('open', null, null))).toEqual(['Gepusht', 'Ticket'])
    const done = record(record(shipped('merged'), 'note', true), 'journal', true)
    expect(words(done)).toEqual(['Fertig', null])
  })
})

describe('Dynamics', () => {
  test('input is limited', async () => {
    const { badges, next } = liveFrom({
      badges: [{ icon: 'unbekannt', label: 'Ein viel zu langer Text für ein Badge' }, { icon: 'bug', label: ' ' }, null, { icon: 'bug', label: 'B', tone: 'danger' }, { icon: 'bug', label: 'C' }],
      next: { label: 'Ohne Auftrag' },
    })
    expect(badges.map(badge => badge.icon)).toEqual(['alert', 'bug'])
    expect(badges[0]!.label.length <= 18).toBe(true)
    expect(next).toBe(null)
  })

  test('plan advances', async () => {
    let plan = planAfter([], { items: [{ content: 'a', status: 'in_progress' }, { content: 'b', status: 'pending' }, { content: 'c', status: 'pending' }] })
    plan = planAfter(plan, { advance: true })
    expect(plan.map(item => item.state)).toEqual(['done', 'active', 'pending'])
    plan = planAfter(plan, { done: [2], start: 3 })
    expect(plan.map(item => item.state)).toEqual(['done', 'done', 'active'])
  })

  test('plan and Linear status share a badge', async () => {
    const todo = { id: 'ABC-12', title: 'x', status: 'Todo', statusType: 'unstarted', priority: 2 }
    const plan = planAfter([], { items: ['a', 'b', 'c', 'd'].map(content => ({ content, status: 'pending' })) })
    expect(planBadge(plan, todo)?.source).toContain('>0/4<')
    // The status icon stands on its own next to it; with a ticket the badge carries only the number.
    expect(planBadge(plan, todo)?.source.includes('<circle')).toBe(false)
    expect(planBadge(plan, todo)?.alt).toContain('0 von 4')
    const icons = [0, 1, 2, 3, 4].map(done => progressIcon(done, 4))
    expect(new Set(icons).size).toBe(5)
    expect(progressIcon(1, 20)).toBe(progressIcon(1, 8))
  })

  test('width: the first badge stays longest', async () => {
    const parts = { id: 5, title: 60, badges: [95, 100, 55], hasPriority: true, status: 0, steps: 220, nextStep: 80 }
    expect(fitDesktop(200, parts)).toEqual({ badges: 3, title: 60, hasPriority: true, steps: 'both', hasTasks: true })
    const narrow = fitDesktop(60, parts)
    expect(narrow.badges).toBe(1)
    expect(narrow.title).toBe(0)
    expect(fitDesktop(45, parts).steps).toBe('next')
    expect(fitDesktop(20, parts).badges).toBe(0)
    // The steps badge gives way to the title; without a title the small badges use the room.
    const busy = { id: 6, title: 29, badges: [], hasPriority: true, status: 62, steps: 120, nextStep: 80, lead: 90, tasks: 46 }
    expect(fitDesktop(98, busy).hasTasks).toBe(true)
    expect(fitDesktop(61, busy).hasTasks).toBe(false)
    expect(fitDesktop(61, busy).title >= 12).toBe(true)
    expect(fitDesktop(64, { ...busy, badges: [38, 38] })).toEqual({ badges: 2, title: 0, hasPriority: true, steps: 'both', hasTasks: true })
  })

  test('long title: the steps always fit too', async () => {
    // Checked against a screenshot: 98 columns, 60 title characters, "Kommentiert › Commit".
    const fit = fitDesktop(98, { id: 7, title: 60, badges: [], hasPriority: true, status: 0, steps: 106 + 12 + 79 + 24, nextStep: 79 })
    expect(fit.title < 60 && fit.title > 40).toBe(true)
    expect(fit.steps).toBe('both')
  })

  test('open review comments: next step, request and after a restart', async () => {
    const pr = { number: 389, repo: 'acme/shop', url: 'https://github.com/acme/shop/pull/389', state: 'approved' as PrState, checks: 'pass' as const, threads: 3 }
    // Nothing done in this session yet: the comments still are the next step.
    const fresh = { ...EMPTY, pr }
    const view = viewOf(fresh)
    expect(view.action.text).toBe('Kommentare klären')
    expect(view.action.prompt).toContain('die 3 offenen Kommentare in PR #389')
    expect(flowOf(view, fresh, null, null).next?.word).toBe('Kommentare')
    // Blocked only because of the comments; a red CI comes first.
    expect(viewOf({ ...fresh, pr: { ...pr, state: 'blocked' } }).action.text).toBe('Kommentare klären')
    const red = viewOf({ ...fresh, pr: { ...pr, state: 'blocked', checks: 'fail', failed: ['lint', 'test (windows)', 'e2e', 'types'] } })
    expect(red.action.text).toBe('CI-Fehler beheben')
    expect(red.action.prompt).toContain('(lint, test (windows), e2e …)')
    expect(viewOf({ ...fresh, pr: { ...pr, threads: 0 } }).action.text).toBe('')

    const nodes = [{ isResolved: true }, { isResolved: false }, { isResolved: false }]
    expect(openThreads(JSON.stringify({ data: { repository: { pullRequest: { reviewThreads: { nodes } } } } }))).toBe(2)
    expect(openThreads('{}')).toBe(undefined)
    expect(openThreads('no json')).toBe(undefined)
    expect(prStatus({ state: 'OPEN', statusCheckRollup: [{ name: 'lint', conclusion: 'FAILURE' }, { name: 'lint', conclusion: 'FAILURE' }, { context: 'ci/x\ny', state: 'ERROR' }, { name: 'ok', conclusion: 'SUCCESS' }] }).failed).toEqual(['lint', 'ci/x y'])
  })

  test('commands in embedded texts do not count', async () => {
    expect(kindsOf('Bash', { command: "cat > a.sh <<'E'\ngit commit -m x && git push\nE\nls" })).toEqual([])
    expect(kindsOf('Bash', { command: "git commit -F - <<'E'\nText\nE\ngit push" })).toEqual(['commit', 'push'])
  })

  test('only commands that run count, not what is mentioned', async () => {
    const kinds = (command: string) => kindsOf('Bash', { command }).join(',')
    for (const command of [
      'cat jest.config.js', 'grep -rn vitest package.json', 'npm install -D vitest', 'echo "git push later"', 'git log --grep="git commit"',
      'git commit --dry-run', 'git push --dry-run', 'git push origin --delete old', 'git stash push', 'npx jest --version', 'npx eslint --init', 'ls vendor/bin/pest', 'echo \'npm test\' >> a.md',
      'vendor/bin/dep deploy', 'npm run dev', 'make clean', 'ruff format .', 'npx prettier --write .', 'npm ci',
    ]) {
      expect([command, kinds(command)]).toEqual([command, ''])
    }
    expect(kinds('git commit -m "fix jest setup; npm test"')).toBe('commit')
    expect(kinds('npm test 2>&1 | tail -5')).toBe('check')
    expect(kinds("echo it\\'s && npm test && echo that\\'s it")).toBe('check')
    expect(kinds('bash -c "npm test && git push"')).toBe('check,push')
    expect(kinds('& "C:\\Program Files\\x\\claude.exe" plugin test .')).toBe('check')
  })

  test('checks of other languages and tools', async () => {
    for (const command of [
      'ruff check .', 'uv run ruff check .', 'mypy src', 'npx biome check', 'deno test', 'make test', './gradlew test', './gradlew :app:testDebugUnitTest', 'mvn -q test', 'swift test',
      'xcodebuild -scheme App test', 'bundle exec rspec', 'flutter test', 'mix test', 'npx prettier --check .', 'just test', 'turbo run test', 'npx nx test app', 'python -m unittest', 'python3 -m pytest -q', 'tox', 'npm t',
      'npm --prefix web run test', 'pnpm --filter app test', 'pnpm -r build', 'node_modules/.bin/jest', 'php vendor/bin/pest', 'vendor/bin/rector', 'vendor\\bin\\pest', 'CI=1 npx -y vitest run', 'timeout 60 npm test', '(cd web && npm test)',
      'docker compose exec -T app php artisan test', './vendor/bin/sail artisan test', 'yarn jest', 'time cargo clippy', 'npm run test:unit',
    ]) {
      expect([command, kindsOf('Bash', { command }).join(',')]).toEqual([command, 'check'])
    }
    expect(kindsOf('Bash', { command: 'jj git push' })).toEqual(['push'])
    expect(actsOf('Bash', { command: 'cat jest.config.js && npm run build' })).toEqual(['build'])
    expect(['ruff check .', 'mypy src', './gradlew test', 'npm run test:e2e', 'npx prettier --check .', 'npm t'].flatMap(command => actsOf('Bash', { command }))).toEqual(['lint', 'types', 'test', 'e2e', 'check', 'test'])
  })

  test('PR badge: icon and number, red CI as its own mark', GERMAN, async ($, on) => {
    on('tool.call', (() => ({ result: { stdout: 'https://github.com/a/b/pull/7' } })) as never)
    on('turn.complete', (() => ({ text: '' })) as never)
    let rollup: unknown = [{ status: 'IN_PROGRESS' }]
    const clock = mock.clock(on)
    on('process.run', (() => ({ value: { exitCode: 0, stderr: '', stdout: JSON.stringify({ url: 'https://github.com/a/b/pull/7', state: 'OPEN', statusCheckRollup: rollup }) } })) as never)
    await $.tool.call({ tool: 'Edit', file_path: 'a.ts', old_string: 'a', new_string: 'b' })
    await $.tool.call({ tool: 'Bash', command: 'git push && gh pr create' })
    await $.turn.complete({ reason: 'answer', answer: '', durationMs: 1, isAborted: false, turnId: 't' } as never)
    for (let i = 0; i < 300; i++) await Promise.resolve()
    const props = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 60, scroll: { offset: 0, bodyRows: 6 }, view: {} }
    const settle = async (): Promise<void> => { for (let i = 0; i < 300; i++) await Promise.resolve() }
    const show = async (): Promise<string> => {
      const one = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props } as never)
      const text = JSON.stringify(await one.drawn())
      await one.unmount()
      return text
    }
    expect(await show()).toContain('CI von PR #7 läuft')
    // CI finishes without anyone writing anything: the timer checks again.
    rollup = [{ conclusion: 'SUCCESS' }]
    await clock.advance(31_000)
    await settle()
    expect(await show()).toContain('CI von PR #7 ist grün')
    rollup = [{ conclusion: 'FAILURE' }]
    await $.turn.complete({ reason: 'answer', answer: '', durationMs: 1, isAborted: false, turnId: 'u' } as never)
    await settle()
    const ui = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props } as never)
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn).toContain('>#7<')
    expect(drawn).toContain('CI von PR #7 ist rot')
    expect(drawn.includes('Blocked')).toBe(false)
    await ui.unmount()
  })

  test('Claude sets badges, the next message clears them', GERMAN, async ($, on) => {
    on('prompt.submit', ((_$: unknown, e: { text: string }) => ({ text: e.text })) as never)
    const props = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 98, scroll: { offset: 0, bodyRows: 6 }, view: {} }
    await $.tool.call({ tool: 'mcp__shipline__band', badges: [{ icon: 'deploy', label: 'Deploy läuft', tone: 'info' }], next: { label: 'Live ansehen', prompt: 'Zeig mir die Seite' } } as never)
    const ui = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props } as never)
    expect(JSON.stringify(await ui.drawn())).toContain('Deploy läuft')
    expect(JSON.stringify(await ui.drawn())).toContain('Live ansehen')
    await ui.unmount()
    await $.prompt.submit({ text: 'Weiter mit ABC-12' } as never)
    const after = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props } as never)
    const drawn = JSON.stringify(await after.drawn())
    expect(drawn).toContain('ABC-12')
    expect(drawn.includes('Deploy läuft')).toBe(false)
    await after.unmount()
  })
})

describe('Deployments', () => {
  const T = Date.parse('2026-12-16T12:00:00Z')
  const read = (name: string, stdout: string) => readDeploy(PLATFORMS.find(one => one.name === name)!, stdout)

  test('Laravel Cloud: response with a leading warning line, states', async () => {
    const row = { id: 'depl-1', status: 'deployment.succeeded', startedAt: '2026-12-16T11:50:00.000000Z', finishedAt: '2026-12-16T11:53:00.000000Z' }
    expect(read('Laravel Cloud', `{"warning":true,"message":"Showing the first 1 of 9."}\n${JSON.stringify([row])}`)?.state).toBe('pass')
    expect(read('Laravel Cloud', '{"error":true}')).toBe(null)
    expect(['build.succeeded', 'deployment.running', 'pending', 'build.failed', 'failed', 'cancelled'].map(cloudState)).toEqual(['pending', 'pending', 'pending', 'fail', 'fail', null])
  })

  test('GitHub Actions and GitHub Deployments', async () => {
    const run = (workflowName: string, status: string, conclusion: string) => ({ workflowName, status, conclusion, createdAt: '2026-12-16T11:50:00Z', updatedAt: '2026-12-16T11:55:00Z' })
    expect(read('GitHub Actions', JSON.stringify([run('Prüfen', 'completed', 'failure'), run('Auslieferung', 'in_progress', '')]))?.state).toBe('pending')
    expect(read('GitHub Actions', JSON.stringify([run('tests', 'completed', 'success'), run('Linear Release', 'completed', 'success')]))).toBe(null)
    const node = { createdAt: '2026-12-16T11:50:00Z', environment: 'Preview', latestStatus: { state: 'FAILURE', updatedAt: '2026-12-16T11:55:00Z' } }
    expect(read('GitHub', JSON.stringify({ data: { repository: { deployments: { nodes: [node] } } } }))?.state).toBe('fail')
    expect(read('GitHub', JSON.stringify({ data: { repository: { deployments: { nodes: [] } } } }))).toBe(null)
  })

  test('only recent ones, and the command holds until the platform reports', async () => {
    const old = { source: 'x', state: 'pass' as const, at: T - 9_000_000, doneAt: T - 8_000_000 }
    const own = { source: 'Befehl', state: 'pending' as const, at: T - 60_000, doneAt: T }
    expect(isCurrent(old, T)).toBe(false)
    expect(pickDeploy([old], null, T)).toBe(null)
    expect(pickDeploy([old], own, T)).toEqual(own)
    expect([settleOwn(own, [old], T)?.state, settleOwn(own, [], T)?.state, settleOwn(own, [old], T + 660_000)?.state]).toEqual(['pending', 'pass', 'pass'])
    const fresh = { source: 'x', state: 'pending' as const, at: T - 30_000, doneAt: null }
    expect(pickDeploy([old, fresh], own, T)).toEqual(fresh)
  })

  test('deploy commands, but not viewing them', async () => {
    for (const command of ['bin/deploy', 'cd ~/x && bin/deploy all', 'bash scripts/deploy.sh', 'npm run deploy', 'npx vercel --prod', 'cloud deploy', "ssh web1 '/srv/deploy.sh'", 'gh workflow run deploy.yml',
      'vercel', 'vercel --yes', 'cd app && npx -y vercel && echo ok', 'railway up', 'eas build --platform ios', 'npx eas-cli submit -p ios', 'eas update --branch production', 'firebase deploy --only hosting',
      'npx sst deploy --stage prod', 'serverless deploy', 'kubectl apply -f k8s/', 'kubectl -n shop rollout restart deploy/web', 'terraform -chdir=infra apply', 'helm upgrade --install web ./chart', 'kubectl apply --dry-run=none -f x']) {
      expect([command, startsDeploy(command)]).toEqual([command, true])
    }
    for (const command of ['cat bin/deploy', 'ls deploy', 'cloud deployment:list', 'git commit -m "bin/deploy"', 'cloud deploy --help', "cat > x <<'E'\nbin/deploy\nE",
      'vercel ls', 'vercel logs x', 'vercel --version', 'railway logs', 'eas build:list', 'eas update:list', 'firebase emulators:start', 'kubectl get pods', 'kubectl rollout status deploy/web',
      'kubectl apply --dry-run=client -f x', 'terraform plan', 'helm list', 'helm upgrade web ./chart --dry-run', 'echo vercel', 'npm i -g vercel']) {
      expect([command, startsDeploy(command)]).toEqual([command, false])
    }
  })

  test('band reads the deployment itself and updates on its own', GERMAN, async ($, on) => {
    const clock = mock.clock(on, { now: T } as never)
    let status = 'deployment.running'
    on('command.register', (() => ({ value: { command: 'x' } })) as never)
    on('tool.register', ((_: unknown, e: { name: string }) => ({ value: { tool: e.name } })) as never)
    on('session.start', ((_: unknown, e: { cwd: string }) => ({ cwd: e.cwd })) as never)
    on('mcp.call', (() => ({ deny: 'no connected MCP tool' })) as never)
    on('fs.exists', (() => ({ value: true })) as never)
    on('process.run', ((_: unknown, e: unknown) => {
      const argv = JSON.stringify(e)
      const at = new Date(T - 60_000).toISOString()
      if (argv.includes('deployment:list')) return { value: { exitCode: 0, stderr: '', stdout: JSON.stringify([{ status, startedAt: at, finishedAt: status.endsWith('running') ? null : at }]) } }
      return argv.includes('rev-parse') ? { value: { exitCode: 0, stderr: '', stdout: 'main' } } : { value: { exitCode: 1, stderr: '', stdout: '' } }
    }) as never)
    const settle = async (): Promise<void> => { for (let i = 0; i < 400; i++) await Promise.resolve() }
    const props = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 98, scroll: { offset: 0, bodyRows: 6 }, view: {} }
    const show = async (): Promise<string> => {
      const one = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props } as never)
      const text = JSON.stringify(await one.drawn())
      await one.unmount()
      return text
    }
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as never)
    await settle()
    expect(await show()).toContain('Deployment läuft (Laravel Cloud)')
    status = 'deployment.failed'
    await clock.advance(31_000)
    await settle()
    expect(await show()).toContain('Deployment ist fehlgeschlagen (Laravel Cloud)')
  })

  test('counts show only icon and number', async () => {
    const agents = badgeSvg({ icon: 'agents', label: '3 Agenten', tone: 'neutral' })
    expect(agents.source).toContain('>3</text>')
    expect(agents.alt).toBe('3 Agenten')
    expect(badgeSvg({ icon: 'search', label: 'Recherche', tone: 'neutral' }).source).toContain('>Recherche</text>')
  })
})

describe('Activities', () => {
  const bash = (command: string) => actsOf('Bash', { command })

  test('commands in their order', async () => {
    expect(bash('npm test && git commit -m x && git push && gh pr create')).toEqual(['test', 'commit', 'push', 'pr'])
    expect(bash('npx tsc --noEmit')).toEqual(['types'])
    expect(bash('vendor/bin/pint')).toEqual(['lint'])
    expect(bash('npm run build')).toEqual(['build'])
    expect(bash('composer ci')).toEqual(['check'])
    expect(bash('gh pr merge 7')).toEqual(['merge'])
    expect(bash('npm ci && php artisan migrate')).toEqual(['install', 'migrate'])
    expect(bash('ls -la')).toEqual([])
    expect(bash("cat > x <<'E'\nnpm test\nE")).toEqual([])
    expect(actsOf('WebSearch', { query: 'x' })).toEqual(['web'])
  })

  test('more commands, only at the start of a command', async () => {
    for (const [command, kind] of [
      ['git pull --ff-only', 'pull'], ['git switch -c mara/x', 'branch'], ['git rebase main', 'rebase'], ['git revert HEAD', 'revert'],
      ['gh run watch', 'ci'], ['gh pr diff 7', 'review'], ['npm audit', 'audit'], ['npx prettier --write .', 'format'],
      ['php artisan db:seed', 'seed'], ['pg_dump x', 'backup'], ['psql -c x', 'query'], ['docker compose up -d', 'container'],
      ['npm run dev', 'server'], ['ssh web1 uptime', 'ssh'], ['curl -fsSLo a.zip https://x', 'download'], ['sleep 20', 'wait'], ['npx playwright test', 'e2e'],
    ] as const) {
      expect([command, bash(command)]).toEqual([command, [kind]])
    }
    for (const command of ['grep "git pull" a.md', 'echo npm install', 'curl https://x', 'curl -s -o /dev/null https://x', 'php artisan migrate:status', 'git checkout main', 'cat docker-compose.yml']) {
      expect([command, bash(command)]).toEqual([command, []])
    }
    expect(bash('ssh web1 /srv/deploy.sh')).toEqual(['deploy'])
  })

  test('files and tools', async () => {
    const edit = (file_path: string) => actsOf('Edit', { file_path })
    expect(['app/User.php', 'docs/x.md', 'tests/Feature/UserTest.php', 'a.css', 'package.json', 'database/migrations/1.php'].flatMap(edit)).toEqual(['code', 'docs', 'tests', 'style', 'config', 'schema'])
    expect(['AskUserQuestion', 'Grep', 'mcp__Claude_Browser__navigate', 'SendUserFile'].flatMap(tool => actsOf(tool, {}))).toEqual(['ask', 'search', 'browser', 'send'])
    expect(settledOf(['install', 'test', 'download'], false)).toBe('test')
    expect(settledOf(['install', 'migrate'], true)).toBe('install')
    expect(ACT_GROUPS.flatMap(([, kinds]) => kinds).sort()).toEqual(Object.keys(ACTS).sort())
  })

  test('outcomes: interrupted, not allowed, failed, waiting', async () => {
    const edited = addTicket(record(EMPTY, 'edit', true), 'ABC-12')
    const view = viewOf(edited)
    expect(flowOf(view, edited, null, 'Weiter', { kind: null, outcome: 'aborted' })).toMatchObject({ now: { word: 'Abgebrochen' }, next: { word: 'Weiter' } })
    expect(flowOf(view, edited, null, null, { kind: 'push', outcome: 'blocked' }).now).toMatchObject({ icon: 'push', mark: 'blocked' })
    expect(brokenOf({ kind: 'install', outcome: 'failed' })).toBe('install')
    expect(flowOf(view, edited, null, 'Beheben', { kind: 'install', outcome: 'failed' })).toMatchObject({ now: { word: 'Installation', mark: 'failed' }, next: { icon: 'fix', word: 'Beheben' } })
    expect(flowOf(view, edited, null, null, { kind: 'migrate', outcome: 'done' })).toMatchObject({ now: { word: 'Migriert' }, next: { word: 'Prüfen' } })
    expect(flowOf(view, edited, 'ask', null)).toMatchObject({ now: { word: 'Fragt dich', mark: 'waiting' }, next: null })
    expect(flowOf(view, edited, null, null, { kind: 'docs', outcome: 'active' }).now?.word).toBe('Schreibt Doku')
    expect([activeOf(view, 'read'), activeOf(viewOf(EMPTY), 'read'), activeOf(view, 'browser')]).toEqual([null, 'read', 'browser'])
  })

  test('every activity has its own icon', async () => {
    const icons = Object.values(ACTS).map(act => act.icon)
    expect(new Set(icons).size).toBe(icons.length)
  })

  test('refines only the matching step and shows the outcome', async () => {
    const tested = addTicket(record(record(EMPTY, 'edit', true), 'check', true), 'ABC-12')
    expect(flowOf(viewOf(tested), tested, null, null, { kind: 'test', outcome: 'done' }).now?.word).toBe('Getestet')
    expect(flowOf(viewOf(tested), tested, null, null, { kind: 'push', outcome: 'done' }).now?.word).toBe('Geprüft')
    const failed = addTicket(record(record(EMPTY, 'edit', true), 'check', false), 'ABC-12')
    const flow = flowOf(viewOf(failed), failed, null, null, { kind: 'types', outcome: 'failed' })
    expect([flow.now?.icon, flow.now?.mark, flow.next?.word]).toEqual(['types', 'failed', 'Beheben'])
    // Researching belongs to no step: the next one stays.
    expect(flowOf(viewOf(tested), tested, 'web', null, { kind: 'test', outcome: 'done' }).next?.word).toBe('Commit')
    expect(joinedStep(flow.now!, flow.next!).width > joinedStep({ ...flow.now!, mark: null }, flow.next!).width).toBe(true)
  })
})

describe('Flow in the band', () => {
  test('background, denial, interruption and legend', GERMAN, async ($, on) => {
    mock.clock(on)
    let answer: Record<string, unknown> = { result: { stdout: '' } }
    on('tool.call', (() => answer) as never)
    on('turn.complete', (() => ({ text: '' })) as never)
    on('prompt.submit', ((_: unknown, e: { text: string }) => ({ text: e.text })) as never)
    on('mcp.call', (() => ({ deny: 'no connected MCP tool' })) as never)
    on('process.run', (() => ({ value: { exitCode: 1, stderr: '', stdout: '' } })) as never)
    const settle = async (): Promise<void> => { for (let i = 0; i < 400; i++) await Promise.resolve() }
    const props = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 120, scroll: { offset: 0, bodyRows: 6 }, view: {} }
    const show = async (): Promise<string> => {
      await settle()
      const one = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'AbovePrompt', props } as never)
      const text = JSON.stringify(await one.drawn())
      await one.unmount()
      return text
    }
    await $.prompt.submit({ text: 'Mach ABC-12' } as never)
    await $.tool.call({ tool: 'Edit', file_path: 'a.css', old_string: 'a', new_string: 'b' })
    expect(await show()).toContain('Jetzt: Gestaltet')
    await $.tool.call({ tool: 'Bash', command: 'npm test', run_in_background: true })
    expect((await show()).includes('Getestet')).toBe(false)
    await $.tool.call({ tool: 'Bash', command: 'npm test' })
    expect(await show()).toContain('Zuletzt: Getestet')
    answer = { deny: 'nein' }
    await $.tool.call({ tool: 'Bash', command: 'git push' }).catch(() => undefined)
    expect(await show()).toContain('Push wurde nicht erlaubt')
    answer = { result: { stdout: '' }, isError: true }
    await $.tool.call({ tool: 'Bash', command: 'npm install' })
    expect(await show()).toContain('Installation fehlgeschlagen')
    await $.turn.complete({ reason: 'aborted', answer: '', durationMs: 1, isAborted: true, turnId: 't' } as never)
    expect(await show()).toContain('Du hast die Antwort abgebrochen')
    await $.prompt.submit({ text: 'weiter' } as never)
    expect((await show()).includes('abgebrochen')).toBe(false)
    await $.command.run({ command: 'shipline', args: '3' } as never)
    expect(await show()).toContain('ABC-12')
    const legend = await $.ui.mount({ plugin: 'shipline', surface: 'desktop', component: 'Pane', requestId: 'shipline-icons', props: { bodyColumns: 50, isFocused: false, maxRows: 40, scroll: { offset: 0, bodyRows: 40 }, view: {} } } as never)
    const text = JSON.stringify(await legend.drawn())
    expect(text).toContain('Wartet auf dich')
    expect(text).toContain('Pflegt Ticket, Ticket gepflegt')
    await legend.unmount()
  })
})
