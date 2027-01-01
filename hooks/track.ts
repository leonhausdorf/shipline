// Pure classification of tool calls for shipline, without access to $.

import type { Mark, PrChecks, PrState, Progress, PullRequest } from '../types'
import { segmentsOf, stepOf } from './shell'

export const EMPTY: Progress = {
  ticket: null,
  tickets: [],
  branch: null,
  head: null,
  isRepo: null,
  seq: 0,
  lastEdit: 0,
  edits: 0,
  check: null,
  commit: null,
  push: null,
  note: null,
  notes: {},
  journal: null,
  pr: null,
}

/** A saved state from an older version gets the new fields. */
export function normalize(stored: Partial<Progress> | null | undefined): Progress {
  const merged: Progress = { ...EMPTY, ...(stored ?? {}) }
  if (merged.tickets.length === 0 && merged.ticket !== null) {
    merged.tickets = [merged.ticket]
  }
  return merged
}

export type Kind = 'edit' | 'check' | 'commit' | 'push' | 'note' | 'journal'

// ---------- What differs per person ----------

/** Team keys from Linear and the keys of other ticket systems. Only these count as tickets, otherwise "GPT-5" and "UTF-8" would be tickets. */
export const LINEAR_TEAMS = new Set<string>()
const OTHER_PREFIXES = new Set<string>()
/** Servers with unrecognizable names, such as claude.ai connectors: detected by their tools. */
export const LINEAR_SERVERS = new Set<string>()
export const YOUTRACK_SERVERS = new Set<string>()
export const JIRA_SERVERS = new Set<string>()
/** Project keys seen in Jira, each with the address its issues open at. */
const JIRA_PROJECTS = new Map<string, string>()
/** Project keys seen in YouTrack, each with the address its issues open at. */
const YOUTRACK_PROJECTS = new Map<string, string>()
/** Tickets seen in each system. While a team moves, INF can be a Linear team and a YouTrack project at once. */
const SEEN_IN_LINEAR = new Set<string>()
const SEEN_IN_YOUTRACK = new Set<string>()
let journalTools: RegExp[] = []
/** Custom keys also count in lowercase and without a hyphen ("shopweb43"). */
let loose: RegExp | null = null
let otherUrl = ''
let workspace = ''

/** A list from a settings text field, separated by commas or spaces. */
export const listOf = (value: unknown): string[] => (typeof value === 'string' ? value.split(/[\s,;]+/).filter(one => one !== '') : [])
const prefixesOf = (value: unknown): string[] => listOf(value).map(one => one.toUpperCase()).filter(one => /^[A-Z][A-Z0-9]{1,9}$/.test(one))

/** Apply the plugin settings. */
export function configure(options: Readonly<Record<string, unknown>>): { hasTeams: boolean; hasTickets: boolean; hasJournal: boolean } {
  LINEAR_TEAMS.clear()
  OTHER_PREFIXES.clear()
  YOUTRACK_PROJECTS.clear()
  JIRA_PROJECTS.clear()
  SEEN_IN_LINEAR.clear()
  SEEN_IN_YOUTRACK.clear()
  prefixesOf(options.linear_teams).forEach(key => LINEAR_TEAMS.add(key))
  prefixesOf(options.ticket_prefixes).forEach(key => OTHER_PREFIXES.add(key))
  loose = OTHER_PREFIXES.size === 0 ? null : new RegExp(String.raw`(?<![\p{L}\d])(${[...OTHER_PREFIXES].join('|')})[- ]?(\d{1,5})(?![\p{L}\d])`, 'iu')
  otherUrl = typeof options.ticket_url === 'string' && /^https:\/\/\S*\{id\}\S*$/.test(options.ticket_url.trim()) ? options.ticket_url.trim() : ''
  journalTools = listOf(options.notes_tools).map(name => new RegExp(`^${name.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`))
  return { hasTeams: LINEAR_TEAMS.size > 0, hasTickets: LINEAR_TEAMS.size + OTHER_PREFIXES.size > 0, hasJournal: journalTools.length > 0 }
}

/** Remembers these issues and their projects as YouTrack's. */
export function learnYouTrackIssues(issues: ReadonlyArray<{ id: string; url: string }>): void {
  for (const { id, url } of issues) {
    SEEN_IN_YOUTRACK.add(id)
    YOUTRACK_PROJECTS.set(id.replace(/-\d+$/, ''), url.endsWith(id) ? url.slice(0, -id.length) : '')
  }
}

/** Remembers the projects of these issues as Jira's. */
export function learnJiraIssues(issues: ReadonlyArray<{ id: string; url: string }>): void {
  issues.forEach(({ id, url }) => JIRA_PROJECTS.set(id.replace(/-\d+$/, ''), url.slice(0, -id.length)))
}

/** A ticket of a project seen in Jira, or of a key from the settings while Jira is connected. Linear and YouTrack keep their own keys. */
export function isJiraTicket(ticket: string | null): ticket is string {
  const key = ticket?.match(/^([A-Z][A-Z0-9]{1,9})-\d+$/)?.[1]
  if (key === undefined || JIRA_SERVERS.size === 0 || LINEAR_TEAMS.has(key) || YOUTRACK_PROJECTS.has(key)) {
    return false
  }
  return JIRA_PROJECTS.has(key) || OTHER_PREFIXES.has(key)
}

/** Has Linear returned this ticket in this session? */
export const isSeenInLinear = (ticket: string): boolean => SEEN_IN_LINEAR.has(ticket)

export function learnLinearIssues(issues: ReadonlyArray<{ id: string }>): void {
  issues.forEach(({ id }) => SEEN_IN_LINEAR.add(id))
}

/** A ticket of a project seen in YouTrack. If a Linear team has the same key, only tickets seen in YouTrack and not in Linear. */
export function isYouTrackTicket(ticket: string | null): ticket is string {
  const key = ticket?.match(/^([A-Z][A-Z0-9]{1,9})-\d+$/)?.[1]
  if (ticket === null || key === undefined || !YOUTRACK_PROJECTS.has(key)) {
    return false
  }
  return !LINEAR_TEAMS.has(key) || (SEEN_IN_YOUTRACK.has(ticket) && !SEEN_IN_LINEAR.has(ticket))
}

export function setWorkspace(url: string | undefined): void {
  workspace = url !== undefined && /^https:\/\/linear\.app\/[\w-]+$/.test(url) ? url : workspace
}

/** Detects ticket systems by the session's tools. Returns whether one is connected. */
export function learnServers(tools: readonly string[]): boolean {
  const names = new Map<string, Set<string>>()
  for (const tool of tools) {
    const parts = mcpParts(tool)
    if (parts !== undefined) {
      names.set(parts.server, (names.get(parts.server) ?? new Set()).add(parts.name))
    }
  }
  for (const [server, own] of names) {
    if (own.has('save_issue') && own.has('list_issue_statuses')) {
      LINEAR_SERVERS.add(server)
    } else if (own.has('get_issue_fields_schema') && own.has('log_work')) {
      YOUTRACK_SERVERS.add(server)
    }
    if (own.has('searchJiraIssuesUsingJql') || own.has('addCommentToJiraIssue')) {
      JIRA_SERVERS.add(server)
    }
  }
  return LINEAR_SERVERS.size + YOUTRACK_SERVERS.size + JIRA_SERVERS.size > 0
}

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

/** Memory, plans and settings are not code changes. */
const NOT_CODE = /[\\/]\.claude[\\/](?!worktrees[\\/])|[\\/]memory[\\/]|MEMORY\.md$|[\\/]AppData[\\/]Local[\\/]Temp[\\/]/i

const GH_ISSUE_NOTE = /\bgh\s+issue\s+(?:comment|close|edit)\s+(\d+)\b/i
const GH_PR_TOUCH = /\bgh\s+pr\s+(?:create|view|checkout|edit|ready|merge)\b/i
export const SWITCH = /\bgit(?:\s+-[cC]\s+\S+)*\s+(?:checkout|switch)\b/i

function mcpParts(tool: string): { server: string; name: string } | undefined {
  const parts = tool.split('__')
  if (parts[0] !== 'mcp' || parts.length < 3) {
    return undefined
  }
  return { server: parts[1] ?? '', name: parts.slice(2).join('__') }
}

export function isYouTrack(tool: string): boolean {
  const parts = mcpParts(tool)
  return parts !== undefined && (YOUTRACK_SERVERS.has(parts.server) || /youtrack/i.test(parts.server))
}

export function isLinear(tool: string): boolean {
  const parts = mcpParts(tool)
  return parts !== undefined && (LINEAR_SERVERS.has(parts.server) || /linear/i.test(parts.server) || parts.name === 'save_issue')
}

const isJira = (tool: string): boolean => /^mcp__.*Jira/.test(tool)

/** A ticket system call whose arguments can name the session's ticket. */
export function isTicketTool(tool: string): boolean {
  return isYouTrack(tool) || isLinear(tool) || isJira(tool)
}

const isJournal = (tool: string): boolean => journalTools.some(pattern => pattern.test(tool))

/** Repo from `-R owner/repo` or `--repo owner/repo`. */
function ghRepo(command: string): string | null {
  const match = command.match(/(?:-R|--repo)[=\s]+([\w.-]+\/[\w.-]+)/)
  return match?.[1] ?? null
}

/** GitHub issue that a `gh issue …` command comments on or closes, as `repo#42`. */
export function ghIssueIn(command: string): string | undefined {
  const match = command.match(GH_ISSUE_NOTE)
  if (match?.[1] === undefined) {
    return undefined
  }
  const repo = ghRepo(command)
  return `${repo === null ? '' : (repo.split('/')[1] ?? '')}#${match[1]}`
}

export function touchesPr(command: string): boolean {
  return GH_PR_TOUCH.test(command)
}

/** Command without embedded texts (heredoc, here-string): a "git commit" inside a script text did not happen. */
export function withoutText(command: string): string {
  return command.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\s|$)/g, '$3').replace(/@(['"])\r?\n[\s\S]*?\n\1@/g, '')
}

/** What a tool call means for shipping, in flow order; empty: nothing. */
export function kindsOf(tool: string, input: Readonly<Record<string, unknown>>): Kind[] {
  if (EDIT_TOOLS.has(tool)) {
    const path = String(input.file_path ?? input.notebook_path ?? '')
    return NOT_CODE.test(path) ? [] : ['edit']
  }
  if (tool === 'Bash' || tool === 'PowerShell') {
    // A chain like `npm test && git commit && git push` counts for every step.
    const command = withoutText(String(input.command ?? ''))
    const steps = new Set(segmentsOf(command).map(stepOf))
    const kinds: Kind[] = (['check', 'commit', 'push'] as const).filter(kind => steps.has(kind))
    if (GH_ISSUE_NOTE.test(command)) {
      kinds.push('note')
    }
    return kinds
  }
  if (isJournal(tool)) {
    return ['journal']
  }
  const parts = mcpParts(tool)
  if (parts === undefined) {
    return []
  }
  if (isYouTrack(tool)) {
    return parts.name === 'add_issue_comment' || parts.name === 'update_issue' ? ['note'] : []
  }
  if (isJira(tool)) {
    return /^(?:addCommentToJiraIssue|editJiraIssue|transitionJiraIssue)$/.test(parts.name) ? ['note'] : []
  }
  if (isLinear(tool)) {
    return parts.name === 'save_comment' || parts.name === 'save_issue' ? ['note'] : []
  }
  return parts.name === 'save_merge_request' || parts.name === 'add_commit' ? ['push'] : []
}

// ---------- Detecting tickets ----------

const GENERIC = /(?<![\p{L}\d_])([A-Z][A-Z0-9]{1,9})-(\d{1,5})(?![\d\p{L}])/gu
/** GitHub reference `owner/repo#42`; a bare `#42` does not count. */
const GITHUB_REF = /(?<![\w/])[\w.-]+\/([\w.-]+)#(\d{1,6})\b/

/** The first ticket in a text; undefined: none. */
export function ticketIn(text: string, isCaseless = false): string | undefined {
  const known = loose === null ? null : text.match(loose)
  if (known?.[1] !== undefined && known[2] !== undefined) {
    return `${known[1].toUpperCase()}-${known[2]}`
  }
  const source = isCaseless ? text.toUpperCase() : text
  for (const match of source.matchAll(GENERIC)) {
    const prefix = match[1] ?? ''
    if (LINEAR_TEAMS.has(prefix) || OTHER_PREFIXES.has(prefix) || YOUTRACK_PROJECTS.has(prefix) || JIRA_PROJECTS.has(prefix)) {
      return `${prefix}-${match[2] ?? ''}`
    }
  }
  const github = text.match(GITHUB_REF)
  if (github?.[1] !== undefined && github[2] !== undefined) {
    return `${github[1]}#${github[2]}`
  }
  return undefined
}

/** Ticket from the arguments of a ticket system call (issueId, id and similar). */
export function ticketInInput(input: Readonly<Record<string, unknown>>): string | undefined {
  for (const value of Object.values(input)) {
    if (typeof value === 'string' && /^[A-Z][A-Z0-9]{1,9}-\d{1,6}$/.test(value)) {
      return value
    }
  }
  return undefined
}

/** Link to the ticket: Linear once the workspace is known, other systems via the template from the settings, GitHub for `repo#42` with a known owner. */
export function ticketUrl(ticket: string, owner: string | null = null): string | undefined {
  const linear = ticket.match(/^([A-Z][A-Z0-9]{1,9})-\d+$/)
  if (linear?.[1] !== undefined) {
    if (LINEAR_TEAMS.has(linear[1]) && !isYouTrackTicket(ticket)) {
      return workspace === '' ? undefined : `${workspace}/issue/${ticket}`
    }
    const base = YOUTRACK_PROJECTS.get(linear[1]) ?? JIRA_PROJECTS.get(linear[1]) ?? ''
    return otherUrl !== '' ? otherUrl.replace('{id}', ticket) : base === '' ? undefined : `${base}${ticket}`
  }
  const github = ticket.match(/^([\w.-]+)#(\d+)$/)
  if (github !== null && owner !== null) {
    return `https://github.com/${owner}/${github[1]}/issues/${github[2]}`
  }
  return undefined
}

/** Makes `ticket` the active ticket and adds it to the list. */
export function addTicket(progress: Progress, ticket: string): Progress {
  const tickets = progress.tickets.includes(ticket) ? progress.tickets : [...progress.tickets, ticket]
  return { ...progress, ticket, tickets }
}

// ---------- Pull Requests ----------

const PR_URL = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)/

export function prIn(text: string): PullRequest | undefined {
  const match = text.match(PR_URL)
  if (match?.[1] === undefined || match[2] === undefined) {
    return undefined
  }
  return { number: Number(match[2]), repo: match[1], url: match[0], state: null, checks: null }
}

type PrView = {
  state?: string
  isDraft?: boolean
  mergeStateStatus?: string
  reviewDecision?: string
  statusCheckRollup?: ReadonlyArray<{ status?: string; conclusion?: string; state?: string; /** Of a check run. */ name?: string; /** Of a commit status. */ context?: string }>
}

const isFailed = (check: { conclusion?: string; state?: string }): boolean => /FAILURE|ERROR|CANCELLED|TIMED_OUT/.test(`${check.conclusion ?? ''}${check.state ?? ''}`)
/** Names come from the repository and go into a request: one line, not endless. */
const checkName = (name: string): string => name.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 60)

/** State and checks from `gh pr view --json state,isDraft,mergeStateStatus,statusCheckRollup`. */
export function prStatus(view: PrView): { state: PrState; checks: PrChecks | null; failed?: string[] } {
  const checks = view.statusCheckRollup ?? []
  let rollup: PrChecks | null = null
  if (checks.length > 0) {
    const failed = checks.some(isFailed)
    const pending = checks.some(c => /QUEUED|IN_PROGRESS|PENDING|EXPECTED/.test(`${c.status ?? ''}${c.state ?? ''}`))
    rollup = failed ? 'fail' : pending ? 'pending' : 'pass'
  }
  let state: PrState = 'open'
  if (view.state === 'MERGED') {
    state = 'merged'
  } else if (view.state === 'CLOSED') {
    state = 'closed'
  } else if (view.isDraft === true) {
    state = 'draft'
  } else if (view.mergeStateStatus === 'DIRTY') {
    state = 'conflict'
  } else if (rollup === 'fail') {
    state = 'blocked'
  } else if (view.reviewDecision === 'CHANGES_REQUESTED') {
    state = 'changes'
  } else if (view.reviewDecision === 'REVIEW_REQUIRED') {
    state = 'review'
  } else if (view.mergeStateStatus === 'BLOCKED' && rollup !== 'pending') {
    // While checks are running, GitHub always reports BLOCKED; that is not a problem yet.
    state = 'blocked'
  } else if (view.mergeStateStatus === 'BEHIND') {
    // GitHub only says so when the repository wants the branch up to date before the merge.
    state = 'behind'
  } else if (view.reviewDecision === 'APPROVED') {
    state = 'approved'
  }
  const failed = [...new Set(checks.filter(isFailed).map(c => checkName(c.name ?? c.context ?? '')))].filter(name => name !== '')
  return { state, checks: rollup, ...(failed.length === 0 ? {} : { failed }) }
}

/** Open review threads from the answer of GitHub's GraphQL interface; undefined when it cannot be read. */
export function openThreads(stdout: string): number | undefined {
  try {
    const answer = JSON.parse(stdout) as { data?: { repository?: { pullRequest?: { reviewThreads?: { nodes?: ReadonlyArray<{ isResolved?: boolean }> } } } } }
    return answer.data?.repository?.pullRequest?.reviewThreads?.nodes?.filter(thread => thread.isResolved === false).length
  } catch {
    return undefined
  }
}

/** Branches that are not worked on through a PR; a PR "from main" would be an old release. */
export function isBaseBranch(head: string | null): boolean {
  return head === null || /^(main|master|production|develop|HEAD)$/.test(head)
}

// ---------- Progress ----------

export function record(progress: Progress, kind: Kind, ok: boolean, ticket?: string): Progress {
  const seq = progress.seq + 1
  if (kind === 'edit') {
    return ok ? { ...progress, seq, lastEdit: seq, edits: progress.edits + 1 } : progress
  }
  const mark: Mark = { seq, ok }
  const next: Progress = { ...progress, seq, [kind]: mark }
  const target = ticket ?? progress.ticket
  if (kind === 'note' && target !== null && target !== undefined) {
    return { ...addTicket(next, target), notes: { ...progress.notes, [target]: mark } }
  }
  return next
}

export type StepState = 'open' | 'done' | 'stale' | 'failed' | 'running'

export function stateOf(mark: Mark | null | undefined, lastEdit: number): StepState {
  if (mark === null || mark === undefined) {
    return 'open'
  }
  if (!mark.ok) {
    return 'failed'
  }
  return mark.seq < lastEdit ? 'stale' : 'done'
}
