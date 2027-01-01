// Activities: what is happening now or happened last, each with its own icon and its own words.
// Finer than the shipping steps: "Checking" can be a test, a type check, a linter or a build.

import type { ActKind } from '../types'
import { startsDeploy } from './deploy'
import { t } from './i18n'
import type { StepKind } from './layout'
import type { Messages } from './locales/en'
import { segmentsOf, stepOf } from './shell'
import { kindsOf, withoutText } from './track'

/**
 * step: belongs to a shipping step, which remembers the result.
 * keep: the result stays until something new happens.
 * run: counts only while it runs.
 * hold: many short calls in a row; stays until the next different activity, so nothing flickers.
 * quiet: like hold, but only as long as nothing has been changed yet.
 * wait: Claude is waiting for the user.
 * edit: kind of implementation, by the changed file.
 */
export type ActMode = 'step' | 'keep' | 'run' | 'hold' | 'quiet' | 'wait' | 'edit'
export type Act = {
  mode: ActMode
  step: StepKind | null
  /** On a 12 x 12 grid, as lines. */
  icon: string
}

export const ACTS: Record<ActKind, Act> = {
  code: {
    mode: 'edit', step: null,
    icon: '<path d="M1.3 10.7 2 8 8.3 1.7a1.4 1.4 0 0 1 2 2L4 10ZM7.2 2.8l2 2"/>',
  },
  docs: {
    mode: 'edit', step: null,
    icon: '<path d="M7 1.2H3.2c-.6 0-1 .4-1 1v7.6c0 .6.4 1 1 1h5.6c.6 0 1-.4 1-1V4ZM7 1.2V4h2.8M4.2 6.5h3.6M4.2 8.5h3.6"/>',
  },
  tests: {
    mode: 'edit', step: null,
    icon: '<path d="M3.2 1.2h3.6M3.8 1.2v7.6a1.2 1.2 0 0 0 2.4 0V1.2M3.8 6h2.4M9.4 3v3M7.9 4.5h3"/>',
  },
  style: {
    mode: 'edit', step: null,
    icon: '<path d="M6 1.2a4.8 4.8 0 1 0 0 9.6c1 0 1.2-.8.8-1.5-.4-.8 0-1.6 1-1.6h1.4c1 0 1.6-.7 1.6-1.7C10.8 3.3 8.7 1.2 6 1.2ZM3.5 6v.1M4.6 3.7v.1M7.3 3.5v.1"/>',
  },
  config: {
    mode: 'edit', step: null,
    icon: '<path d="M1.2 3.2h5M9 3.2h1.8M1.2 8.8h1.8M5.8 8.8h5"/><circle cx="7.6" cy="3.2" r="1.4"/><circle cx="4.4" cy="8.8" r="1.4"/>',
  },
  schema: {
    mode: 'edit', step: null,
    icon: '<rect x="1.2" y="1.4" width="9.6" height="9.2" rx="1"/><path d="M1.2 4.4h9.6M5 4.4v6.2M1.2 7.5h9.6"/>',
  },
  check: {
    mode: 'step', step: 'check',
    icon: '<path d="M4 2H2.8c-.5 0-.9.4-.9.9v7c0 .5.4.9.9.9h6.4c.5 0 .9-.4.9-.9v-7c0-.5-.4-.9-.9-.9H8M4 5.6h4M4 8h2.6"/><rect x="4" y="1" width="4" height="2" rx="0.6"/>',
  },
  test: {
    mode: 'step', step: 'check',
    icon: '<path d="M4.5 1.2h3M5 1.2v3.3L2 9.6c-.4.7.1 1.4.8 1.4h6.4c.7 0 1.2-.7.8-1.4L7 4.5V1.2M3.4 7.5h5.2"/>',
  },
  e2e: {
    mode: 'step', step: 'check',
    icon: '<rect x="1" y="1.8" width="10" height="8.4" rx="1.2"/><path d="M1 4.4h10"/><path d="m4.8 6 2.6 1.3-2.6 1.3Z"/>',
  },
  types: {
    mode: 'step', step: 'check',
    icon: '<path d="M3.6 3 .9 6l2.7 3M8.4 3l2.7 3-2.7 3M7 2.2 5 9.8"/>',
  },
  lint: {
    mode: 'step', step: 'check',
    icon: '<path d="M4.6 1.6 5.8 4.6 8.8 5.8 5.8 7 4.6 10 3.4 7 .4 5.8 3.4 4.6ZM9.8 1v2.4M8.6 2.2H11"/>',
  },
  build: {
    mode: 'step', step: 'check',
    icon: '<path d="M6 1l4.6 2.4v5.2L6 11 1.4 8.6V3.4ZM1.4 3.4 6 5.8l4.6-2.4M6 5.8V11"/>',
  },
  format: {
    mode: 'keep', step: null,
    icon: '<path d="M1.2 2.2h9.6M3.2 4.8h7.6M3.2 7.4h5.6M1.2 10h9.6"/>',
  },
  audit: {
    mode: 'keep', step: null,
    icon: '<path d="M6 1 1.9 2.6v3.2c0 2.5 1.7 4.3 4.1 5.2 2.4-.9 4.1-2.7 4.1-5.2V2.6Z"/>',
  },
  review: {
    mode: 'run', step: null,
    icon: '<path d="M.9 6S2.7 2.6 6 2.6 11.1 6 11.1 6 9.3 9.4 6 9.4.9 6 .9 6Z"/><circle cx="6" cy="6" r="1.4"/>',
  },
  commit: {
    mode: 'step', step: 'commit',
    icon: '<circle cx="6" cy="6" r="2.4"/><path d="M.8 6h2.8M8.4 6h2.8"/>',
  },
  push: {
    mode: 'step', step: 'push',
    icon: '<path d="M6 8V1.5M3.2 4.2 6 1.5l2.8 2.7M1.5 8v2.5h9V8"/>',
  },
  pr: {
    mode: 'step', step: 'push',
    icon: '<circle cx="2.8" cy="2.6" r="1.4"/><circle cx="2.8" cy="9.4" r="1.4"/><circle cx="9.2" cy="9.4" r="1.4"/><path d="M2.8 4v4M9.2 8V4.6C9.2 3.6 8.6 3 7.6 3H5.8M7.2 1.5 5.7 3l1.5 1.5"/>',
  },
  merge: {
    mode: 'step', step: 'merge',
    icon: '<circle cx="2.8" cy="2.6" r="1.4"/><circle cx="2.8" cy="9.4" r="1.4"/><circle cx="9.4" cy="6.8" r="1.4"/><path d="M2.8 4v4M2.8 4c.4 1.9 2 2.8 5.2 2.8"/>',
  },
  branch: {
    mode: 'keep', step: null,
    icon: '<circle cx="3" cy="2.6" r="1.4"/><circle cx="3" cy="9.4" r="1.4"/><circle cx="9" cy="2.6" r="1.4"/><path d="M3 4v4M9 4c0 2.2-2 2.4-6 3"/>',
  },
  pull: {
    mode: 'keep', step: null,
    icon: '<path d="M10.6 4.6A4.8 4.8 0 0 0 2 3.6M1.8 1.2v2.6h2.6M1.4 7.4a4.8 4.8 0 0 0 8.6 1M10.2 10.8V8.2H7.6"/>',
  },
  rebase: {
    mode: 'keep', step: null,
    icon: '<circle cx="3" cy="9.4" r="1.4"/><circle cx="9" cy="9.4" r="1.4"/><circle cx="9" cy="2.6" r="1.4"/><path d="M9 4v4M3 8V5.2c0-1.6.9-2.6 2.6-2.6h.8M5 1.2l1.5 1.4L5 4"/>',
  },
  revert: {
    mode: 'keep', step: null,
    icon: '<path d="M3.8 1.8 1.2 4.4 3.8 7M1.2 4.4h6a3.2 3.2 0 0 1 0 6.4H4"/>',
  },
  release: {
    mode: 'keep', step: null,
    icon: '<path d="M1.2 1.2h4.6l5 5-4.6 4.6-5-5ZM3.7 3.7v.1"/>',
  },
  ci: {
    mode: 'run', step: null,
    icon: '<path d="M1.2 2h3v3h-3ZM7.8 2h3v3h-3ZM7.8 7.5h3v3h-3ZM4.2 3.5h3.6M2.7 5v4h5.1"/>',
  },
  deploy: {
    mode: 'keep', step: null,
    icon: '<path d="M6 .9c2.1 1.3 3 3.3 3 5.5L7.7 8.3H4.3L3 6.4C3 4.2 3.9 2.2 6 .9ZM4.3 8.3 2.9 10.7M7.7 8.3 9.1 10.7M6 9.7v1.4"/><circle cx="6" cy="4.7" r="1"/>',
  },
  install: {
    mode: 'keep', step: null,
    icon: '<path d="M6 1.2v6.4M3.2 5 6 7.7 8.8 5M1.5 8v2.5h9V8"/>',
  },
  migrate: {
    mode: 'keep', step: null,
    icon: '<ellipse cx="6" cy="2.8" rx="4.3" ry="1.6"/><path d="M1.7 2.8v6.4c0 .9 1.9 1.6 4.3 1.6s4.3-.7 4.3-1.6V2.8M1.7 6c0 .9 1.9 1.6 4.3 1.6s4.3-.7 4.3-1.6"/>',
  },
  seed: {
    mode: 'keep', step: null,
    icon: '<path d="M6 11V5.6M6 7c0-2.6-1.6-4-4.6-4C1.4 5.8 3 7 6 7ZM6 5.6C6 3 7.4 1.6 10.6 1.6c0 2.8-1.6 4-4.6 4"/>',
  },
  backup: {
    mode: 'keep', step: null,
    icon: '<path d="M1.2 1.8h9.6v2.8H1.2ZM2 4.6v5.8h8V4.6M4.6 6.8h2.8"/>',
  },
  query: {
    mode: 'run', step: null,
    icon: '<ellipse cx="5" cy="2.6" rx="3.8" ry="1.4"/><path d="M1.2 2.6v5.6c0 .7 1.2 1.2 2.8 1.3M8.8 2.6v1.6M9.8 9.6l1.4 1.4"/><circle cx="7.9" cy="7.7" r="2.5"/>',
  },
  container: {
    mode: 'keep', step: null,
    icon: '<path d="M1 4h10v5.6H1ZM3.5 4v5.6M6 4v5.6M8.5 4v5.6M3.5 1.8h5V4"/>',
  },
  server: {
    mode: 'run', step: null,
    icon: '<rect x="1.2" y="1.4" width="9.6" height="3.8" rx="1"/><rect x="1.2" y="6.8" width="9.6" height="3.8" rx="1"/><path d="M3.4 3.3v.1M3.4 8.7v.1"/>',
  },
  ssh: {
    mode: 'run', step: null,
    icon: '<rect x="1" y="1.6" width="10" height="8.8" rx="1.2"/><path d="m3.2 4.2 1.8 1.8-1.8 1.8M6.4 8h2.4"/>',
  },
  download: {
    mode: 'keep', step: null,
    icon: '<path d="M3.4 8.2H3a2.3 2.3 0 0 1-.2-4.6 3.3 3.3 0 0 1 6.3.6 2 2 0 0 1 0 4h-.5M6 5.8v5M4.3 9.3 6 11l1.7-1.7"/>',
  },
  read: {
    mode: 'quiet', step: null,
    icon: '<circle cx="3.2" cy="7.4" r="2"/><circle cx="8.8" cy="7.4" r="2"/><path d="M5.2 7.2c.5-.4 1.1-.4 1.6 0M1.2 7 2.4 2.6M10.8 7 9.6 2.6"/>',
  },
  search: {
    mode: 'quiet', step: null,
    icon: '<circle cx="6.8" cy="4.9" r="3.7"/><path d="M4.1 7.6 1.2 10.6"/>',
  },
  web: {
    mode: 'run', step: null,
    icon: '<circle cx="6" cy="6" r="4.8"/><path d="M1.2 6h9.6M6 1.2c1.5 1.3 2.2 3 2.2 4.8S7.5 9.5 6 10.8C4.5 9.5 3.8 7.8 3.8 6S4.5 2.5 6 1.2Z"/>',
  },
  browser: {
    mode: 'hold', step: null,
    icon: '<rect x="1" y="1.8" width="10" height="8.4" rx="1.2"/><path d="M1 4.4h10"/><path d="M2.7 3.1v.1M4.2 3.1v.1"/>',
  },
  desktop: {
    mode: 'hold', step: null,
    icon: '<rect x="1" y="1.6" width="10" height="6.6" rx="1"/><path d="M6 8.2v2.2M3.8 10.4h4.4"/>',
  },
  agent: {
    mode: 'quiet', step: null,
    icon: '<circle cx="4.2" cy="3.8" r="1.9"/><path d="M1 10.5c0-2 1.4-3.2 3.2-3.2s3.2 1.2 3.2 3.2M8 2.1a1.9 1.9 0 0 1 0 3.5M9 7.5c1.2.4 2 1.4 2 3"/>',
  },
  note: {
    mode: 'step', step: 'note',
    icon: '<path d="M2.2 1.6h7.6c.6 0 1 .4 1 1v4.8c0 .6-.4 1-1 1H6L3.4 10.6V8.4H2.2c-.6 0-1-.4-1-1V2.6c0-.6.4-1 1-1Z"/>',
  },
  ticket: {
    mode: 'step', step: 'note',
    icon: '<path d="M1 3.2h10v1.7a1.2 1.2 0 0 0 0 2.2v1.7H1V7.1a1.2 1.2 0 0 0 0-2.2ZM7.4 3.4v1M7.4 5.5v1M7.4 7.6v1"/>',
  },
  journal: {
    mode: 'step', step: 'journal',
    icon: '<path d="M6 3C5 2.1 3.4 1.8 1.2 1.8v7.4c2.2 0 3.8.3 4.8 1.2 1-.9 2.6-1.2 4.8-1.2V1.8C8.6 1.8 7 2.1 6 3Zm0 0v7.4"/>',
  },
  publish: {
    mode: 'keep', step: null,
    icon: '<path d="M5 2H2.6c-.6 0-1 .4-1 1v6.4c0 .6.4 1 1 1H9c.6 0 1-.4 1-1V7M7.2 1.4h3.4v3.4M10.4 1.6 5.6 6.4"/>',
  },
  send: {
    mode: 'keep', step: null,
    icon: '<path d="M9.8 5.4 5.7 9.5a2.5 2.5 0 0 1-3.5-3.5l4.5-4.5a1.7 1.7 0 0 1 2.4 2.4L4.7 8.3a.8.8 0 0 1-1.2-1.2l3.8-3.8"/>',
  },
  mail: {
    mode: 'keep', step: null,
    icon: '<rect x="1" y="2.2" width="10" height="7.6" rx="1"/><path d="m1.4 3 4.6 3.7L10.6 3"/>',
  },
  ask: {
    mode: 'wait', step: null,
    icon: '<circle cx="6" cy="6" r="4.8"/><path d="M4.6 4.8c0-.8.6-1.4 1.4-1.4s1.4.5 1.4 1.3c0 1-1.4 1.1-1.4 2.1M6 8.5v.1"/>',
  },
  plan: {
    mode: 'wait', step: null,
    icon: '<path d="M1.2 2.6 4.4 1.4l3.2 1.2 3.2-1.2v8L7.6 10.6 4.4 9.4 1.2 10.6ZM4.4 1.4v8M7.6 2.6v8"/>',
  },
  wait: {
    mode: 'run', step: null,
    icon: '<circle cx="6" cy="6" r="4.8"/><path d="M6 3.2V6l1.9 1.2"/>',
  },
}

/** For the legend; the headings live in the locale files. */
export const ACT_GROUPS: ReadonlyArray<[keyof Messages['actGroups'], readonly ActKind[]]> = [
  ['build', ['code', 'docs', 'tests', 'style', 'config', 'schema']],
  ['check', ['check', 'test', 'e2e', 'types', 'lint', 'build', 'format', 'audit', 'review']],
  ['git', ['commit', 'push', 'pr', 'merge', 'branch', 'pull', 'rebase', 'revert', 'release', 'ci']],
  ['ship', ['deploy', 'install', 'migrate', 'seed', 'backup', 'query', 'container', 'server', 'ssh', 'download']],
  ['explore', ['read', 'search', 'web', 'browser', 'desktop', 'agent']],
  ['tell', ['note', 'ticket', 'journal', 'publish', 'send', 'mail']],
  ['wait', ['ask', 'plan', 'wait']],
]

/** What an activity is called while it runs, once it is done, and as a noun when it failed. */
export function wordsOf(kind: ActKind): { running: string; done: string; failed: string } {
  const [running, done, failed] = t().acts[kind]
  return { running, done, failed }
}

/** Only at the start of a command, so a search for "git pull" does not count as a pull. */
const at = (pattern: string): RegExp =>
  new RegExp(String.raw`(?:^|&&|\|\||;|\n|\()\s*(?:\w+=\S+\s+)*(?:${pattern})(?=[\s;&|)]|$)`, 'i')
const GIT = String.raw`git(?:\s+-[cC]\s+\S+)*\s+`

const COMMANDS: ReadonlyArray<[ActKind, RegExp]> = [
  ['e2e', /\b(?:playwright\s+test|cypress\s+run|test:e2e)\b/i],
  ['test', /\b(?:artisan\s+test|pest|phpunit|vitest|jest|mocha|pytest|unittest|tox|nox|rspec|(?:npm|pnpm|yarn|bun)\s(?:.*\s)?(?:test|t)(?::[\w-]+)?|(?:cargo|go|dotnet|deno|swift|flutter|dart|mix|rails|rake|make|just|task|turbo|nx|mvnw?|turbo\s+run)\s+test|(?:gradlew?|xcodebuild)\s(?:.*\s)?test\w*|cargo\s+nextest|composer\s+(?:run\s+)?test|plugin\s+test)(?=\s|:|\.|$)/i],
  ['types', /\b(?:vue-tsc|tsc|svelte-check|mypy|pyright|psalm|phpstan|larastan|(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?type-?check|composer\s+(?:run\s+)?(?:stan|analyse)|cargo\s+check|go\s+vet)\b/i],
  ['lint', /\b(?:eslint|oxlint|stylelint|pint|ruff|flake8|pylint|rubocop|swiftlint|clippy|golangci-lint|shellcheck|biome|credo|(?:make|just|task|deno|turbo|nx)\s+lint|(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?lint(?::[\w-]+)?|composer\s+(?:run\s+)?lint)\b/i],
  ['build', /\b(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?build(?::[\w-]+)?|(?:next|vite|nuxt|astro|cargo|go|dotnet|swift|make|just|task|turbo|nx)\s+build|alc(?:\.exe)?)\b/i],
  ['commit', /\bgit(?:\s+-[cC]\s+\S+)*\s+commit\b/i],
  ['push', /\bgit(?:\s+-[cC]\s+\S+)*\s+push\b/i],
  ['pr', /\b(?:glab\s+mr|gh\s+pr)\s+create\b/i],
  ['merge', /\b(?:glab\s+mr|gh\s+pr)\s+merge\b/i],
  ['format', at(String.raw`(?:npx\s+)?prettier|(?:npx\s+)?biome\s+format|(?:npm|pnpm|yarn|bun)\s+run\s+format|cargo\s+fmt|gofmt|dotnet\s+format`)],
  ['audit', at(String.raw`(?:npm|pnpm|yarn|composer)\s+audit`)],
  ['review', at(String.raw`gh\s+pr\s+(?:diff|review)|glab\s+mr\s+diff`)],
  ['ci', at(String.raw`gh\s+run\s+watch|gh\s+pr\s+checks|glab\s+ci\s+(?:status|view)`)],
  ['branch', at(GIT + String.raw`(?:checkout\s+-b|switch\s+-c|worktree\s+add)`)],
  ['pull', at(GIT + String.raw`(?:pull|fetch)`)],
  ['rebase', at(GIT + String.raw`(?:rebase|cherry-pick)`)],
  ['revert', at(GIT + 'revert')],
  ['release', at(String.raw`gh\s+release\s+create|npm\s+publish|(?:npm|pnpm|yarn|bun)\s+run\s+release`)],
  ['install', at(String.raw`(?:npm|pnpm|yarn|bun)\s+(?:install|i|ci|add)|composer\s+(?:install|require|update)|pip3?\s+install|winget\s+install|apt(?:-get)?\s+install`)],
  ['migrate', at(String.raw`(?:php\s+)?artisan\s+migrate(?::(?!status)\w+)?|npx\s+prisma\s+migrate`)],
  ['seed', at(String.raw`(?:php\s+)?artisan\s+db:seed`)],
  ['backup', at(String.raw`pg_dump|mysqldump|(?:php\s+)?artisan\s+backup:run|restic\s+backup`)],
  ['query', at(String.raw`psql|mysql|sqlite3|(?:php\s+)?artisan\s+tinker`)],
  ['container', at(String.raw`docker\s+(?:compose\s+up|build|run)|docker-compose\s+up`)],
  ['server', at(String.raw`(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:dev|start|serve)|(?:php\s+)?artisan\s+serve`)],
  ['ssh', at('ssh|scp|rsync')],
  ['download', at(String.raw`wget|curl\s(?:[^\n;&|]*\s)?(?:-[a-zA-Z]*o|--output|--remote-name)(?!\s+(?:\/dev\/null|NUL)\b)`)],
  ['wait', at(String.raw`sleep\s+\d+`)],
]

const TOOLS: ReadonlyArray<[RegExp, ActKind]> = [
  [/^(?:WebSearch|WebFetch)$/, 'web'],
  [/^Read$/, 'read'],
  [/^(?:Grep|Glob)$/, 'search'],
  [/^(?:Agent|Task|Workflow)$/, 'agent'],
  [/^AskUserQuestion$/, 'ask'],
  [/^ExitPlanMode$/, 'plan'],
  [/^Monitor$/, 'wait'],
  [/^SendUserFile$/, 'send'],
  [/^Artifact$|^mcp__claude-artifacts__(?:publish_files|publish_version|edit_version)$/, 'publish'],
  [/^mcp__Claude_Browser__preview_start$/, 'server'],
  [/^mcp__(?:Claude_Browser|claude-in-chrome)__/, 'browser'],
  [/^mcp__computer-use__/, 'desktop'],
  [/^mcp__.*__\w*send[-_](?:e?mail|message|draft)$/, 'mail'],
]

/** What is being worked on is in the file name. */
function editOf(path: string): ActKind {
  const file = path.replace(/\\/g, '/')
  if (/\/migrations\/|\.prisma$/i.test(file)) {
    return 'schema'
  }
  if (/(?:^|\/)(?:tests?|__tests__|e2e)\/|\.(?:test|spec)\.\w+$|Test\.php$/.test(file)) {
    return 'tests'
  }
  if (/\.(?:md|mdx|txt|rst)$/i.test(file)) {
    return 'docs'
  }
  if (/\.(?:css|scss|sass|less)$/i.test(file)) {
    return 'style'
  }
  return /\.(?:json|ya?ml|toml|ini|conf)$|(?:^|\/)\.env|\.config\.\w+$/i.test(file) ? 'config' : 'code'
}

/** Activities of one command. A check, commit or push only counts if the command really is one. */
function actsIn(segment: string): ActKind[] {
  const step = stepOf(segment)
  const found = COMMANDS.filter(([kind, pattern]) => pattern.test(segment) && (kind === 'merge' || ACTS[kind].mode !== 'step' || ACTS[kind].step === step)).map(([kind]) => kind)
  if (step !== 'check') {
    return found
  }
  // A check of a kind the band does not know stays a check.
  return [found.find(kind => ACTS[kind].step === 'check') ?? 'check']
}

/** Activities of a call in the order they run. */
export function actsOf(tool: string, input: Readonly<Record<string, unknown>>): ActKind[] {
  const direct = TOOLS.find(([pattern]) => pattern.test(tool))
  if (direct !== undefined) {
    return [direct[1]]
  }
  const kinds = kindsOf(tool, input)
  if (kinds.includes('edit')) {
    return [editOf(String(input.file_path ?? input.notebook_path ?? ''))]
  }
  if (tool !== 'Bash' && tool !== 'PowerShell') {
    return kinds
      .filter((kind): kind is 'push' | 'note' | 'journal' => kind === 'push' || kind === 'note' || kind === 'journal')
      .map(kind => (kind === 'note' && /__(?:save_issue|update_issue|editJiraIssue|transitionJiraIssue)$/.test(tool) ? 'ticket' : kind))
  }
  const command = withoutText(String(input.command ?? ''))
  const found = new Set(segmentsOf(command).flatMap(actsIn))
  const isDeploy = startsDeploy(command)
  return [
    // A deployment over SSH is a deployment, not just a server command.
    ...[...found].filter(kind => kind !== 'ssh' || !isDeploy),
    ...(isDeploy ? (['deploy'] as const) : []),
    ...(kinds.includes('note') ? (['note'] as const) : []),
  ]
}

/** What remains of a call: shipping steps before anything else. On errors the first counts, otherwise the last. */
export function settledOf(acts: readonly ActKind[], isFailed: boolean): ActKind | undefined {
  const steps = acts.filter(kind => ACTS[kind].mode === 'step')
  const closing = steps.length > 0 ? steps : acts.filter(kind => ACTS[kind].mode === 'keep')
  return isFailed ? closing[0] : closing.at(-1)
}
