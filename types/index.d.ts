/** A completed step: when (sequence number) and whether it worked. */
export type Mark = { seq: number; ok: boolean }

/** State of a pull request, in the colors GitHub uses for it. */
export type PrState = 'draft' | 'open' | 'review' | 'approved' | 'behind' | 'changes' | 'conflict' | 'blocked' | 'merged' | 'closed'

/** Result of the checks of a pull request. */
export type PrChecks = 'pending' | 'pass' | 'fail'

export type PullRequest = {
  number: number
  /** `owner/repo`, if known. */
  repo: string | null
  url: string
  state: PrState | null
  checks: PrChecks | null
  title?: string
  /** Names of the failed checks, each once. */
  failed?: string[]
  /** Review threads nobody has resolved yet; absent while unknown. */
  threads?: number
}

/** What has happened in this session on the way to shipping. */
export type Progress = {
  /** The active ticket: the one named last. */
  ticket: string | null
  /** All tickets of the session in order of first mention. */
  tickets: string[]
  /** Ticket from the branch name, for comparison with the conversation. */
  branch: string | null
  /** Checked-out branch; when it changes, the old PR no longer applies. */
  head: string | null
  /** Is the session inside a Git repository? null: not checked yet. */
  isRepo: boolean | null
  /** Sequence number that "before" and "after the last change" are based on. */
  seq: number
  /** Number of the last code change; 0 means none yet. */
  lastEdit: number
  edits: number
  check: Mark | null
  commit: Mark | null
  push: Mark | null
  /** Last ticket comment, on any ticket. */
  note: Mark | null
  /** Ticket comments per ticket. */
  notes: Record<string, Mark>
  /** Session notes. */
  journal: Mark | null
  pr: PullRequest | null
}

/** A Linear ticket as lists and the band show it. */
export type IssueRow = { id: string; title: string; status: string; statusType: string; priority: number }

export type Issue = IssueRow & {
  description: string
  team: string
  url: string
  assignee: string | null
  updatedAt: string
  /** YYYY-MM-DD or null. */
  dueDate: string | null
  slaHighRiskAt: string | null
  slaBreachesAt: string | null
  /** Tickets this one waits for, open or not; their state is in Latest.openBlockers. */
  blockedBy: string[]
  /** Version of the release the ticket ships with, the open one first. */
  release: string | null
  /** Cycle the ticket is planned in; its name is in Latest.cycle. */
  cycleId: string | null
}

export type IssueComment = { author: string; body: string; at: string }

/** Newest comment of a ticket, read again only when the ticket changed. */
export type Latest = {
  of: string
  updatedAt: string
  /** When this was read, in ms: blockers and sub-issues change without touching the ticket itself. */
  at: number
  comment: IssueComment | null
  children: { done: number; total: number } | null
  openBlockers: string[]
  /** "Zyklus 51" or the cycle's own name. */
  cycle: string | null
}

/** What the ticket panel shows; the ticket data itself is in `issue`. */
export type Panel = {
  mode: 'issue' | 'pick'
  /** Ticket that comments, subtasks and status belong to. */
  of: string | null
  comments: IssueComment[]
  children: IssueRow[]
  statuses: string[]
  /** Picker list; null: not loaded yet. */
  rows: IssueRow[] | null
  query: string
  /** Prefilled or unsent comment. */
  draft: string
  /** Counts up so the comment field reappears fresh with `draft`. */
  draftNo: number
  /** Ticket whose long description is unfolded. */
  unfolded?: string | null
  busy: string | null
  error: string | null
  info: string | null
}

/** The list in the Issues pane, with a search of its own. */
export type IssueList = {
  /** null: not loaded yet. */
  rows: IssueRow[] | null
  /** There are more tickets than `rows` holds. */
  hasMore: boolean
  query: string
  busy: string | null
  error: string | null
}

export type BadgeIcon =
  | 'deploy' | 'agents' | 'test' | 'bug' | 'wait' | 'review' | 'search' | 'data' | 'security' | 'design' | 'doc' | 'alert'
export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'
export type Badge = { icon: BadgeIcon; label: string; tone: BadgeTone }
export type PlanItem = { text: string; state: 'done' | 'active' | 'pending' }

/** What is running right now: reported by Claude or read from its calls. */
export type Live = {
  badges: Badge[]
  next: { label: string; prompt: string } | null
  plan: PlanItem[]
  running: ActKind | null
}

/** A deployment, read from the platform or detected from the command of this session. Times in ms, `at` 0: just now. */
export type Deploy = { source: string; state: 'pending' | 'pass' | 'fail'; at: number; doneAt: number | null }

/** What is happening now or happened last. */
export type ActKind =
  | 'code' | 'docs' | 'tests' | 'style' | 'config' | 'schema' | 'check' | 'test'
  | 'e2e' | 'types' | 'lint' | 'build' | 'format' | 'audit' | 'review' | 'commit'
  | 'push' | 'pr' | 'merge' | 'branch' | 'pull' | 'rebase' | 'revert' | 'release'
  | 'ci' | 'deploy' | 'install' | 'migrate' | 'seed' | 'backup' | 'query' | 'container'
  | 'server' | 'ssh' | 'download' | 'read' | 'search' | 'web' | 'browser' | 'desktop'
  | 'agent' | 'note' | 'ticket' | 'journal' | 'publish' | 'send' | 'mail' | 'ask'
  | 'plan' | 'wait'

/** The last activity and its outcome. active: implementation, blocked: not permitted. Without `kind` the response ended early. */
export type Last =
  | { kind: ActKind; outcome: 'active' | 'done' | 'failed' | 'blocked' }
  | { kind: null; outcome: 'aborted' | 'error' | 'refusal' }

declare module 'claude-code' {
  interface PluginState {
    'shipline': {
      progress: Progress
      hidden: boolean
      issue: Shaped<Issue | null>
      latest: Shaped<Latest | null>
      /** The checked-out commit with its address on the Git host, for the preview's footer. */
      commit: Shaped<{ sha: string; short: string; url: string | null; host: string | null } | null>
      panel: Shaped<Panel>
      issues: Shaped<IssueList>
      live: Shaped<Live>
      deploy: Shaped<Deploy | null>
      last: Shaped<Last | null>
      /** Counts up so the band redraws even though nothing has changed. */
      beat: number
      /** Is there a ticket system in this session? */
      tickets: boolean
      server: string | null
      /** Last error when reading from Linear. */
      fault: string | null
      /** Last error when reading from YouTrack. */
      youtrackFault: string | null
      /** Last error when reading from Jira. */
      jiraFault: string | null
    }
  }
}
