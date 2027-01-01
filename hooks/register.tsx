// shipline: shows above the prompt what is still missing to finish a
// task. One line with a fixed order: ticket (and PR) on the left, the steps
// as dots with arrows in the middle, the one next action on the right. Quiet
// in the normal state (done is gray), loud only when outdated (yellow) or
// failed (red); green only when finished. What goes first when space gets
// narrow is in fit.ts.

import { atom, read, update } from 'claude-code'
import type { ElementTable, EngineInterface, Register, RenderChildren, RenderSurface } from 'claude-code'

import type { Deploy, Issue, IssueList, IssueRow, Panel, Last, PrState, Progress, PullRequest } from '../types'
import { viewOf } from './layout'
import type { Parts, Tone, View, ViewStep } from './layout'
import { BADGE_HEIGHT, CHIP_HEIGHT, CI_MARK, TONE_FILL, avatarSvg, badgeSvg, deployBadge, deployPill, flowBadge, joinedStep, pillSvg, planBadge, PRESS_HEIGHT, pressable, splitPill, stepIcon } from './badges'
import type { Drawn } from './badges'
import { ACTS, ACT_GROUPS, actsOf, settledOf, wordsOf } from './acts'
import { drawRow, drawRows } from './rows'
import type { RowsModel } from './rows'
import { badgeCard, branchCard, deployCard, noTicketCard, planCard, planRows, prCard, prTitleCard, stepCard, threadsCard, ticketCard, ticketPreview, titleCard } from './cards'
import type { Card, Preview } from './cards'
import { PR_COLOR, THREADS_PATH, prIcon, prPath } from './pr-icons'
import { PLATFORMS, pickDeploy, readDeploy, settleOwn, startsDeploy } from './deploy'
import { fitDesktop, fitTerminal } from './fit'
import type { Detail } from './fit'
import { commitOf } from './git'
import { activeOf, brokenOf, flowOf } from './flow'
import type { FlowItem } from './flow'
import { languageFrom, setLanguage, t } from './i18n'
import { BAND_SPEC, BAND_TOOL, NO_LIVE, liveFrom, planAfter } from './live'
import { priorityIcon, statusIcon } from './icons'
import {
  commentsOf,
  createdIn,
  cycleName,
  cut,
  isLinearTicket,
  issueOf,
  issuesOf,
  payloadOf,
  FOLD_AT,
  foldText,
  richText,
  shortDate,
  sortRows,
  startPrompt,
  statusesOf,
  teamsOf,
  ticketInLink,
  workspaceOf,
  firstUrl,
  codeRuns,
} from './linear'
import {
  EMPTY,
  LINEAR_SERVERS,
  LINEAR_TEAMS,
  SWITCH,
  JIRA_SERVERS,
  YOUTRACK_SERVERS,
  addTicket,
  configure,
  ghIssueIn,
  isBaseBranch,
  isLinear,
  isSeenInLinear,
  isTicketTool,
  isJiraTicket,
  isYouTrackTicket,
  kindsOf,
  learnLinearIssues,
  learnServers,
  learnJiraIssues,
  learnYouTrackIssues,
  normalize,
  openThreads,
  prIn,
  prStatus,
  record,
  setWorkspace,
  ticketIn,
  ticketInInput,
  ticketUrl,
  touchesPr,
} from './track'
import { themed } from './theme'
import { drawBand, drawIssues, drawOverview } from './vscode'
import type { Mark } from './vscode'
import { JIRA_FIELDS, JIRA_PAGE, MY_JIRA_ISSUES, jiraKey, jiraPage, jiraSearch, jiraSites } from './jira'
import type { JiraSite } from './jira'
import { MY_ISSUES, YOUTRACK_FIELDS, YOUTRACK_PAGE, YOUTRACK_PAGES, youtrackPage } from './youtrack'

const progress = atom({ plugin: 'shipline', key: 'progress' } as const, EMPTY)
const hidden = atom({ plugin: 'shipline', key: 'hidden' } as const, false)

const NO_PANEL: Panel = {
  mode: 'issue',
  of: null,
  comments: [],
  children: [],
  statuses: [],
  rows: null,
  query: '',
  draft: '',
  draftNo: 0,
  busy: null,
  error: null,
  info: null,
}
const issueAtom = atom({ plugin: 'shipline', key: 'issue' } as const, null, { shape: 'issue-3' })
const latestAtom = atom({ plugin: 'shipline', key: 'latest' } as const, null, { shape: 'latest-2' })
const commitAtom = atom({ plugin: 'shipline', key: 'commit' } as const, null, { shape: 'commit-1' })
const panelAtom = atom({ plugin: 'shipline', key: 'panel' } as const, NO_PANEL, { shape: 'panel-1' })
const NO_ISSUES: IssueList = { rows: null, hasMore: false, query: '', busy: null, error: null }
const issuesAtom = atom({ plugin: 'shipline', key: 'issues' } as const, NO_ISSUES, { shape: 'issues-1' })
const liveAtom = atom({ plugin: 'shipline', key: 'live' } as const, NO_LIVE, { shape: 'live-2' })
const deployAtom = atom({ plugin: 'shipline', key: 'deploy' } as const, null, { shape: 'deploy-1' })
/** The last activity and its outcome. */
const lastAtom = atom({ plugin: 'shipline', key: 'last' } as const, null, { shape: 'last-1' })
/** Name of the Linear connection that answered last. */
const beatAtom = atom({ plugin: 'shipline', key: 'beat' } as const, 0)
const ticketsAtom = atom({ plugin: 'shipline', key: 'tickets' } as const, false)
const serverAtom = atom({ plugin: 'shipline', key: 'server' } as const, null)
const faultAtom = atom({ plugin: 'shipline', key: 'fault' } as const, null)
const youtrackFaultAtom = atom({ plugin: 'shipline', key: 'youtrackFault' } as const, null)
const jiraFaultAtom = atom({ plugin: 'shipline', key: 'jiraFault' } as const, null)

const PANE = 'shipline-ticket'
const LEGEND = 'shipline-icons'
/** In VS Code: what the desktop app explains in hover cards. */
const OVERVIEW = 'shipline-overview'
/** In VS Code: my tickets beside the chat. */
const ISSUES = 'shipline-issues'
const TITLE_SPACER = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="1"></svg>'
/** Half a px as app spacing: horizontally in columns (7.5 px), vertically in half lines (10 px). */
const HALF_PX = { x: 0.067, y: 0.05 }
const CLEAR = '#00000000'
/** Fill of a lit hover area, readable on both themes. */
const HOVER_FILL = '#8b949e2e'
/** Invisible border: only boxes with a border get rounded corners in the app. With half a px of padding this yields the badge radius. */
const BADGE_FRAME = { borderStyle: 'single', borderColor: CLEAR, paddingY: 0, marginY: -0.1 }
/** Stretches a box to the height of the band without making it larger. Only for inner boxes; on the outside the app does not compensate the negative spacing. This way all cards sit 8 px above the band. */
const REACH = { paddingY: 1, marginY: -1 }
const CARD_WIDTH = 288
/**
 * The ticket preview fills the widest card the app allows (SHIP-33): the app caps a card at 360 px with 14 px padding
 * on either side, 332 px inside. A width in `ch` would miss that by the font (44 ch are 334 px in Segoe UI), so the
 * preview takes the full card and the app's cap sets it; the width of the other cards is its floor.
 */
const PREVIEW_WIDTH = { width: '100%', minWidth: CARD_WIDTH / 7.5 } as const
/** Fill behind inline code, readable on both themes. */
const CODE_FILL = '#8b949e26'
/**
 * The one line every card divides with: 1 px, quiet, from edge to edge. A Box with a fill, not an Svg: the browser snaps
 * box edges to device pixels, an image of 1 px lands between two at 120 % zoom and looks twice as thick.
 */
const LINE_FILL = '#8b949e29'
/** Side padding the app gives a card (14 px): the lines reach into it and run from edge to edge. */
const CARD_PAD_X = 14 / 7.5
/** A Box height in px. The app counts spacing in half lines (10 px) but a height in whole lines (`lh`, 20 px). */
const tall = (px: number): number => px / 20
const footIcon = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#8b949e" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
const COMMIT_ICON = footIcon('<circle cx="8" cy="8" r="2.6"/><path d="M1.5 8h3.9M10.6 8h3.9"/>')
const COPY_ICON = footIcon('<rect x="5.2" y="5.2" width="8" height="8" rx="1.6"/><path d="M10.8 5.2V3.6c0-.9-.5-1.4-1.4-1.4H3.6c-.9 0-1.4.5-1.4 1.4v5.8c0 .9.5 1.4 1.4 1.4h1.6"/>')
/** Hover group of the commit in the preview's footer: copying shows while the pointer is on it. */
const COMMIT_SCOPE = 'shipline-commit'
/** Arrow that takes the place of a logo while it is pointed at: the logo says where, the arrow that a click opens it. */
const OPEN_ARROW = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M4.5 11.5 11.5 4.5M5.6 4.5h5.9v5.9" stroke="#e6edf3" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
/** Marks of the hosts in one quiet color, as the other icons, from Simple Icons (CC0, see THIRD_PARTY_NOTICES.md). */
const brand = (d: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"><path fill="#e6edf3" d="${d}"/></svg>`
const GITHUB_ICON = brand('M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12')
const GITLAB_ICON = brand('m23.6004 9.5927-.0337-.0862L20.3.9814a.851.851 0 0 0-.3362-.405.8748.8748 0 0 0-.9997.0539.8748.8748 0 0 0-.29.4399l-2.2055 6.748H7.5375l-2.2057-6.748a.8573.8573 0 0 0-.29-.4412.8748.8748 0 0 0-.9997-.0537.8585.8585 0 0 0-.3362.4049L.4332 9.5015l-.0325.0862a6.0657 6.0657 0 0 0 2.0119 7.0105l.0113.0087.03.0213 4.976 3.7264 2.462 1.8633 1.4995 1.1321a1.0085 1.0085 0 0 0 1.2197 0l1.4995-1.1321 2.4619-1.8633 5.006-3.7489.0125-.01a6.0682 6.0682 0 0 0 2.0094-7.003z')
const LINEAR_ICON = brand('M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z')
const REPO_ICON = footIcon('<path d="M3 2.6c0-.7.5-1.2 1.2-1.2H13v10.4H4.2c-.7 0-1.2.5-1.2 1.2V2.6Zm0 10.4c0 .7.5 1.2 1.2 1.2H13M6 4.4h4"/>')
const hostIcon = (host: string): string => (host === 'GitHub' ? GITHUB_ICON : host === 'GitLab' ? GITLAB_ICON : REPO_ICON)
const COPIED_ICON = footIcon('<path d="m3.4 8.4 3 3 6.2-6.6" stroke="#3fb950" stroke-width="1.6"/>')
/** The words in the <title> of an icon, for its alt text. */
const titleOf = (source: string): string => source.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''
/** Gaps in app columns (7.5 px). */
const GAP_6PX = 6 / 7.5
const GAP_12PX = 12 / 7.5
const cardLine = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="20" viewBox="-1 -3 24 20" fill="none" stroke="#8b949e" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`
const CLICK_ICON = cardLine('<path d="m5.6 5.6 6.2 2.4-2.7 1.1L8 11.8zM3.9 1.3l.5 1.6M1.3 3.9l1.6.5M2 8.1l1.2-1.1M8.1 2 7 3.2"/>')
const LINK_ICON = cardLine('<path d="M8.2 2.2h3.6v3.6M11.6 2.4 6.4 7.6M5.6 3H3.4c-.8 0-1.2.5-1.2 1.2v6.4c0 .7.5 1.2 1.2 1.2h6.4c.7 0 1.2-.5 1.2-1.2V8.4"/>')
const PLAN_ICON = {
  done: cardLine('<circle cx="7" cy="7" r="6" fill="#5e6ad2" stroke="none"/><path d="m4.4 7.2 1.8 1.8 3.4-3.7" stroke="white" stroke-width="1.5"/>'),
  active: cardLine('<circle cx="7" cy="7" r="5.3" stroke="#e2b203"/><path d="M7 3.8a3.2 3.2 0 0 1 0 6.4z" fill="#e2b203" stroke="none"/>'),
  pending: cardLine('<circle cx="7" cy="7" r="5.3"/>'),
}
const LINE_SPACER = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>'
/** Names under which the claude.ai connection to Linear can run. */
const SERVER_NAMES = ['claude.ai Linear', 'Linear', 'linear']

/** From the settings, set on load. */
let hasTeams = false
let hasJournal = false
let ticketMode: 'auto' | 'on' | 'off' = 'auto'
let hasDeployments = true

/** Last drawn width and level, for `/shipline`. */
let lastLayout = ''
/** Commands another plugin registered first, for `/shipline`. */
let takenCommands: string[] = []

// ---------- Appearance ----------

/** Theme colors for text. */
const TONE: Record<Tone, string> = {
  neutral: 'text',
  warning: 'warning',
  danger: 'error',
  accent: 'claude',
  success: 'success',
}

/** Fixed colors for Svg, readable on light and dark backgrounds. */
const DOT = { muted: '#8b949e', warning: '#d29922' }

/** Tabler "ticket" (MIT), 24 x 24 grid: notches pointing inward, centered with a 3 unit margin. */
const TICKET_ICON = (color: string): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -1.5 24 24" fill="none" ' +
  `stroke="${color}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><title>Ticket</title>` +
  '<path d="M15 5v2M15 11v2M15 17v2"/>' +
  '<path d="M5 5h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7a2 2 0 0 1 2-2"/></svg>'
/**
 * PR as a pill: icon and number. Icon and color carry the state, the word is in the tooltip.
 * With `checks`, CI closes the pill on the right in its own color: spinning arc, check mark or cross.
 */
export function prPill(state: PrState, number: number, checks: 'pending' | 'pass' | 'fail' | null = null): Drawn {
  const icon = prPath(state)
  const alt = `PR #${number}: ${t().pr.word[state]}`
  if (checks === null) {
    return pillSvg(icon, `#${number}`, PR_COLOR[state], alt)
  }
  const ci = CI_MARK[checks]
  return splitPill(icon, `#${number}`, PR_COLOR[state], ci.icon, ci.fill, `${alt}. ${t().pr.ci(number, checks)}`)
}

/** The branch belongs to a different ticket than the conversation. */
function branchPill(ticket: string): Drawn {
  const icon = '<circle cx="3" cy="2.4" r="1.4"/><circle cx="3" cy="9.6" r="1.4"/><circle cx="9" cy="3.4" r="1.4"/><path d="M3 3.8v4.4M9 4.8c0 2-6 1.4-6 3.4"/>'
  return pillSvg(icon, ticket, TONE_FILL.warning, t().pr.branch(ticket))
}


/** Terminal: one character per state. */
function glyph(step: ViewStep): { text: string; color?: string; dim?: boolean } {
  switch (step.state) {
    case 'done':
      return { text: '●', dim: true }
    case 'stale':
      return { text: '●', color: 'warning' }
    case 'failed':
      return { text: '●', color: 'error' }
    case 'running':
      return { text: '◌', color: 'claude' }
    default:
      return step.isNext ? { text: '○', color: 'claude' } : { text: '○', dim: true }
  }
}

// ---------- Detection ----------

async function run($: EngineInterface, argv: string[]): Promise<string | undefined> {
  try {
    const ran = await $.process.run(argv, { timeoutMs: 8000 })
    return ran.exitCode === 0 ? ran.stdout.trim() : undefined
  } catch {
    return undefined
  }
}

/** Steps that exist in this session. */
async function partsOf($: EngineInterface): Promise<Parts> {
  return { tickets: ticketMode === 'on' || (ticketMode === 'auto' && (await read($, ticketsAtom))), journal: hasJournal }
}

async function readProgress($: EngineInterface): Promise<Progress> {
  return normalize(await read($, progress))
}

async function change($: EngineInterface, fn: (current: Progress) => Progress): Promise<void> {
  await update($, progress, current => fn(normalize(current)))
}

async function setTicket($: EngineInterface, ticket: string | undefined): Promise<void> {
  if (ticket !== undefined) {
    await change($, current => addTicket(current, ticket))
  }
}

async function setBranch($: EngineInterface): Promise<void> {
  const head = (await run($, ['git', 'rev-parse', '--abbrev-ref', 'HEAD'])) ?? null
  // A fresh repository without a commit has no HEAD yet, but is still a repository.
  const isRepo = head !== null || (await run($, ['git', 'rev-parse', '--is-inside-work-tree'])) === 'true'
  const ticket = head === null ? undefined : ticketIn(head, true)
  await change($, current => {
    const isOther = current.head !== null && head !== null && current.head !== head
    const next = { ...current, branch: ticket ?? null, head, isRepo, pr: isOther ? null : current.pr }
    return ticket !== undefined && current.ticket === null ? addTicket(next, ticket) : next
  })
}

const PR_FIELDS = 'number,url,title,state,isDraft,mergeStateStatus,reviewDecision,statusCheckRollup'
const CI_POLL_MS = 30_000
const CI_POLLS_MAX = 90
/** A review takes longer than CI, so it is looked up less often. */
const REVIEW_POLL_MS = 2 * 60_000
let isPolling = false
let polls = 0

const THREADS = 'query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){reviewThreads(first:100){nodes{isResolved}}}}}'

/** Review comments still open; `gh pr view` does not know them. undefined: GitHub did not say. */
async function readThreads($: EngineInterface, pr: PullRequest): Promise<number | undefined> {
  const [owner, name] = (pr.repo ?? '').split('/')
  if (owner === undefined || name === undefined) {
    return undefined
  }
  const out = await run($, ['gh', 'api', 'graphql', '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `number=${pr.number}`, '-f', `query=${THREADS}`])
  return out === undefined ? undefined : openThreads(out)
}

/** Refresh the PR state: the known PR; if that one is done or none is known, the PR of the branch. */
async function refreshPr($: EngineInterface): Promise<void> {
  const current = await readProgress($)
  const isSettled = current.pr === null || current.pr.state === 'merged' || current.pr.state === 'closed'
  let out = isSettled && !isBaseBranch(current.head) ? await run($, ['gh', 'pr', 'view', '--json', PR_FIELDS]) : undefined
  if (out === undefined && current.pr !== null) {
    out = await run($, ['gh', 'pr', 'view', current.pr.url, '--json', PR_FIELDS])
  }
  if (out === undefined) {
    return
  }
  try {
    const view = JSON.parse(out) as { url?: string; title?: string } & Parameters<typeof prStatus>[0]
    const found = view.url === undefined ? undefined : prIn(view.url)
    if (found === undefined) {
      return
    }
    const status = prStatus(view)
    const isOpen = status.state !== 'merged' && status.state !== 'closed'
    // Unknown stays what it was for this PR, so a failed call does not hide comments.
    const threads = !isOpen ? undefined : ((await readThreads($, found)) ?? (current.pr?.url === found.url ? current.pr.threads : undefined))
    const pr: PullRequest = { ...found, ...status, title: (view.title ?? '').replace(/\s+/g, ' '), ...(threads === undefined ? {} : { threads }) }
    const ticket = ticketIn(pr.title)
    await change($, latest => {
      // The branch has changed in the meantime: the response no longer belongs here.
      if (latest.head !== current.head) {
        return latest
      }
      const next = { ...latest, pr }
      return ticket !== undefined && latest.ticket === null ? addTicket(next, ticket) : next
    })
    pollPr($, pr.state === 'merged' || pr.state === 'closed' ? null : pr.checks === 'pending' ? CI_POLL_MS : pr.state === 'review' || (pr.threads ?? 0) > 0 ? REVIEW_POLL_MS : null)
  } catch {
    // Unreadable response from gh: the state stays as it was.
  }
}

/** While CI is running or a review is due, look again after `waitMs`; otherwise "CI running" would stay until the next message. null: nothing to wait for. */
function pollPr($: EngineInterface, waitMs: number | null): void {
  if (waitMs === null) {
    polls = 0
    return
  }
  if (isPolling || polls >= CI_POLLS_MAX) {
    return
  }
  isPolling = true
  polls += 1
  $.clock.after(waitMs, () => {
    isPolling = false
    void refreshPr($).catch(() => undefined)
  })
}

// ---------- Deployments ----------

const DEPLOY_POLL_MS = 30_000
/** After a push or deploy command, keep checking this long whether a platform starts. */
const WATCH_PUSH_MS = 5 * 60_000
const WATCH_DEPLOY_MS = 45 * 60_000
let watchUntil = 0
let ownDeploy: Deploy | null = null
let isAsking = false
let isWaiting = false
/** Platforms that do not exist for this repository: stop asking after two failed attempts. */
const misses = new Map<string, number>()

/** Platform response; undefined: not set up or not reachable. */
async function askPlatform($: EngineInterface, commands: readonly string[][]): Promise<string | undefined> {
  for (const argv of commands) {
    try {
      // Otherwise cmd searches the project folder first; a foreign repository must not be able to plant a program there.
      const ran = await $.process.run(argv, { timeoutMs: 20_000, env: { NoDefaultCurrentDirectoryInExePath: '1' } })
      return ran.exitCode === 0 ? ran.stdout.trim() : undefined
    } catch {
      // Program missing: try the next spelling.
    }
  }
  return undefined
}

async function refreshDeploy($: EngineInterface): Promise<void> {
  if (!hasDeployments || isAsking || (await readProgress($)).isRepo !== true) {
    return
  }
  isAsking = true
  try {
    const found: Deploy[] = []
    await Promise.all(
      PLATFORMS.filter(platform => (misses.get(platform.name) ?? 0) < 2).map(async platform => {
        if (platform.needs !== undefined && !(await $.fs.exists(platform.needs).catch(() => false))) {
          return
        }
        const out = await askPlatform($, platform.commands)
        misses.set(platform.name, out === undefined ? (misses.get(platform.name) ?? 0) + 1 : 0)
        const deploy = out === undefined ? null : readDeploy(platform, out)
        if (deploy !== null) {
          found.push(deploy)
        }
      }),
    )
    const now = await $.clock.now()
    ownDeploy = settleOwn(ownDeploy, found, now)
    const shown = pickDeploy(found, ownDeploy, now)
    await update($, deployAtom, () => shown)
    if (!isWaiting && (shown?.state === 'pending' || now < watchUntil)) {
      isWaiting = true
      $.clock.after(DEPLOY_POLL_MS, () => {
        isWaiting = false
        void refreshDeploy($).catch(() => undefined)
      })
    }
  } finally {
    isAsking = false
  }
}

async function watchDeploy($: EngineInterface, ms: number): Promise<void> {
  misses.clear()
  watchUntil = Math.max(watchUntil, (await $.clock.now()) + ms)
  void refreshDeploy($).catch(() => undefined)
}

// ---------- Linear ----------

/** Connected Linear servers: the last successful one, those of the session, then the known names. */
async function serverNames($: EngineInterface): Promise<string[]> {
  const known = await read($, serverAtom)
  let listed: string[] = []
  try {
    const { value } = await $.state.get({ plugin: 'engine', key: 'servers' })
    listed = (value ?? []).filter(s => s.state === 'connected' && /linear/i.test(s.name)).map(s => s.name)
  } catch {
    // Without a server list the known names remain.
  }
  return [...new Set([...(known === null ? [] : [known]), ...LINEAR_SERVERS, ...listed, ...SERVER_NAMES])]
}

/** Calls a Linear tool. Other names only if the server does not exist: a write never runs twice. */
async function linear($: EngineInterface, tool: string, args: Record<string, unknown>): Promise<unknown> {
  for (const server of await serverNames($)) {
    let result
    try {
      result = await $.mcp.call(server, tool, args)
    } catch (error) {
      if (/no connected MCP tool/i.test(String(error))) {
        continue
      }
      throw error
    }
    await update($, serverAtom, () => server)
    return payloadOf(result)
  }
  throw new Error(t().linear.notConnected)
}

// ---------- YouTrack ----------

/** Searches YouTrack over the connection the person has in Claude Code. shipline never writes there. */
async function youtrack($: EngineInterface, query: string, offset = 0): Promise<ReturnType<typeof youtrackPage>> {
  let failure: unknown = null
  for (const server of YOUTRACK_SERVERS) {
    try {
      const page = youtrackPage(payloadOf(await $.mcp.call(server, 'search_issues', { query, customFieldsToReturn: YOUTRACK_FIELDS, limit: YOUTRACK_PAGE, offset })))
      learnYouTrackIssues(page.issues)
      return page
    } catch (error) {
      failure = error
    }
  }
  throw failure
}

/** Several pages of a search. */
async function youtrackRows($: EngineInterface, query: string): Promise<{ rows: IssueRow[]; hasMore: boolean }> {
  const rows: IssueRow[] = []
  let hasMore = true
  for (let page = 0; page < YOUTRACK_PAGES && hasMore; page += 1) {
    const found = await youtrack($, query, page * YOUTRACK_PAGE)
    rows.push(...found.issues.map(({ id, title, status, statusType, priority }) => ({ id, title, status, statusType, priority })))
    hasMore = found.hasMore
  }
  return { rows, hasMore }
}

let areProjectsKnown = false
/** My open issues name the projects; only then does INF-12 in a message or branch count as a ticket. */
async function learnYouTrack($: EngineInterface): Promise<void> {
  if (areProjectsKnown || YOUTRACK_SERVERS.size === 0) {
    return
  }
  areProjectsKnown = true
  try {
    await youtrackRows($, MY_ISSUES)
  } catch {
    // The next message tries again.
    areProjectsKnown = false
    return
  }
  await adoptNamed($)
}

/** New keys are known: a ticket named before counts now. */
async function adoptNamed($: EngineInterface): Promise<void> {
  await setBranch($)
  const named = ticketIn(unmatched)
  if (named !== undefined) {
    unmatched = ''
    await setTicket($, named)
  }
  later($)
}

// ---------- Jira ----------

/** Sites each server can read; they do not change within a session. */
const JIRA_SITES = new Map<string, JiraSite[]>()

/** Searches every Jira site over the connection the person has in Claude Code. shipline never writes there. */
async function jira($: EngineInterface, jql: string): Promise<ReturnType<typeof jiraPage>> {
  let failure: unknown = new Error(t().linear.unreadable)
  const pages: Array<ReturnType<typeof jiraPage>> = []
  for (const server of JIRA_SERVERS) {
    try {
      const sites = JIRA_SITES.get(server) ?? jiraSites(payloadOf(await $.mcp.call(server, 'getAccessibleAtlassianResources', {})))
      if (sites.length > 0) {
        JIRA_SITES.set(server, sites)
      }
      for (const site of sites) {
        try {
          const page = jiraPage(payloadOf(await $.mcp.call(server, 'searchJiraIssuesUsingJql', { cloudId: site.id, jql, fields: JIRA_FIELDS, maxResults: JIRA_PAGE })), site)
          learnJiraIssues(page.issues)
          pages.push(page)
        } catch (error) {
          // A site without Jira, or without this ticket, answers with an error; another one may have it.
          failure = error
        }
      }
    } catch (error) {
      failure = error
    }
  }
  if (pages.length === 0) {
    throw failure
  }
  return { issues: pages.flatMap(page => page.issues), hasMore: pages.some(page => page.hasMore) }
}

async function jiraRows($: EngineInterface, jql: string): Promise<{ rows: IssueRow[]; hasMore: boolean }> {
  const { issues, hasMore } = await jira($, jql)
  return { rows: issues.map(({ id, title, status, statusType, priority }) => ({ id, title, status, statusType, priority })), hasMore }
}

let isJiraKnown = false
/** As with YouTrack: my open issues name the projects. */
async function learnJira($: EngineInterface): Promise<void> {
  if (isJiraKnown || JIRA_SERVERS.size === 0) {
    return
  }
  isJiraKnown = true
  try {
    await jira($, MY_JIRA_ISSUES)
    await update($, jiraFaultAtom, () => null)
  } catch (error) {
    // The next message tries again.
    isJiraKnown = false
    await update($, jiraFaultAtom, () => messageOf(error))
    return
  }
  await adoptNamed($)
}

/** The session's tools tell which ticket systems are connected. */
async function learnTools($: EngineInterface): Promise<void> {
  try {
    if (learnServers((await $.tool.list()).map(tool => tool.name)) && !(await read($, ticketsAtom))) {
      await update($, ticketsAtom, () => true)
    }
  } catch {
    // Without a tool list the settings apply.
  }
}

/** MCP servers connect shortly after the session starts; until then it is asked again after these pauses. */
const CONNECT_MS = [3_000, 5_000, 12_000, 30_000]

/** Finds the connected ticket systems and learns their keys, again after each of `pauses` while one is missing. */
function connect($: EngineInterface, pauses: readonly number[] = []): void {
  void learnTools($).then(() => Promise.all([learnTeams($), learnYouTrack($), learnJira($)])).catch(() => undefined)
  const [pause, ...rest] = pauses
  if (pause !== undefined) {
    $.clock.after(pause, () => {
      if (LINEAR_SERVERS.size === 0 || YOUTRACK_SERVERS.size === 0 || JIRA_SERVERS.size === 0) {
        connect($, rest)
      }
    })
  }
}

type Remembered = { teams?: string[]; workspace?: string }
async function remembered($: EngineInterface): Promise<Remembered> {
  return ((await $.store.get('linear').catch(() => undefined)) ?? {}) as Remembered
}

const TEAM_PAGES = 4
let areTeamsKnown = false
/** The last message in which no ticket was found: its team may only become known a moment later. */
let unmatched = ''
/** Fetch team keys from Linear once per session and remember them for the next. Custom entries in the settings take precedence. */
async function learnTeams($: EngineInterface): Promise<void> {
  if (hasTeams || areTeamsKnown || LINEAR_SERVERS.size === 0) {
    return
  }
  areTeamsKnown = true
  const teams: string[] = []
  try {
    let cursor: string | null = null
    for (let page = 0; page < TEAM_PAGES; page += 1) {
      const answer = teamsOf(await linear($, 'list_teams', { limit: 250, ...(cursor === null ? {} : { cursor }) }))
      teams.push(...answer.keys)
      cursor = answer.cursor
      if (cursor === null) {
        break
      }
    }
  } catch (error) {
    areTeamsKnown = false
    await update($, faultAtom, () => messageOf(error))
    return
  }
  const hasNew = teams.some(key => !LINEAR_TEAMS.has(key))
  teams.forEach(key => LINEAR_TEAMS.add(key))
  if (hasNew) {
    await $.store.set('linear', { ...(await remembered($)), teams }).catch(() => undefined)
    await setBranch($)
    const named = ticketIn(unmatched)
    if (named !== undefined) {
      unmatched = ''
      await setTicket($, named)
      later($, true)
    }
  }
}

/** The workspace address is in every ticket link; with it the next ticket gets a link right away. */
async function learnWorkspace($: EngineInterface, url: string): Promise<void> {
  const workspace = workspaceOf(url)
  const known = await remembered($)
  setWorkspace(workspace)
  if (workspace !== undefined && known.workspace !== workspace) {
    await $.store.set('linear', { ...known, workspace }).catch(() => undefined)
  }
}

function messageOf(error: unknown): string {
  return cut((error instanceof Error ? error.message : String(error)).replace(/\s+/g, ' '), 200)
}

/** Loads the active ticket from YouTrack; returns whether it exists there. */
async function refreshYouTrackIssue($: EngineInterface, ticket: string): Promise<boolean> {
  try {
    const issue = (await youtrack($, `issue ID: ${ticket}`)).issues.find(one => one.id === ticket)
    if (issue !== undefined && (await readProgress($)).ticket === ticket) {
      await update($, issueAtom, () => issue)
      await update($, youtrackFaultAtom, () => null)
    }
    return issue !== undefined
  } catch (error) {
    await update($, youtrackFaultAtom, () => messageOf(error))
    return false
  }
}

async function refreshJiraIssue($: EngineInterface, ticket: string): Promise<void> {
  try {
    const issue = (await jira($, jiraKey(ticket))).issues.find(one => one.id === ticket)
    if (issue !== undefined && (await readProgress($)).ticket === ticket) {
      await update($, issueAtom, () => issue)
    }
    await update($, jiraFaultAtom, () => null)
  } catch (error) {
    await update($, jiraFaultAtom, () => messageOf(error))
  }
}

/** After a failed read: is the ticket missing, or is Linear down? It is missing if Linear never returned it but answers another call. */
async function isMissingInLinear($: EngineInterface, ticket: string): Promise<boolean> {
  return !isSeenInLinear(ticket) && (await linear($, 'list_teams', { limit: 1 }).then(() => true, () => false))
}

/** Loads the active ticket. An error shows in `/shipline` and in the panel, the band stays quiet. */
async function refreshIssue($: EngineInterface): Promise<void> {
  const { ticket } = await readProgress($)
  if (isYouTrackTicket(ticket)) {
    await refreshYouTrackIssue($, ticket)
    return
  }
  if (isJiraTicket(ticket)) {
    await refreshJiraIssue($, ticket)
    return
  }
  if (!isLinearTicket(ticket)) {
    return
  }
  try {
    // Relations, releases and the cycle need fields that older Linear servers may not know; then without them.
    const payload = await linear($, 'get_issue', { id: ticket, fields: ISSUE_FIELDS }).catch(() => linear($, 'get_issue', { id: ticket }))
    const issue = issueOf(payload)
    learnLinearIssues([issue])
    if ((await readProgress($)).ticket === ticket) {
      await learnWorkspace($, issue.url)
      await update($, issueAtom, () => issue)
      await update($, faultAtom, () => null)
      await refreshLatest($, issue)
    }
  } catch (error) {
    // The key can belong to both systems: a ticket Linear does not have is looked up in YouTrack.
    if (YOUTRACK_SERVERS.size > 0 && (await isMissingInLinear($, ticket)) && (await refreshYouTrackIssue($, ticket))) {
      return
    }
    await update($, faultAtom, () => messageOf(error))
  }
}

/** What the band and its preview read from a ticket. */
const ISSUE_FIELDS = ['id', 'title', 'description', 'status', 'statusType', 'priority', 'url', 'team', 'assignee', 'updatedAt', 'dueDate', 'slaHighRiskAt', 'slaBreachesAt', 'relations', 'releases', 'cycleId']

/** Sub-issues and blockers change without touching the ticket, so they are read again after this long. */
const LATEST_MS = 5 * 60_000
const DONE_TYPES = ['completed', 'canceled', 'duplicate']

/**
 * What the preview needs beyond the ticket: newest comment, sub-issues, which blockers are still open.
 * Read again when the ticket changed or the last read is older than LATEST_MS; a failure leaves it out.
 */
async function refreshLatest($: EngineInterface, issue: Issue): Promise<void> {
  const known = await read($, latestAtom)
  if (known !== null && known.of === issue.id && known.updatedAt === issue.updatedAt && issue.updatedAt !== '' && Date.now() - known.at < LATEST_MS) {
    return
  }
  try {
    const [comments, children, blockers, cycles] = await Promise.all([
      linear($, 'list_comments', { issueId: issue.id, limit: 20, orderBy: 'createdAt' }),
      linear($, 'list_issues', { parentId: issue.id, limit: 100 }).catch(() => null),
      Promise.all(issue.blockedBy.slice(0, 3).map(id => linear($, 'get_issue', { id }).then(issueOf).catch(() => null))),
      issue.cycleId === null || issue.release !== null || issue.team === '' ? null : linear($, 'list_cycles', { teamId: issue.team }).catch(() => null),
    ])
    const rows = children === null ? null : issuesOf(children)
    await update($, latestAtom, () => ({
      of: issue.id,
      updatedAt: issue.updatedAt,
      at: Date.now(),
      comment: commentsOf(comments)[0] ?? null,
      children: rows === null ? null : { done: rows.filter(row => DONE_TYPES.includes(row.statusType)).length, total: rows.length },
      // A blocker that could not be read counts as open: better one warning too many than a missed one.
      openBlockers: issue.blockedBy.slice(0, 3).filter((id, index) => blockers[index] === null || !DONE_TYPES.includes(blockers[index]!.statusType)),
      cycle: cycles === null || issue.cycleId === null ? null : cycleName(cycles, issue.cycleId, t().card.cycle),
    }))
  } catch {
    await update($, latestAtom, () => null)
  }
}

/** Background refresh; after the mod is unloaded it may fail silently. */
/** The checked-out commit and where it opens on its host; nothing outside a repository. Read-only Git calls. */
async function refreshCommit($: EngineInterface): Promise<void> {
  const sha = await run($, ['git', 'rev-parse', 'HEAD'])
  if (sha === undefined || !/^[0-9a-f]{7,64}$/i.test(sha)) {
    await update($, commitAtom, () => null)
    return
  }
  const remote = (await run($, ['git', 'remote', 'get-url', 'origin'])) ?? null
  await update($, commitAtom, () => commitOf(sha, remote))
}

/** Copied hash and when, so the copy button shows a check mark for a moment. */
let copied: { sha: string; at: number } | null = null
const COPIED_MS = 2000

/** Copies on the surface that was clicked: left out, the engine copies on the session's first surface. */
async function copySha($: EngineInterface, sha: string, surface: RenderSurface): Promise<void> {
  const done = await $.ui.copy({ text: sha, surface }).catch(() => ({ isCopied: false }))
  if (done.isCopied) {
    copied = { sha, at: Date.now() }
    await update($, beatAtom, count => count + 1)
    $.clock.after(COPIED_MS + 50, () => {
      void update($, beatAtom, count => count + 1).catch(() => undefined)
    })
  }
}

function later($: EngineInterface, hasPr = false): void {
  // The PR first: its title can name the ticket.
  void (hasPr ? refreshPr($) : Promise.resolve()).then(() => refreshIssue($)).catch(() => undefined)
  void refreshCommit($).catch(() => undefined)
  if (hasPr) {
    void refreshDeploy($).catch(() => undefined)
  }
}

async function setPanel($: EngineInterface, part: Partial<Panel>): Promise<void> {
  await update($, panelAtom, current => ({ ...current, ...part }))
}

async function loadPanel($: EngineInterface): Promise<void> {
  await setPanel($, { mode: 'issue', busy: t().panel.loadingTicket, error: null, info: null })
  await refreshIssue($)
  const { ticket } = await readProgress($)
  const issue = await read($, issueAtom)
  if (issue === null || issue.id !== ticket) {
    await setPanel($, { busy: null, error: (isYouTrackTicket(ticket) ? await read($, youtrackFaultAtom) : isJiraTicket(ticket) ? await read($, jiraFaultAtom) : await read($, faultAtom)) ?? t().panel.noData })
    return
  }
  try {
    const [comments, children, statuses] = await Promise.all([
      linear($, 'list_comments', { issueId: issue.id, limit: 20, orderBy: 'createdAt' }),
      linear($, 'list_issues', { parentId: issue.id, limit: 50 }),
      linear($, 'list_issue_statuses', { team: issue.team }),
    ])
    if ((await readProgress($)).ticket !== issue.id) {
      return
    }
    await setPanel($, {
      of: issue.id,
      comments: commentsOf(comments).slice(0, 5),
      children: issuesOf(children),
      statuses: statusesOf(statuses),
      busy: null,
    })
  } catch (error) {
    await setPanel($, { busy: null, error: messageOf(error) })
  }
}

const LINEAR_ROWS = 30
async function linearRows($: EngineInterface, query: string): Promise<{ rows: IssueRow[]; hasMore: boolean }> {
  const answers = (
    query === ''
      ? await Promise.all(['started', 'unstarted'].map(state => linear($, 'list_issues', { assignee: 'me', state, limit: LINEAR_ROWS })))
      : [await linear($, 'list_issues', { query, limit: LINEAR_ROWS })]
  )
  const found = answers.map(issuesOf)
  learnLinearIssues(found.flat())
  const url = answers.map(firstUrl).find(one => one !== '')
  if (url !== undefined) {
    await learnWorkspace($, url)
  }
  return { rows: found.flat(), hasMore: found.some(rows => rows.length >= LINEAR_ROWS) }
}

/** My open tickets, or those matching `query`, from every connected system. A failure only counts if none answers. */
async function fetchRows($: EngineInterface, query: string): Promise<{ rows: IssueRow[]; hasMore: boolean }> {
  const hasYouTrack = YOUTRACK_SERVERS.size > 0
  const hasJira = JIRA_SERVERS.size > 0
  const answers = await Promise.allSettled([
    ...(LINEAR_SERVERS.size > 0 || (!hasYouTrack && !hasJira) ? [linearRows($, query)] : []),
    ...(hasYouTrack ? [youtrackRows($, query === '' ? MY_ISSUES : query)] : []),
    ...(hasJira ? [jiraRows($, jiraSearch(query))] : []),
  ])
  const found = answers.flatMap(answer => (answer.status === 'fulfilled' ? [answer.value] : []))
  const failed = answers.find(answer => answer.status === 'rejected')
  if (found.length === 0 && failed !== undefined) {
    throw failed.reason
  }
  // The same number in both systems: Linear comes first in `found` and keeps it.
  const rows = [...new Map(found.flatMap(one => one.rows).reverse().map(row => [row.id, row])).values()].reverse()
  return { rows: sortRows(rows), hasMore: found.some(one => one.hasMore) }
}

async function loadRows($: EngineInterface, query: string): Promise<void> {
  await setPanel($, { mode: 'pick', query, busy: t().panel.loadingTickets, error: null, info: null })
  try {
    const { rows } = await fetchRows($, query)
    if ((await read($, panelAtom)).query === query) {
      await setPanel($, { rows, busy: null })
    }
  } catch (error) {
    await setPanel($, { busy: null, error: messageOf(error) })
  }
}

/** Fills the Issues pane. It has its own list and search, so an open ticket panel stays as it is. */
async function loadIssues($: EngineInterface, query: string): Promise<void> {
  await update($, issuesAtom, current => ({ ...current, query, busy: t().panel.loadingTickets, error: null }))
  const finish = (part: Partial<IssueList>): Promise<unknown> =>
    update($, issuesAtom, current => (current.query === query ? { ...current, ...part, busy: null } : current))
  try {
    await finish(await fetchRows($, query))
  } catch (error) {
    await finish({ error: messageOf(error) })
  }
}

/** Reads the Issues pane's list again without a loading line. A failure keeps the old list. */
async function refreshIssues($: EngineInterface): Promise<void> {
  const { query } = await read($, issuesAtom)
  try {
    const found = await fetchRows($, query)
    await update($, issuesAtom, current => (current.query === query ? { ...current, ...found } : current))
  } catch {
    // The next round tries again.
  }
}

const ISSUES_POLL_MS = 2 * 60_000
let isFollowing = false
/** Keeps the list beside the chat current for as long as it is open. */
function followIssues($: EngineInterface): void {
  if (isFollowing) {
    return
  }
  isFollowing = true
  $.clock.after(ISSUES_POLL_MS, () => {
    isFollowing = false
    void isIssuesOpen($).then(async isOpen => {
      if (isOpen) {
        await refreshIssues($)
        followIssues($)
      }
    }).catch(() => undefined)
  })
}

async function isIssuesOpen($: EngineInterface): Promise<boolean> {
  try {
    return (await $.ui.panes()).some(pane => pane.id === ISSUES)
  } catch {
    return false
  }
}

async function openIssues($: EngineInterface): Promise<void> {
  await $.ui.open({ id: ISSUES, title: t().issues.title })
  await loadIssues($, '')
  followIssues($)
}

/** Makes the ticket the active one and puts the request for it into the prompt. */
async function take($: EngineInterface, row: IssueRow): Promise<void> {
  await setTicket($, row.id)
  await toPrompt($, startPrompt(row))
  await refreshIssue($)
}

async function openPanel($: EngineInterface): Promise<void> {
  await $.ui.open({ id: PANE, title: t().panel.title })
  const { ticket } = await readProgress($)
  await (isLinearTicket(ticket) ? loadPanel($) : loadRows($, ''))
}

async function pick($: EngineInterface, id: string): Promise<void> {
  await setTicket($, id)
  if (isYouTrackTicket(id) || isJiraTicket(id)) {
    // The panel edits Linear tickets only; here the ticket becomes active and the list stays.
    await refreshIssue($)
    return
  }
  // A draft belongs to the ticket it was written for.
  await update($, panelAtom, current => ({ ...current, draft: '', draftNo: current.draftNo + 1 }))
  await loadPanel($)
}

/** Writes to ticket `id`. Comment and status count for the "Ticket" step, even without a tool call. */
async function write($: EngineInterface, id: string, tool: string, args: Record<string, unknown>, done: string, isNote: boolean): Promise<boolean> {
  if ((await read($, panelAtom)).busy !== null) {
    $.ui.toast(t().panel.busy)
    return false
  }
  await setPanel($, { busy: t().panel.saving, error: null, info: null })
  try {
    await linear($, tool, args)
  } catch (error) {
    await setPanel($, { busy: null, error: t().panel.notSaved(messageOf(error)) })
    return false
  }
  if (isNote) {
    await change($, current => {
      const marked = record(current, 'note', true, id)
      return { ...marked, ticket: current.ticket }
    })
  }
  if ((await readProgress($)).ticket === id) {
    await loadPanel($)
  }
  await setPanel($, { busy: null, info: done })
  return true
}

async function comment($: EngineInterface, id: string, text: string): Promise<void> {
  const body = text.trim()
  if (body === '') {
    return
  }
  const isSent = await write($, id, 'save_comment', { issueId: id, body }, t().panel.commented(id), true)
  await update($, panelAtom, current => ({ ...current, draft: isSent ? '' : text, draftNo: current.draftNo + 1 }))
}

/** How long the transcript keeps moving after a step. */
const BEAT_MS = 400
let isBeatDue = false
/** When the transcript scrolls, the app closes open cards. Redrawn after every step, the card under the pointer opens again. */
function beat($: EngineInterface): void {
  if (isBeatDue) {
    return
  }
  isBeatDue = true
  try {
    $.clock.after(BEAT_MS, () => {
      isBeatDue = false
      void update($, beatAtom, count => count + 1).catch(() => undefined)
    })
  } catch {
    isBeatDue = false
  }
}

/**
 * The app numbers boxes with `key` in sequence and, after a redraw, reopens every card whose number was open,
 * even one that was about to close: that one would then get stuck. So every second render starts with a block
 * of empty boxes, more than the band has boxes with `key`. No old number matches, and only the card under the pointer stays open.
 */
const SHIFT = Array.from({ length: 32 }, (_, index) => `shift-${index}`)
let drawings = 0

async function toPrompt($: EngineInterface, text: string): Promise<void> {
  const box = await $.prompt.read()
  await $.prompt.fill(box.text.trim() === '' ? { text, mode: 'replace' } : { text: `\n${text}`, mode: 'append' })
}

function stdoutOf(ran: unknown): string {
  const result = (ran as { result?: { stdout?: unknown } }).result
  return typeof result?.stdout === 'string' ? result.stdout : ''
}

function summary(current: Progress, parts: Parts): string {
  const say = t()
  const view = viewOf(current, parts)
  const steps = view.steps.map(step => `${glyph(step).text} ${step.label} ${say.steps.state[step.state]}`)
  const tickets = current.tickets.length > 0 ? current.tickets.join(', ') : say.command.noTicket
  return (
    `${tickets}. ${view.action.text || say.command.noChange}. ${steps.join(', ')} (${say.command.changes(current.edits)}). ` + say.command.legend + (takenCommands.length === 0 ? '' : ` ${say.command.taken(takenCommands.join(', '))}`)
  )
}

// ---------- What the band shows ----------

/** Everything the band and the overview draw from, read once per drawing. */
async function situationOf($: EngineInterface) {
  const current = await readProgress($)
  const live = await read($, liveAtom)
  const deploy = await read($, deployAtom)
  const hasLive = live.badges.length > 0 || live.next !== null || (deploy !== null && deploy.state !== 'pass')
  const parts = await partsOf($)
  const view: View = viewOf(current, parts)
  const loaded = await read($, issueAtom)
  const issue = loaded !== null && loaded.id === current.ticket ? loaded : null
  const latest = await read($, latestAtom)
  const commit = await read($, commitAtom)
  const pr = current.pr
  const url = current.ticket === null ? undefined : ticketUrl(current.ticket, pr?.repo?.split('/')[0] ?? null)

  // A problem comes first, then Claude's suggestion, then the next shipping step.
  const isOpenIssue = issue !== null && !['completed', 'canceled', 'duplicate'].includes(issue.statusType)
  const automatic =
    view.action.text !== ''
      ? { label: view.action.text, prompt: view.action.prompt, tone: view.action.tone }
      : view.isIdle && isOpenIssue
        ? { label: issue.statusType === 'started' ? t().action.resume : t().action.start, prompt: startPrompt(issue), tone: 'neutral' as const }
        : null
  const active = activeOf(view, live.running)
  const last = await read($, lastAtom)
  const broken = brokenOf(last)
  // After an early stop work continues; after a failure the fix comes first.
  const resume =
    last !== null && last.kind === null
      ? { label: t().action.resume, prompt: t().prompt.resume, tone: 'neutral' as const }
      : broken !== null
        ? { label: t().action.fix, prompt: t().prompt.broken(wordsOf(broken).failed), tone: 'danger' as const }
        : null
  const action = active !== null ? { label: ACTS[active].mode === 'wait' ? wordsOf(active).running : t().action.now(wordsOf(active).running), prompt: '', tone: 'accent' as const } : resume !== null ? resume : live.next !== null && automatic?.tone !== 'danger' ? { ...live.next, tone: 'neutral' as const } : automatic
  return { current, live, deploy, hasLive, parts, view, issue, latest, commit, pr, url, active, last, resume, action }
}
type Situation = Awaited<ReturnType<typeof situationOf>>

/** Now and next, and every badge with the card that explains it. */
function marksOf({ current, live, deploy, view, issue, pr, active, last, resume, action }: Situation) {
  // Only what does not come from the steps needs its own text here.
  const isSuggested = active === null && action !== null && (resume !== null || action.label === live.next?.label || view.action.text === '')
  const flow = flowOf(view, current, active, isSuggested ? action.label : null, last)
  const plan = planBadge(live.plan)
  const tasks: Mark[] = plan === null ? [] : [{ one: plan, card: planCard(live.plan) }]
  const isPrOpen = pr !== null && pr.state !== 'merged' && pr.state !== 'closed'
  // Red CI already explains the block, so the PR counts as open.
  const prState = pr !== null && pr.checks === 'fail' && pr.state === 'blocked' ? 'open' : (pr?.state ?? null)
  const git: Mark[] = [
    ...(pr === null || prState === null ? [] : [{ one: prPill(prState, pr.number, isPrOpen ? pr.checks : null), card: prCard(pr, prState) }]),
    ...(pr === null || !isPrOpen || (pr.threads ?? 0) === 0 ? [] : [{ one: pillSvg(THREADS_PATH, String(pr.threads), TONE_FILL.warning, t().pr.threads(pr.threads ?? 0)), card: threadsCard(pr, pr.threads ?? 0) }]),
    ...(view.branchHint === null ? [] : [{ one: branchPill(view.branchHint), card: branchCard(view.branchHint, current.ticket) }]),
  ]
  // A deployment belongs to the state of the code and therefore sits on the left with PR and CI.
  // What the band reads itself takes precedence over Claude's report.
  const deploys: Mark[] = deploy !== null ? [{ one: deployBadge(deploy), card: deployCard(deploy) }] : live.badges.filter(badge => badge.icon === 'deploy').map(badge => ({ one: deployPill(badge), card: badgeCard(badge) }))
  const own: Mark[] = [...live.badges.filter(badge => badge.icon !== 'deploy').map(badge => ({ one: badgeSvg(badge), card: badgeCard(badge) })), ...(issue === null ? tasks : [])]
  // With a ticket the tasks belong next to its status, so they are not among Claude's badges.
  return { flow, git, deploys, own, tasks: issue === null ? [] : tasks }
}

/** Svg where it draws something. The terminal has the element as well, but shows an empty box. */
function pictureOf(ui: object, surface: RenderSurface): ElementTable<'desktop'>['Svg'] | null {
  return surface !== 'terminal' && 'Svg' in ui ? (ui as Pick<ElementTable<'desktop'>, 'Svg'>).Svg : null
}

// ---------- Hooks ----------

export const register: Register = (on, options) => {
  const setup = configure(options)
  hasTeams = setup.hasTeams
  hasJournal = setup.hasJournal
  ticketMode = options.tickets === 'on' || options.tickets === 'off' ? options.tickets : setup.hasTickets ? 'on' : 'auto'
  hasDeployments = options.deployments !== false
  setLanguage(languageFrom(options.language, []))

  on('session.start', async ($, e, next) => {
    setLanguage(languageFrom(options.language, [await $.settings.read({ key: 'language' }).catch(() => undefined)]))
    const known = await remembered($)
    setWorkspace(known.workspace)
    if (!hasTeams) {
      known.teams?.forEach(key => LINEAR_TEAMS.add(key))
    }
    takenCommands = []
    for (const [name, description] of [['shipline', t().command.toggle], ['ticket', t().command.ticket]] as const) {
      // Another plugin may have the name already; the band works without the command.
      await $.command.register({ name, description }).catch(() => takenCommands.push(`/${name}`))
    }
    await $.tool.register(BAND_SPEC).catch(() => undefined)
    await setBranch($)
    later($, true)
    connect($, CONNECT_MS)
    return next(e)
  })

  on('command.run', { command: 'shipline' }, async ($, e) => {
    if (/^icons?$/i.test((e.args ?? '').trim())) {
      await $.ui.open({ id: LEGEND, title: t().legend.title })
      return { text: t().command.legendOpened }
    }
    if ((e.args ?? '').trim() !== '') {
      // Otherwise a typo would hide the band.
      return { text: t().command.unknown }
    }
    const isHidden = await read($, hidden)
    await update($, hidden, () => !isHidden)
    return {
      text: `${summary(await readProgress($), await partsOf($))}. ${t().command.state(isHidden, lastLayout, (await read($, faultAtom)) ?? (await read($, serverAtom)) ?? '', YOUTRACK_SERVERS.size === 0 ? null : ((await read($, youtrackFaultAtom)) ?? ''), JIRA_SERVERS.size === 0 ? null : ((await read($, jiraFaultAtom)) ?? ''))}`,
    }
  })

  on('command.run', { command: 'ticket' }, async ($, e) => {
    const named = ticketIn(e.args, true)
    if (named !== undefined) {
      await setTicket($, named)
    }
    await openPanel($)
    return { text: t().command.panelOpened }
  })

  // A ticket named in the prompt becomes the active ticket of the session.
  on('prompt.submit', async ($, e, next) => {
    const named = ticketIn(e.text)
    unmatched = named === undefined ? e.text : ''
    if (named !== undefined) {
      await setTicket($, named)
    }
    // Claude's badges last until the user's next message; notifications from background runs do not clear them.
    const kind = e.origin?.kind
    if (kind === undefined || kind === 'composer' || kind === 'bridge' || kind === 'sdk' || kind === 'unclassified') {
      await update($, liveAtom, current => ({
        ...current,
        badges: [],
        next: null,
        // A completed plan belongs to the previous request.
        plan: current.plan.every(item => item.state === 'done') ? [] : current.plan,
      }))
      await update($, lastAtom, current => (current !== null && current.kind === null ? null : current))
    }
    later($, true)
    if (LINEAR_SERVERS.size === 0 || (!hasTeams && !areTeamsKnown) || (YOUTRACK_SERVERS.size > 0 && !areProjectsKnown) || (JIRA_SERVERS.size > 0 && !isJiraKnown)) {
      // Connectors often connect only after startup.
      connect($)
    }
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if ((e.tool as string) === BAND_TOOL) {
      const shown = liveFrom(e as unknown as Record<string, unknown>)
      await update($, liveAtom, current => ({ ...current, ...shown }))
      return { result: shown.badges.length === 0 && shown.next === null ? t().command.cleared : t().command.updated } as never
    }
    const isMain = e.agentId === undefined
    const acts = isMain ? actsOf(e.tool, e) : []
    const started = acts[0]
    // Many short calls of the same kind write only once. Any other call replaces a standing display.
    if (isMain && (await read($, liveAtom)).running !== (started ?? null)) {
      await update($, liveAtom, current => ({ ...current, running: started ?? null })).catch(() => undefined)
    }
    const shell = e.tool === 'Bash' || e.tool === 'PowerShell' ? e.command : ''
    const isDeploy = hasDeployments && shell !== '' && startsDeploy(shell)
    const isBackground = 'run_in_background' in e && e.run_in_background === true
    if (isDeploy) {
      // A background run returns immediately and says nothing about its end: there only the platform counts.
      ownDeploy = isBackground ? null : await $.clock.now().then(at => ({ source: t().deploy.own, state: 'pending' as const, at, doneAt: null })).catch(() => null)
      if (ownDeploy !== null) {
        const started = ownDeploy
        await update($, deployAtom, () => started).catch(() => undefined)
      }
    }
    const ran = await next(e)
    if (isMain) {
      beat($)
    }
    try {
      if (isDeploy && ran.deny !== undefined) {
        ownDeploy = null
        await update($, deployAtom, () => null)
      } else if (isDeploy) {
        const doneAt = await $.clock.now()
        if (ownDeploy !== null) {
          ownDeploy = { ...ownDeploy, state: ran.isError === true ? 'fail' : 'pending', doneAt }
        }
        await watchDeploy($, WATCH_DEPLOY_MS)
      } else if (ran.deny === undefined && ran.isError !== true && (kindsOf(e.tool, e).includes('push') || /\bgh\s+pr\s+merge\b/.test(shell))) {
        await watchDeploy($, WATCH_PUSH_MS)
      }
    } catch {
      // No clock, no deployment display; the call itself is not affected.
    }
    try {
      if (started !== undefined) {
        const { mode } = ACTS[started]
        if (mode !== 'hold' && mode !== 'quiet') {
          await update($, liveAtom, current => (current.running === started ? { ...current, running: null } : current))
        }
        const isFailed = ran.isError === true
        const settled = settledOf(acts, isFailed || ran.deny !== undefined)
        let shown: Last | null = null
        if (mode === 'edit') {
          shown = ran.deny === undefined && !isFailed ? { kind: started, outcome: 'active' } : null
        } else if (settled !== undefined && ran.deny !== undefined) {
          shown = { kind: settled, outcome: 'blocked' }
        } else if (settled !== undefined && !isBackground) {
          // A background run is not finished when it returns and says nothing about its end.
          shown = { kind: settled, outcome: isFailed ? 'failed' : 'done' }
        }
        if (shown !== null) {
          const result = shown
          await update($, lastAtom, () => result)
        }
      }
      if (isMain && ran.deny === undefined && (e.tool as string) === 'mcp__ccd_turn__update_plan') {
        await update($, liveAtom, current => ({ ...current, plan: planAfter(current.plan, e as unknown as Record<string, unknown>) }))
      }
      if (isMain && ran.deny === undefined && (e.tool as string) === 'mcp__ccd_turn__wrap_up') {
        await update($, liveAtom, current => ({ ...current, plan: [] }))
      }
      const isTicketCall = isTicketTool(e.tool)
      const named = isTicketCall ? ticketInInput(e) : undefined
      const command = e.tool === 'Bash' || e.tool === 'PowerShell' ? e.command : ''
      const ghIssue = command === '' ? undefined : ghIssueIn(command)
      const isCreate = isLinear(e.tool) && e.tool.endsWith('__save_issue') && !('id' in e)
      // A newly created ticket is not a comment on the active one.
      // A test in the background has not passed yet either when the call returns.
      const kinds = isCreate ? [] : kindsOf(e.tool, e).filter(kind => !isBackground || kind !== 'check')
      const isWrite = kinds.includes('note')
      const team = isLinear(e.tool) && ran.deny === undefined && ran.isError !== true ? named?.split('-')[0] : undefined
      if (team !== undefined) {
        // A team that Linear knows but the list does not yet.
        LINEAR_TEAMS.add(team)
      }
      const ticketFromTool = isCreate && ran.deny === undefined ? createdIn(ran.result) : named
      // Calls stopped by a guardrail did not happen.
      if (ran.deny === undefined) {
        const ok = ran.isError !== true
        const pr = command !== '' && touchesPr(command) ? prIn(stdoutOf(ran)) : undefined
        await change($, current => {
          let updated = current
          // Looking up and creating do not switch the active ticket, they only set the first one.
          if (ticketFromTool !== undefined && (isWrite || current.ticket === null)) {
            updated = addTicket(updated, ticketFromTool)
          }
          updated = kinds.reduce(
            (sum, kind) => record(sum, kind, ok, kind === 'note' ? (ghIssue ?? ticketFromTool) : undefined),
            updated,
          )
          // Someone else's PR that Claude only looks at does not replace the session's own.
          if (pr !== undefined && (updated.pr === null || (updated.pr.url !== pr.url && kinds.includes('push')))) {
            updated = { ...updated, pr }
          }
          return updated
        })
      }
      if (ran.deny === undefined && ran.isError !== true && acts.includes('merge')) {
        // The band should say so right away, not only after the answer.
        later($, true)
      }
      if (SWITCH.test(command)) {
        await setBranch($)
        later($, true)
      }
      if (ran.deny === undefined && (isWrite || isCreate || (isTicketCall && (await read($, issueAtom)) === null))) {
        later($)
      }
    } catch {
      // The band is a convenience: an error here must never disturb the tool call.
    }
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    await update($, liveAtom, current => ({ ...current, running: null }))
    const { reason } = e
    if (reason !== 'answer' && (e as { agentId?: string }).agentId === undefined) {
      await update($, lastAtom, () => ({ kind: null, outcome: reason }))
    }
    later($, true)
    beat($)
    void isIssuesOpen($).then(isOpen => (isOpen ? refreshIssues($) : undefined)).catch(() => undefined)
    return done
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const known = await situationOf($)
    const { current, live, deploy, hasLive, parts, view, issue, latest, commit, pr, url, active, last, action } = known
    const isQuiet = e.props.hasSurvey || (await read($, hidden)) || (view.isIdle && current.ticket === null && current.pr === null && !hasLive && e.surface !== 'vscode')
    // In VS Code the band is there from the start: its buttons are the way to the tickets.
    if (isQuiet) {
      return next(e)
    }
    const ui = $.ui.resolve(e)
    const { Box, Text, Button, Link } = ui
    const actionText = action === null ? null : <Text bold color={TONE[action.tone]}>{action.label}</Text>
    const actionNode =
      action === null ? null : action.prompt === '' ? (
        actionText
      ) : (
        <Button key="insert" plain onPress={() => toPrompt($, action.prompt)}>
          {actionText}
        </Button>
      )

    if (e.surface === 'desktop' && 'Svg' in ui) {
      const { Svg } = ui
      await read($, beatAtom)
      drawings += 1
      const isShifted = drawings % 2 === 0
      // Without isInteractive a plain image: it shows no default tooltip and does not hide the pointer from the card.
      const draw = (one: Drawn, key: string, height: number): RenderChildren => <Svg key={key} source={themed(one.source)} alt={one.alt} width={one.width} height={height} />
      // The app lifts this box as a card above the band, places it over the anchor and supplies background, shadow and border.
      const floating = (children: RenderChildren): RenderChildren => (
        <Box position="absolute" bottom={2} left={0} display="none" hover={{ display: 'flex' }} flexDirection="column">
          {children}
        </Box>
      )
      // Fixed grid of all cards: 24 px icon column, next to it text at 264 px, rows of 20 px.
      // Spacing per level, the rhythm of the ticket preview: 6 px heading to text and between list items, 25 px between
      // sections with a line in the middle (SHIP-28).
      const row = (icon: string, alt: string, children: RenderChildren): RenderChildren => (
        <Box flexDirection="row" alignItems="flex-start">
          <Box flexShrink={0}>
            <Svg source={themed(icon)} alt={alt} width={24} height={20} />
          </Box>
          <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0} rowGap={0.6}>
            {children}
          </Box>
        </Box>
      )
      const planList = (items: Card['plan']): RenderChildren => {
        const { rows, before, after } = planRows(items ?? [])
        return (
          <Box flexDirection="column" rowGap={0.6}>
            {[
          before === 0 ? null : row(PLAN_ICON.done, t().card.item.done, <Text dimColor>{t().card.more(before)}</Text>),
          ...rows.map(item =>
            row(PLAN_ICON[item.state], t().card.item[item.state], <Text bold={item.state === 'active'} dimColor={item.state !== 'active'}>{item.text}</Text>),
          ),
          after === 0 ? null : row(PLAN_ICON.pending, t().card.item.pending, <Text dimColor>{t().card.more(after)}</Text>),
            ]}
          </Box>
        )
      }
      // Ticket preview in the compact style of Linear: groups 16 px apart, small type for everything
      // that is not the title, every gap inside a group and between chips 6 px. Its own grid, checked by dev/raster. No key on these
      // boxes: the app counts keyed boxes to reopen cards after a redraw (see SHIFT).
      // A logo that opens its page. Pointed at, the logo gives its place to an arrow, so the place says where at rest
      // and that a click opens it while pointed at; logo and arrow sit on a quiet rounded fill like the ticket area in
      // the band, and padding and negative margin of the same size keep the layout as it is.
      // The app can only reveal on hover, not hide: in a 16 px clip the arrow is revealed above the logo and pushes it
      // out below. Nothing else moves.
      // The app allows no Svg inside a Link, so the link lies over the place as transparent figure spaces, drawn last so
      // it is on top. The app underlines a link on hover, but not what is drawn as an inline block in it: wrap "clip"
      // makes the Text one, so only the area lights.
      const iconLink = (icon: string, href: string, alt: string, scope: string): RenderChildren => (
        <Box flexDirection="row" alignItems="center" {...BADGE_FRAME} paddingX={4 / 7.5} marginX={-4 / 7.5} hover={{ scope, backgroundColor: HOVER_FILL }}>
          <Box width={16 / 7.5} height={tall(16)} overflow="hidden" flexDirection="column">
            <Box display="none" flexShrink={0} hover={{ display: 'flex', scope }}>
              <Svg source={themed(OPEN_ARROW)} alt="" width={16} height={16} />
            </Box>
            <Box flexShrink={0}>
              <Svg source={themed(icon)} alt={alt} width={16} height={16} />
            </Box>
          </Box>
          <Box marginLeft={-16 / 7.5} width={16 / 7.5} height={tall(16)} overflow="hidden">
            <Link href={href}>
              <Text size="caption" wrap="clip" color={CLEAR}>
                {'\u2007\u2007\u2007\u2007'}
              </Text>
            </Link>
          </Box>
        </Box>
      )
      /** Divider of every card; `around` is the room above and below it, in app lines (10 px). */
      const divider = (around = 0): RenderChildren => <Box height={tall(1)} marginX={-CARD_PAD_X} marginY={around} backgroundColor={LINE_FILL} />
      // Inline code in the monospaced face on a quiet fill, at the size of the text around it; thin spaces keep the
      // fill off the letters.
      const runs = (text: string): RenderChildren =>
        codeRuns(text).map((run, index) =>
          run.code ? (
            <Text key={`code-${index}`} mono backgroundColor={CODE_FILL}>
              {`\u2009${run.text}\u2009`}
            </Text>
          ) : (
            run.text
          ),
        )
      const previewBody = (p: Preview): RenderChildren => (
        // Rhythm: head, title and chips 12 px apart; description, comment and footer 16 px (a little more, they
        // are another kind of content); a fine line above comment and footer, 12 px down to what it opens.
        <Box flexDirection="column" {...PREVIEW_WIDTH} rowGap={1.2}>
          <Box flexDirection="row" alignItems="center" justifyContent="space-between" columnGap={2}>
            <Box flexDirection="row" alignItems="center" columnGap={GAP_6PX}>
              {/* No isInteractive for a tooltip: an interactive Svg takes the pointer from the card and can close it. */}
              {p.head.priority === '' ? null : <Svg source={themed(p.head.priority)} alt={titleOf(p.head.priority)} width={16} height={16} />}
              <Text size="footnote" weight="medium">{p.head.id}</Text>
            </Box>
            <Svg source={themed(p.head.status.source)} alt={p.head.status.alt} width={p.head.status.width} height={17} />
          </Box>
          <Text size="heading" weight="semibold">{p.title}</Text>
          <Box flexDirection="row" flexWrap="wrap" columnGap={GAP_6PX} rowGap={0.6}>
            {p.chips.map((chip, index) => <Svg key={`chip-${index}`} source={themed(chip.source)} alt={chip.alt} width={chip.width} height={CHIP_HEIGHT} />)}
          </Box>
          {p.description === '' ? null : (
            <Box marginTop={0.4}>
              <Text size="body" dimColor>{runs(p.description)}</Text>
            </Box>
          )}
          {p.comment === null ? null : (
            <Box flexDirection="column" rowGap={1.2} marginTop={0.4}>
              {divider()}
              <Box flexDirection="column" rowGap={0.6}>
                <Box flexDirection="row" alignItems="center" columnGap={GAP_6PX}>
                  <Svg source={p.comment.avatar} alt="" width={16} height={16} />
                  <Text size="footnote" weight="semibold">{p.comment.author}</Text>
                  <Text size="footnote" dimColor>{p.comment.when}</Text>
                </Box>
                <Text size="body" dimColor>{runs(p.comment.text)}</Text>
              </Box>
            </Box>
          )}
          {commit === null && p.url === '' ? null : (
            <Box flexDirection="column" rowGap={1.2} marginTop={0.4}>
              {divider()}
              <Box flexDirection="row" alignItems="center" justifyContent="space-between" columnGap={2}>
                {/* The commit on the left; pointing at it shows the copy button right next to the hash. */}
                <Box flexDirection="row" alignItems="center" columnGap={GAP_6PX} hover={{ scope: COMMIT_SCOPE }}>
                  {commit === null ? null : <Svg source={themed(COMMIT_ICON)} alt="Commit" width={16} height={16} />}
                  {commit === null ? null : <Text size="footnote" dimColor>{commit.short}</Text>}
                  {/* In the app the hidden button keeps its height (about 40 px): a 16 px clip keeps the row at 16. */}
                  {commit === null ? null : (
                    <Box height={tall(16)} overflow="hidden" flexDirection="column" justifyContent="center">
                      <Box display="none" hover={{ display: 'flex', scope: COMMIT_SCOPE }}>
                        <Button key="copy-sha" label={t().card.copyHash} plain onPress={press => copySha($, commit.sha, press.surface)}>
                          <Svg source={themed(copied !== null && copied.sha === commit.sha && Date.now() - copied.at < COPIED_MS ? COPIED_ICON : COPY_ICON)} alt={t().card.copyHash} width={16} height={16} />
                        </Button>
                      </Box>
                    </Box>
                  )}
                </Box>
                {/* Where it opens on the right: the host of the commit, then the ticket in Linear. */}
                <Box flexDirection="row" alignItems="center" columnGap={GAP_12PX}>
                  {commit === null || commit.url === null || commit.host === null ? null : iconLink(hostIcon(commit.host), commit.url, t().card.openOn(commit.host), 'shipline-host')}
                  {p.url === '' ? null : iconLink(p.host === 'Linear' ? LINEAR_ICON : REPO_ICON, p.url, t().card.openOn(p.host), 'shipline-linear')}
                </Box>
              </Box>
            </Box>
          )}
        </Box>
      )
      const cardBody = (card: Card): RenderChildren => {
        const parts = [
          ...card.sections.map(part =>
            row(part.icon, '', [
              <Box flexDirection="row" justifyContent="space-between" columnGap={2}>
                <Text bold>{part.title}</Text>
                <Box flexShrink={0}>
                  <Text dimColor>{part.tag}</Text>
                </Box>
              </Box>,
              part.text === undefined ? null : <Text dimColor>{part.text}</Text>,
            ]),
          ),
          card.plan === undefined ? null : planList(card.plan),
          card.click === undefined ? null : row(CLICK_ICON, t().card.click, [<Text>{card.click.text}</Text>, card.click.detail === undefined ? null : <Text dimColor>{card.click.detail}</Text>]),
          card.link === undefined ? null : row(LINK_ICON, '', <Link href={card.link.href}><Text>{card.link.label}</Text></Link>),
        ].filter(part => part !== null)
        return (
          <Box flexDirection="column" width={CARD_WIDTH / 7.5}>
            {parts.flatMap((part, index) => (index === 0 ? [part] : [divider(1.2), part]))}
          </Box>
        )
      }
      // A badge is 22 px high, the band's line 20 px: its anchor gives 1 px back above and below, so the band stays
      // 40 px high whether a badge shows or not (SHIP-30).
      const withCard = (key: string, anchor: RenderChildren, body: RenderChildren, height = 20): RenderChildren => (
        <Box key={`${key}-card`} flexDirection="row" alignItems="center" flexShrink={0} {...REACH} marginY={REACH.marginY - (height - 20) / 20}>
          {anchor}
          {floating(body)}
        </Box>
      )
      const small = (source: string, alt: string): Drawn => ({ source, alt, width: 16 })

      const { flow, git, deploys, own } = marksOf(known)
      const now = flow.now === null ? null : flowBadge(flow.now, 'now')
      const following = flow.next === null ? null : flowBadge(flow.next, 'next')
      const joined = flow.now !== null && flow.next !== null ? joinedStep(flow.now, flow.next) : null
      // The Git state sits on the left with the icons so it does not move with the title length.
      const lead = [...git, ...deploys]
      const badges = own
      const prTitle = pr?.title ?? ''
      const title = issue?.title ?? (current.ticket === null ? prTitle || (parts.tickets ? t().band.chooseTicket : '') : isLinearTicket(current.ticket) ? t().band.details : '')
      const priority = issue === null ? '' : priorityIcon(issue.priority)
      const status = issue === null ? null : planBadge(live.plan, issue)
      const step = joined ?? following ?? now
      const fit = fitDesktop(e.props.bodyColumns, {
        status: status === null ? 16 : 16 + 8 + status.width,
        id: current.ticket?.length ?? 0,
        title: title.length,
        badges: badges.map(badge => badge.one.width),
        hasPriority: priority !== '',
        steps: step === null ? 0 : step.width + 8,
        nextStep: (following ?? now)?.width ?? 0,
        lead: lead.reduce((sum, badge) => sum + badge.one.width + 8, 0),
        ...(status === null ? {} : { tasks: status.width + 8 }),
      })
      const shownStep = fit.steps === 'both' ? step : fit.steps === 'next' ? (following ?? now) : null
      lastLayout = `${e.surface}, ${e.props.bodyColumns} columns, title ${fit.title}, badges ${fit.badges}/${badges.length}`
      const id = current.ticket === null ? null : <Text bold>{current.ticket}</Text>
      // With a loaded ticket, priority, number and status are one hover area with the ticket preview.
      const ticketGroup =
        issue === null || current.ticket === null || id === null
          ? null
          : withCard(
              'ticket',
              // One hover area for priority, number and status: it lights as a whole and opens the preview.
              <Box key="ticket-row" flexDirection="row" alignItems="center" columnGap={1} {...BADGE_FRAME} paddingX={0.4} marginX={-0.4} hover={{ backgroundColor: HOVER_FILL }}>
                {fit.hasPriority ? draw(small(priority, `${t().card.priority}: ${t().card.priorities[issue.priority] ?? ''}`), 'priority-icon', 16) : null}
                {url === undefined ? id : <Link href={url}>{id}</Link>}
                {/* The icon always keeps its size; the steps only appear next to it when there are any. */}
                {draw(small(statusIcon(issue), `${t().card.status}: ${issue.status}`), 'status-icon', 16)}
              </Box>,
              previewBody(ticketPreview(issue, latest, Date.now())),
            )
      const leadItems = [
        ticketGroup,
        issue !== null || (current.ticket === null && (pr !== null || !parts.tickets))
          ? null
          : withCard('ticket-icon', draw(small(TICKET_ICON(current.ticket === null && !view.isIdle ? DOT.warning : DOT.muted), t().card.ticket), 'ticket-icon', 16), cardBody(noTicketCard(current.ticket))),
        issue !== null || id === null || current.ticket === null
          ? null
          : withCard('ticket-id', url === undefined ? id : <Link href={url}>{id}</Link>, cardBody(ticketCard(current.ticket, null, url !== undefined))),
        status === null || !fit.hasTasks ? null : withCard('status', draw(status, 'status', BADGE_HEIGHT), cardBody(planCard(live.plan)), BADGE_HEIGHT),
        ...lead.map((badge, index) => withCard(`lead-${index}`, draw(badge.one, `lead-${index}`, BADGE_HEIGHT), cardBody(badge.card), BADGE_HEIGHT)),
      ].filter(item => item !== null)
      const hasLead = leadItems.length > 0
      const stepBody = cardBody(stepCard(flow, action?.prompt ?? ''))
      const shownTitle = fit.title === 0 || title === '' ? null : cut(title, fit.title)
      // Only a button with plain text fades its hover fill in smoothly. It is taller and rounder than the badges,
      // so the box around it clips it to the badge shape (BADGE_FRAME).
      const titleNode =
        shownTitle === null ? null : current.ticket === null && pr !== null && prTitle !== '' ? (
          <Box key="title" flexDirection="row" paddingLeft={hasLead ? 1 : 0} paddingRight={1} flexShrink={0}>
            {withCard('title-link', <Link href={pr.url}><Text bold>{shownTitle}</Text></Link>, cardBody(prTitleCard(pr.number, prTitle, pr.state)))}
          </Box>
        ) : (
          <Box key="title" flexDirection="row" alignItems="center" flexShrink={0}>
            {/* Four px of space so the hover fill does not touch icon and badges. A full column would be too much. */}
            {hasLead ? <Svg key="title-start" source={TITLE_SPACER} alt="" width={4} height={1} /> : null}
            {(() => {
              const titleAnchor = (
                <Box overflow="hidden" flexShrink={0} {...BADGE_FRAME} paddingX={HALF_PX.x}>
                  <Box overflow="hidden">
                    <Box marginX={-0.4}>
                      <Button key="ticket-open" label={shownTitle} plain onPress={() => openPanel($)}>
                        <Text bold wrap="truncate">{shownTitle}</Text>
                      </Button>
                    </Box>
                  </Box>
                </Box>
              )
              // The preview opens on priority, number and status only. A second copy on the title faded in while the
              // first faded out, so a quick move showed it twice. The app reveals a card only through its own anchor,
              // so a hover group shared by both shows no card at all.
              if (ticketGroup !== null) {
                return (
                  <Box key="title-anchor" flexDirection="row" alignItems="center" flexShrink={0} {...REACH}>
                    {titleAnchor}
                  </Box>
                )
              }
              return withCard('title', titleAnchor, issue !== null ? previewBody(ticketPreview(issue, latest, Date.now())) : cardBody(titleCard(current.ticket, null)))
            })()}
            <Svg key="title-end" source={TITLE_SPACER} alt="" width={4} height={1} />
          </Box>
        )

      return (
        // The outermost box sets the height of the band: no REACH here, and no overflow that would clip the stretched anchors.
        <Box flexDirection="row" flexWrap="nowrap" alignItems="center" width="100%">
          {isShifted ? <Box display="none">{SHIFT.map(key => <Box key={key} />)}</Box> : null}
          {!hasLead && titleNode === null ? null : (
            // The clip reaches 4 px into the band's padding on the left, so the hover fill of the ticket area keeps its
            // rounded left edge; padding of the same size keeps the content where it is.
            <Box key="ticket" flexDirection="row" alignItems="center" flexShrink={1} minWidth={0} overflow="hidden" {...REACH} paddingLeft={4 / 7.5} marginLeft={-4 / 7.5}>
              {hasLead ? (
                <Box key="lead" flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
                  {leadItems}
                </Box>
              ) : null}
              {titleNode}
            </Box>
          )}
          {fit.badges === 0 ? null : (
            <Box key="badges" flexDirection="row" alignItems="center" columnGap={1} flexShrink={0} paddingLeft={hasLead && titleNode === null ? 1 : 0}>
              {badges.slice(0, fit.badges).map((badge, index) => withCard(`badge-${index}`, draw(badge.one, `badge-${index}`, BADGE_HEIGHT), cardBody(badge.card), BADGE_HEIGHT))}
            </Box>
          )}
          <Box key="spacer" flexGrow={1} minWidth={2} />
          {shownStep === null ? null : (
            <Box key="flow" flexDirection="column" alignItems="flex-end" flexShrink={0}>
              {/* The next step is the button itself: a click puts the request into the prompt. */}
              {flow.next !== null && action !== null && action.prompt !== '' ? (
                [
                  // One px higher keeps the button in line with the other badges.
                  <Svg key="insert-line" source={LINE_SPACER} alt="" width={1} height={1} />,
                  withCard(
                    'insert',
                    <Box overflow="hidden" flexShrink={0} {...BADGE_FRAME} paddingX={HALF_PX.x} paddingY={HALF_PX.y}>
                      <Svg source={themed(pressable(shownStep).source)} alt="" width={shownStep.width} height={PRESS_HEIGHT} />
                      {/* The button lies transparent over the badge, filled with spaces across the full width. That way its fill fades in smoothly. */}
                      <Box position="absolute" top={0} left={0}>
                        <Button key="insert" label={shownStep.alt} plain onPress={() => toPrompt($, action.prompt)}>
                          <Text color={CLEAR} wrap="truncate">{'\u00a0'.repeat(Math.ceil(shownStep.width / 3) + 1)}</Text>
                        </Button>
                      </Box>
                    </Box>,
                    stepBody,
                  ),
                ]
              ) : (
                withCard('flow-step', draw(shownStep, 'flow-step', BADGE_HEIGHT), stepBody, BADGE_HEIGHT)
              )}
            </Box>
          )}
        </Box>
      )
    }

    if (e.surface === 'vscode' && 'Svg' in ui) {
      const { flow, git, deploys, own, tasks } = marksOf(known)
      const prTitle = current.ticket === null ? (pr?.title ?? '') : ''
      lastLayout = `${e.surface}, ${e.props.bodyColumns} columns`
      return drawBand(
        ui,
        {
          ticket: current.ticket,
          url,
          issue,
          ticketIcon: issue !== null || (current.ticket === null && (pr !== null || !parts.tickets)) ? null : { source: TICKET_ICON(current.ticket === null && !view.isIdle ? DOT.warning : DOT.muted), alt: t().card.ticket, width: 16 },
          title: issue?.title ?? (current.ticket === null ? prTitle || (view.isIdle ? t().command.noChange : parts.tickets ? t().band.noTicket : '') : ''),
          titleHref: prTitle !== '' && pr !== null ? pr.url : null,
          tasks,
          lead: [...git, ...deploys],
          own,
          flow,
          prompt: action?.prompt ?? '',
          hasIssues: parts.tickets,
          columns: e.props.bodyColumns,
        },
        {
          insert: () => toPrompt($, action?.prompt ?? ''),
          openIssues: () => openIssues($),
          openOverview: () => $.ui.open({ id: OVERVIEW, title: t().overview.title }),
        },
      )
    }

    // Terminal and other surfaces without Svg: the same information as text.
    const ticketText = current.ticket ?? (pr !== null ? `PR #${pr.number}` : parts.tickets ? t().band.noTicket : '')
    const isPrBroken = pr !== null && (pr.checks === 'fail' || pr.state === 'conflict' || pr.state === 'changes')
    const details: Detail[] = [
      ...(issue === null ? [] : [{ text: issue.status, rank: 5 }, ...(issue.priority === 0 ? [] : [{ text: t().card.priorities[issue.priority] ?? '', rank: 6 }])]),
      ...(pr === null || pr.state === null ? [] : [{ text: `#${pr.number} ${pr.checks === 'fail' ? t().band.ciRed : t().pr.word[pr.state]}`, short: `#${pr.number}`, rank: isPrBroken ? 0 : 2 }]),
      ...(pr === null || pr.state === 'merged' || pr.state === 'closed' || (pr.threads ?? 0) === 0 ? [] : [{ text: t().pr.threadsShort(pr.threads ?? 0), rank: 1 }]),
      ...(deploy === null ? [] : [{ text: t().deploy.short[deploy.state], rank: deploy.state === 'fail' ? 1 : 3 }]),
      ...live.badges.map(badge => ({ text: badge.label, rank: badge.tone === 'danger' ? 1 : 4 })),
      ...(view.branchHint === null ? [] : [{ text: t().band.branch(view.branchHint), rank: 1 }]),
    ]
    const fit = fitTerminal(e.props.bodyColumns, {
      ticket: ticketText,
      title: issue?.title ?? '',
      details,
      steps: view.isIdle || view.isComplete ? [] : view.steps.map(step => step.label),
      action: action?.label ?? '',
    })
    lastLayout = `${e.surface}, ${e.props.bodyColumns} columns, title ${fit.title}, steps ${fit.steps}, details ${fit.details.length}/${details.length}`
    const ticketLabel = (
      <Text bold color={current.ticket === null && pr === null ? 'warning' : 'text'}>
        {ticketText}
      </Text>
    )
    return (
      <Box flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={2} width="100%" overflow="hidden">
        {!fit.hasTicket ? null : (
          <Box key="ticket" flexDirection="row" columnGap={1} flexShrink={0}>
            {url === undefined ? ticketLabel : <Link href={url}>{ticketLabel}</Link>}
            {fit.title === 0 || issue === null ? null : <Button key="ticket-open" label={cut(issue.title, fit.title)} plain onPress={() => openPanel($)} />}
            {fit.details.length === 0 ? null : <Text dimColor>{fit.details.join(' · ')}</Text>}
          </Box>
        )}
        {fit.steps === 'none' ? null : (
          <Box key="steps" flexDirection="row" columnGap={1} flexShrink={1} overflow="hidden">
            {view.steps.flatMap((step, index): RenderChildren[] => {
              const mark = glyph(step)
              return [
                index === 0 || fit.steps !== 'names' ? null : <Text key={`c-${step.kind}`} dimColor>›</Text>,
                <Text key={`g-${step.kind}`} color={mark.color} dimColor={mark.dim}>{mark.text}</Text>,
                fit.steps === 'names' ? <Text key={`l-${step.kind}`} bold={step.isNext} dimColor={!step.isNext}>{step.label}</Text> : null,
              ]
            })}
          </Box>
        )}
        <Box key="spacer" flexGrow={1} />
        {actionNode}
      </Box>
    )
  })

  // Overview: the hover cards of the desktop app as a pane, opened from the band in VS Code.
  on('ui.render', { component: 'Pane', requestId: OVERVIEW }, async ($, e) => {
    const known = await situationOf($)
    const { current, parts, issue, latest, commit, action } = known
    // Redraws when the check mark after copying is due to go.
    await read($, beatAtom)
    const { flow, git, deploys, own, tasks } = marksOf(known)
    const prompt = action?.prompt ?? ''
    return drawOverview(
      $.ui.resolve(e),
      {
        step: stepCard(flow, prompt),
        insert: flow.next === null || prompt === '' ? null : flow.next.word,
        preview: issue === null ? null : ticketPreview(issue, latest, Date.now()),
        ticket: current.ticket !== null || parts.tickets ? noTicketCard(current.ticket) : null,
        marks: [...tasks, ...git, ...deploys, ...own],
        commit,
        isCopied: commit !== null && copied !== null && copied.sha === commit.sha && Date.now() - copied.at < COPIED_MS,
      },
      {
        insert: () => toPrompt($, prompt),
        copy: (surface: RenderSurface) => (commit === null ? undefined : copySha($, commit.sha, surface)),
        openTicket: isLinearTicket(current.ticket) ? () => openPanel($) : null,
      },
    )
  })

  // My tickets beside the chat; one click puts a ticket into the prompt.
  on('ui.render', { component: 'Pane', requestId: ISSUES }, async ($, e) => {
    const list = await read($, issuesAtom)
    const { ticket } = await readProgress($)
    return drawIssues(
      $.ui.resolve(e),
      { ...list, active: ticket, linkOf: id => ticketUrl(id) },
      { take: row => take($, row), search: query => loadIssues($, query.trim()), reload: () => loadIssues($, list.query) },
    )
  })

  // Legend: every icon with its word, plus the marks at the corner.
  on('ui.render', { component: 'Pane', requestId: LEGEND }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    const Picture = pictureOf(ui, e.surface)
    const line = (item: FlowItem, text: string): RenderChildren => {
      const icon = stepIcon(item)
      return (
        <Box key={`${item.icon}-${text}`} flexDirection="row" alignItems="center" columnGap={1}>
          {Picture === null ? null : <Picture source={themed(icon.source)} alt={icon.alt} width={icon.width} height={BADGE_HEIGHT} />}
          <Text>{text}</Text>
        </Box>
      )
    }
    const say = t().legend
    const marks: ReadonlyArray<[NonNullable<FlowItem['mark']>, FlowItem['tone'], string]> = [
      ['running', 'active', say.running],
      ['done', 'done', say.done],
      ['failed', 'failed', say.failed],
      ['blocked', 'missing', say.blocked],
      ['waiting', 'missing', say.waiting],
    ]
    const states = Object.keys(t().pr.word) as PrState[]
    const ends: ReadonlyArray<[FlowItem['icon'], FlowItem['tone'], string]> = [
      ['finish', 'done', say.allDone],
      ['stop', 'missing', say.aborted],
      ['alert', 'failed', say.error],
      ['fix', 'next', say.fix],
    ]
    return (
      <Box flexDirection="column" rowGap={1}>
        <Box key="marks" flexDirection="column">
          <Text bold>{say.marks}</Text>
          {marks.map(([mark, tone, text]) => line({ icon: mark === 'waiting' ? 'ask' : 'test', word: '', tone, hint: text, mark }, text))}
        </Box>
        {ACT_GROUPS.map(([title, kinds]) => (
          <Box key={title} flexDirection="column">
            <Text bold>{t().actGroups[title]}</Text>
            {kinds.map(kind => {
              const { mode } = ACTS[kind]
              const { running, done } = wordsOf(kind)
              const hasResult = (mode === 'step' || mode === 'keep') && running !== done
              return line({ icon: kind, word: '', tone: 'next', hint: running }, hasResult ? `${running}, ${done}` : running)
            })}
          </Box>
        ))}
        <Box key="states" flexDirection="column">
          <Text bold>{say.states}</Text>
          {states.map(state => (
            <Box key={state} flexDirection="row" alignItems="flex-start" columnGap={1}>
              {Picture === null ? null : (
                <Box flexShrink={0}>
                  <Picture source={themed(prIcon(state))} alt="" width={16} height={16} />
                </Box>
              )}
              <Box flexDirection="column" flexShrink={1}>
                <Text>{t().pr.word[state]}</Text>
                <Text dimColor>{t().pr.meaning[state][1]}</Text>
              </Box>
            </Box>
          ))}
        </Box>
        <Box key="ends" flexDirection="column">
          <Text bold>{say.other}</Text>
          {ends.map(([icon, tone, text]) => line({ icon, word: '', tone, hint: text }, text))}
        </Box>
      </Box>
    )
  })

  // Right-click in the transcript: queue the selected text as a comment, take over the linked ticket.
  on('ui.render', { component: 'ContextMenu' }, async ($, e, next) => {
    const linked = ticketInLink(e.props.link?.href)
    const selected = e.props.selection?.text.trim() ?? ''
    const { ticket } = await readProgress($)
    const target = selected !== '' && isLinearTicket(ticket) ? ticket : undefined
    if (linked === undefined && target === undefined) {
      return next(e)
    }
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {linked === undefined ? null : (
          <Button key="use-ticket" onPress={async () => { await setTicket($, linked); await openPanel($) }}>
            {t().menu.use(linked)} <Text dimColor>{t().menu.useHint}</Text>
          </Button>
        )}
        {target === undefined ? null : (
          <Button
            key="quote-ticket"
            onPress={async () => {
              await openPanel($)
              await update($, panelAtom, current => ({ ...current, draft: selected, draftNo: current.draftNo + 1 }))
            }}
          >
            {t().menu.quote(target)} <Text dimColor>{t().menu.quoteHint}</Text>
          </Button>
        )}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button, Link, Input, Select, Markdown } = ui
    const Picture = pictureOf(ui, e.surface)
    const rowUi = { Box, Text, Button, Link, ...(Picture === null ? {} : { Svg: Picture }) }
    const panel = await read($, panelAtom)
    const latest = await read($, latestAtom)
    const progressNow = await readProgress($)
    const loaded = await read($, issueAtom)
    const issue: Issue | null = loaded !== null && loaded.id === progressNow.ticket ? loaded : null
    const say = t().panel
    const { priorities } = t().card

    const message =
      panel.busy !== null ? (
        <Text dimColor>{panel.busy}</Text>
      ) : panel.error !== null ? (
        <Text color="error">{panel.error}</Text>
      ) : panel.info !== null ? (
        <Text color="success">{panel.info}</Text>
      ) : null

    const picture = (one: Drawn, height: number): RenderChildren => (Picture === null ? null : <Picture source={themed(one.source)} alt={one.alt} width={one.width} height={height} />)
    const rows = (prefix: string): RowsModel => ({ active: progressNow.ticket, linkOf: id => ticketUrl(id), label: say.use, prefix })

    const others = progressNow.tickets.filter(id => id !== progressNow.ticket && isLinearTicket(id))

    if (panel.mode === 'pick') {
      return (
        <Box flexDirection="column" rowGap={1}>
          <Text bold>{panel.query === '' ? say.mine : say.results(panel.query)}</Text>
          <Input key="search" label={say.search} placeholder={say.searchHint} submitLabel={say.searchSubmit} onSubmit={value => { void loadRows($, value.trim()) }} />
          {message}
          {panel.busy === null && panel.error === null && panel.rows?.length === 0 ? (
            <Text dimColor>{panel.query === '' ? say.noneAssigned : say.nothingFound}</Text>
          ) : null}
          {panel.busy === null ? drawRows(rowUi, panel.rows ?? [], rows('pick'), item => pick($, item.id)) : null}
          {others.length === 0 ? null : (
            <Box flexDirection="column">
              <Text bold>{say.mentioned}</Text>
              <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
                {others.map(id => (
                  <Button key={`session-${id}`} label={id} plain onPress={() => pick($, id)} />
                ))}
              </Box>
            </Box>
          )}
          {!isLinearTicket(progressNow.ticket) ? null : (
            <Button key="back" label={say.back(progressNow.ticket)} onPress={() => loadPanel($)} />
          )}
        </Box>
      )
    }

    if (issue === null) {
      return (
        <Box flexDirection="column" rowGap={1}>
          <Text bold>{progressNow.ticket ?? say.none}</Text>
          {message}
          <Box flexDirection="row" columnGap={1}>
            <Button key="reload" label={say.reload} onPress={() => loadPanel($)} />
            <Button key="choose" label={say.choose} onPress={() => loadRows($, '')} />
          </Box>
        </Box>
      )
    }

    const hasDetails = panel.of === issue.id
    const statuses = hasDetails && panel.statuses.includes(issue.status) ? panel.statuses : [issue.status]
    const openChildren = panel.children.filter(child => !['completed', 'canceled', 'duplicate'].includes(child.statusType))
    const preview = ticketPreview(issue, latest, Date.now())
    const description = richText(issue.description)
    const isUnfolded = panel.unfolded === issue.id
    return (
      <Box flexDirection="column" rowGap={1}>
        {/* The head of the hover card: what it is, where it stands, what stops it. */}
        <Box key="head" flexDirection="column" rowGap={0.4}>
          {Picture === null ? (
            <Text dimColor>{[issue.id, issue.status, ...(issue.priority === 0 ? [] : [priorities[issue.priority] ?? ''])].join(' · ')}</Text>
          ) : (
            <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1}>
              {preview.head.priority === '' ? null : picture({ source: preview.head.priority, alt: `${t().card.priority}: ${priorities[issue.priority] ?? ''}`, width: 16 }, 16)}
              <Text dimColor>{issue.id}</Text>
              {picture(preview.head.status, 17)}
            </Box>
          )}
          <Text bold>{issue.title}</Text>
          {Picture === null ? (
            <Text dimColor>{preview.chips.map(chip => chip.alt).join(' · ')}</Text>
          ) : (
            <Box flexDirection="row" flexWrap="wrap" columnGap={1} rowGap={0.3}>
              {preview.chips.map(chip => picture(chip, CHIP_HEIGHT))}
            </Box>
          )}
          <Box flexDirection="row" flexWrap="wrap" columnGap={2}>
            {issue.url === '' ? null : <Link href={issue.url}>{say.openInLinear(issue.id)}</Link>}
            {progressNow.pr === null ? null : <Link href={progressNow.pr.url}>{say.openPr(progressNow.pr.number)}</Link>}
          </Box>
        </Box>
        {message}
        <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
          <Button key="start" label={say.toPrompt} variant="primary" onPress={() => toPrompt($, startPrompt(issue))} />
          <Button key="choose" label={say.switch} onPress={() => loadRows($, '')} />
          <Button key="reload" label={say.reload} onPress={() => loadPanel($)} />
        </Box>
        <Box key="description" flexDirection="column" alignItems="flex-start">
          <Text bold>{say.description}</Text>
          {description === '' ? <Text dimColor>{say.noDescription}</Text> : <Markdown text={isUnfolded ? cut(description, 8000) : foldText(description, FOLD_AT)} />}
          {foldText(description, FOLD_AT) === description ? null : (
            <Button key="unfold" label={isUnfolded ? say.fold : say.unfold} plain onPress={() => setPanel($, { unfolded: isUnfolded ? null : issue.id })} />
          )}
        </Box>
        {hasDetails && panel.children.length > 0 ? (
          <Box key="children" flexDirection="column" rowGap={0.6}>
            <Text bold>{say.children(openChildren.length, panel.children.length)}</Text>
            {openChildren.map(child => drawRow(rowUi, child, rows('child'), item => pick($, item.id)))}
          </Box>
        ) : null}
        <Select
          key={`status-${issue.id}`}
          label={say.status(issue.id)}
          value={issue.status}
          options={statuses.map(value => ({ value }))}
          onSelect={value => {
            if (value !== issue.status) {
              void write($, issue.id, 'save_issue', { id: issue.id, state: value }, say.statusSet(issue.id, value), true)
            }
          }}
        />
        <Select
          key={`priority-${issue.id}`}
          label={say.priority(issue.id)}
          value={String(issue.priority)}
          options={priorities.map((label, value) => ({ value: String(value), label }))}
          onSelect={value => {
            if (value !== String(issue.priority)) {
              void write($, issue.id, 'save_issue', { id: issue.id, priority: Number(value) }, say.prioritySet(issue.id), false)
            }
          }}
        />
        <Input
          key={`comment-${issue.id}-${panel.draftNo}`}
          label={say.comment(issue.id)}
          placeholder={say.commentHint}
          value={panel.draft}
          rows={3}
          submitLabel={say.commentSubmit}
          onSubmit={value => { void comment($, issue.id, value) }}
        />
        {hasDetails && panel.comments.length > 0 ? (
          <Box flexDirection="column" rowGap={1}>
            <Text bold>{say.comments}</Text>
            {panel.comments.map(one => (
              <Box flexDirection="column">
                <Box flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1}>
                  {picture({ source: avatarSvg(one.author), alt: '', width: 16 }, 16)}
                  <Text bold>{one.author}</Text>
                  <Text dimColor>{shortDate(one.at)}</Text>
                </Box>
                <Markdown text={cut(richText(one.body), 1500)} />
              </Box>
            ))}
          </Box>
        ) : null}
      </Box>
    )
  })
}
