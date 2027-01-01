// Detecting deployments: per platform a read-only query and a parser for the response. Pure rules without $.
// A new platform is one more entry in PLATFORMS.

import type { Deploy } from '../types'
import { withoutText } from './track'

type State = Deploy['state'] | null
export type Platform = {
  name: string
  /** Calls in order; the next one only if the program could not be started. */
  commands: string[][]
  read: (stdout: string) => Deploy | null
  /** Only ask if this file exists in the project. */
  needs?: string
}

const time = (value: unknown): number | null => {
  const ms = typeof value === 'string' ? Date.parse(value) : Number.NaN
  return Number.isNaN(ms) ? null : ms
}

/** Laravel Cloud: everything before `deployment.succeeded` is still running, even a finished build. */
export function cloudState(status: string): State {
  if (/(^|\.)failed$/.test(status)) {
    return 'fail'
  }
  if (/cancel/.test(status)) {
    return null
  }
  return status === 'deployment.succeeded' ? 'pass' : 'pending'
}

function cloudDeploy(stdout: string): Deploy | null {
  const rows = JSON.parse(stdout.slice(Math.max(0, stdout.search(/^\[/m)))) as Array<Record<string, unknown>>
  const row = Array.isArray(rows) ? rows[0] : undefined
  const state = typeof row?.status === 'string' ? cloudState(row.status) : null
  // A queued deployment has no start time yet; `at` 0 means "just now".
  return state === null || row === undefined ? null : { source: 'Laravel Cloud', state, at: time(row.startedAt) ?? 0, doneAt: time(row.finishedAt) }
}

const DEPLOY_FLOW = /deploy|ausliefer|rollout|go.?live|veröffentlich|publish/i

/** GitHub Actions: the latest run of a workflow that sounds like a deployment. */
function actionsDeploy(stdout: string): Deploy | null {
  const rows = JSON.parse(stdout) as Array<Record<string, unknown>>
  const row = Array.isArray(rows) ? rows.find(one => DEPLOY_FLOW.test(String(one.workflowName ?? ''))) : undefined
  if (row === undefined) {
    return null
  }
  const isDone = row.status === 'completed'
  if (isDone && /cancelled|skipped|neutral/.test(String(row.conclusion))) {
    return null
  }
  return {
    source: `GitHub Actions, ${String(row.workflowName)}`,
    state: !isDone ? 'pending' : row.conclusion === 'success' ? 'pass' : 'fail',
    at: time(row.createdAt) ?? 0,
    doneAt: isDone ? time(row.updatedAt) : null,
  }
}

/** GitHub Deployments: Vercel, Netlify, Cloudflare Pages, Railway and others report here on their own. */
function githubDeploy(stdout: string): Deploy | null {
  const answer = JSON.parse(stdout) as {
    data?: { repository?: { deployments?: { nodes?: Array<{ createdAt?: string; environment?: string; latestStatus?: { state?: string; updatedAt?: string } | null }> } } }
  }
  const row = answer.data?.repository?.deployments?.nodes?.[0]
  if (row === undefined) {
    return null
  }
  const status = row.latestStatus?.state ?? 'PENDING'
  if (status === 'INACTIVE') {
    return null
  }
  const state: Deploy['state'] = status === 'SUCCESS' ? 'pass' : /FAILURE|ERROR/.test(status) ? 'fail' : 'pending'
  return {
    source: `GitHub, ${row.environment ?? 'Deployment'}`,
    state,
    at: time(row.createdAt) ?? 0,
    doneAt: state === 'pending' ? null : time(row.latestStatus?.updatedAt),
  }
}

const CLOUD = ['cloud', 'deployment:list', '--json', '-n', '--limit', '1', '--fields=id,status,startedAt,finishedAt']
const DEPLOYMENTS =
  'query($owner:String!,$name:String!){repository(owner:$owner,name:$name){deployments(last:1){nodes{createdAt environment latestStatus{state updatedAt}}}}}'

export const PLATFORMS: readonly Platform[] = [
  // On Windows `cloud` is an npm script and only starts through cmd.
  { name: 'Laravel Cloud', commands: [['cmd', '/c', ...CLOUD], CLOUD], read: cloudDeploy, needs: 'artisan' },
  { name: 'GitHub Actions', commands: [['gh', 'run', 'list', '-L', '20', '--json', 'workflowName,status,conclusion,createdAt,updatedAt']], read: actionsDeploy },
  { name: 'GitHub', commands: [['gh', 'api', 'graphql', '-F', 'owner={owner}', '-F', 'name={repo}', '-f', `query=${DEPLOYMENTS}`]], read: githubDeploy },
]

/** Parse the response; anything unreadable is not a deployment. */
export function readDeploy(platform: Platform, stdout: string): Deploy | null {
  try {
    return platform.read(stdout)
  } catch {
    return null
  }
}

const HOUR = 3_600_000

/** What is still of interest: running (at most two hours), finished for an hour, failed for a day. */
export function isCurrent(deploy: Deploy, now: number): boolean {
  if (deploy.state === 'pending') {
    return deploy.at === 0 || now - deploy.at < 2 * HOUR
  }
  return now - (deploy.doneAt ?? deploy.at) < (deploy.state === 'fail' ? 24 : 1) * HOUR
}

const order = (deploy: Deploy): number => (deploy.at === 0 ? Number.MAX_SAFE_INTEGER : deploy.at)

/**
 * The deployment the band shows: the most recent across all platforms. `own` is this session's command.
 * It holds until a platform knows a newer one; many scripts only trigger and finish long before.
 */
export function pickDeploy(found: readonly Deploy[], own: Deploy | null, now: number): Deploy | null {
  const newest = [...found].sort((a, b) => order(b) - order(a))[0] ?? null
  // Clocks may differ by up to a minute.
  if (own !== null && (newest === null || order(newest) < own.at - 60_000)) {
    return isCurrent(own, now) ? own : null
  }
  return newest !== null && isCurrent(newest, now) ? newest : null
}

/** How long a platform may take after the command until its deployment shows up. */
const HANDOVER_MS = 10 * 60_000

/** A finished command with no platform behind it, or none that starts, was the whole deployment. */
export function settleOwn(own: Deploy | null, found: readonly Deploy[], now: number): Deploy | null {
  if (own === null || own.state !== 'pending' || own.doneAt === null) {
    return own
  }
  return found.length === 0 || now - own.doneAt > HANDOVER_MS ? { ...own, state: 'pass' } : own
}

const START = String.raw`(?:^|&&|\|\||;|\n)\s*(?:\w+=\S+\s+)*`
/** Runs a package without installing it: npx -y, pnpm dlx. */
const RUNNER = String.raw`(?:(?:npx|bunx|pnpx|(?:pnpm|yarn)\s+(?:dlx|exec))\s+(?:-\S+\s+)*)?`
/** Options before the subcommand: -n shop, --context=prod, -chdir=infra. */
const OPTIONS = String.raw`(?:-{1,2}[\w-]+(?:=\S+|\s+(?!-|(?:apply|rollout|set|upgrade)\b)[^\s;&|]+)?\s+)*`
const DEPLOY = new RegExp(
  `${START}(?:` +
    [
      String.raw`(?:(?:bash|sh)\s+)?[^\s;&|]*\/deploy(?:\.sh)?`,
      String.raw`(?:bash|sh)\s+deploy(?:\.sh)?`,
      String.raw`(?:npm|pnpm|yarn|bun)\s+run\s+deploy(?::[\w-]+)?`,
      // `vercel` alone deploys a preview; `vercel ls` and the like only look.
      RUNNER + String.raw`(?:vercel(?:\s+deploy|(?=\s*(?:[;&|]|$)|\s+-))|netlify\s+deploy|wrangler\s+(?:pages\s+)?deploy)`,
      RUNNER + String.raw`(?:(?:firebase|sst|serverless|sls|cdk)\s+deploy|railway\s+up|eas(?:-cli)?\s+(?:build|submit|update|deploy))`,
      String.raw`kubectl\s+${OPTIONS}(?:apply|rollout\s+(?:restart|undo)|set\s+image)`,
      String.raw`(?:terraform|tofu)\s+${OPTIONS}apply`,
      String.raw`helm\s+${OPTIONS}upgrade`,
      String.raw`(?:cloud|fly|flyctl|forge|kamal|dep|(?:vendor\/bin\/)?dep)\s+deploy`,
      String.raw`(?:php\s+)?(?:vendor\/bin\/)?envoy\s+run\s+deploy`,
      String.raw`gh\s+workflow\s+run\s+\S*(?:deploy|ausliefer)\S*`,
      String.raw`ssh\s+(?:-\S+\s+)*[\w.@-]+\s+['"]?(?:sudo\s+)?(?:(?:bash|sh)\s+)?[^\s'"]*deploy(?:\.sh)?`,
    ].join('|') +
    String.raw`)(?=[\s;&|'"]|$)`,
  'i',
)

/** Does the command start a deployment? Viewing, help and dry runs do not count. */
export function startsDeploy(command: string): boolean {
  const plain = withoutText(command)
  return DEPLOY.test(plain) && !/\s(?:--help|-h|--version|-v|--dry-run(?:=(?!none)\S+)?)(?=[\s;&|]|$)/.test(plain)
}
