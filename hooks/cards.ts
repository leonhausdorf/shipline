// Content of the cards that open on hover. All share the same structure: sections of icon, value, kind
// and explanation, separated by lines, and at the end what a click does.
// Pure functions without $.

import type { Badge, Deploy, Issue, IssueRow, Latest, PlanItem, PrState, PullRequest } from '../types'
import { THREADS_PATH, TONE_FILL, avatarSvg, badgeIcon, cardIcon, cardSvg, chipSvg, ciIcon, flowIcon, labelSvg, progressGlyph } from './badges'
import type { Drawn } from './badges'
import type { Chain } from './chain'
import type { Flow, FlowMark } from './flow'
import { cardGlyph, priorityIcon, statusColor, statusIcon, svg16 } from './icons'
import { t } from './i18n'
import { cutWords, plainText, shortDate } from './linear'
import { prIcon } from './pr-icons'

export type Section = {
  /** Svg in the icon column, 24 x 20 px. */
  icon: string
  /** The value, bold. */
  title: string
  /** What it is, to its right: "Status", "Pull Request". */
  tag: string
  /** What the value means. */
  text?: string
}
export type Card = {
  sections: readonly Section[]
  /** Task list as its own section. */
  plan?: readonly PlanItem[]
  /** What a click on the element does, plus the wording if needed. */
  click?: { text: string; detail?: string }
  /** Link in the card when the element itself is not clickable. */
  link?: { href: string; label: string }
}

export function priorityCard(issue: IssueRow): Card {
  const { priority, priorities, priorityMeaning } = t().card
  return {
    sections: [{ icon: cardGlyph(priorityIcon(issue.priority)), title: priorities[issue.priority] ?? priorities[0]!, tag: priority, text: priorityMeaning[issue.priority] ?? priorityMeaning[0]! }],
  }
}

export function statusCard(issue: IssueRow): Card {
  const say = t().card
  const meaning = issue.statusType === 'started' && /review/i.test(issue.status) ? say.inReview : say.statusMeaning[issue.statusType]
  return { sections: [{ icon: cardGlyph(statusIcon(issue)), title: issue.status, tag: say.status, text: meaning ?? say.statusFallback }] }
}

export function ticketCard(id: string, title: string | null, isLink: boolean): Card {
  const say = t().card
  return {
    sections: [{ icon: cardIcon('ticket', 'neutral'), title: id, tag: say.ticket, text: title ?? say.thisChat }],
    ...(isLink ? { click: { text: say.opensTicket } } : {}),
  }
}

/** A ticket preview in the compact style of Linear, drawn by register.tsx. */
export type Preview = {
  /** Head as in the band: priority icon and number on the left, the status written out in its color on the right. */
  head: { priority: string; id: string; status: Drawn }
  title: string
  /** Warnings first (blocked, SLA), then assignee, due date, release or cycle and sub-issues when there are any. */
  chips: readonly Drawn[]
  description: string
  comment: { avatar: string; author: string; when: string; text: string } | null
  /** The ticket in Linear, for the footer's button; empty when unknown. */
  url: string
  /** Where `url` leads: "Linear" or "YouTrack". */
  host: string
}

/**
 * Lengths at the sizes of the app in a preview 332 px wide: the title semibold at 15 px fits about 39 characters a
 * line, body text at 14 px about 47. Two lines of title, three of description, two of comment.
 */
const PREVIEW = { title: 78, description: 140, comment: 94 }

const line16 = (body: string): string => svg16(`<g transform="translate(2 2)" stroke="#8b949e" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g>`, '')
const UNASSIGNED = svg16('<circle cx="8" cy="8" r="6.2" stroke="#8b949e" stroke-width="1.4" stroke-dasharray="2.2 1.8"/>', '')
const CALENDAR = line16('<rect x="1" y="2" width="10" height="9" rx="1.6"/><path d="M1 5h10M4 .8v2.4M8 .8v2.4"/>')
const RELEASE = line16('<path d="M1.2 1.2h4.6l5 5-4.6 4.6-5-5ZM3.7 3.7v.1"/>')
const BLOCKED = svg16('<circle cx="8" cy="8" r="6" stroke="#e2b203" stroke-width="1.5"/><path d="M3.9 12.1 12.1 3.9" stroke="#e2b203" stroke-width="1.5"/>', '')
/** Clock with a mark: the SLA, in the color of its warning. */
const sla = (color: string): string => svg16(`<circle cx="8" cy="8" r="6" stroke="${color}" stroke-width="1.5"/><path d="M8 4.6V8l2.2 1.4" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`, '')
const CYCLE = line16('<path d="M10.4 4.2A4.8 4.8 0 1 0 10.8 7"/><path d="M10.8 1.6v2.8H8"/>')

/** Sub-issues as in Linear: a ring that fills up, a full one with a check mark. */
function subIssueIcon(done: number, total: number): string {
  if (done >= total) {
    return svg16('<circle cx="8" cy="8" r="6.5" fill="#5e6ad2"/><path d="m5.3 8.2 1.9 1.9 3.6-3.9" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>', '')
  }
  const share = Math.min(0.875, Math.max(done === 0 ? 0 : 0.125, done / total))
  const angle = 2 * Math.PI * share
  const x = (8 + 3.6 * Math.sin(angle)).toFixed(2)
  const y = (8 - 3.6 * Math.cos(angle)).toFixed(2)
  const pie = share === 0 ? '' : `<path d="M8 8V4.4A3.6 3.6 0 ${share > 0.5 ? 1 : 0} 1 ${x} ${y}Z" fill="#8b949e"/>`
  return svg16(`<circle cx="8" cy="8" r="6" stroke="#8b949e" stroke-width="1.6"/>${pie}`, '')
}

/** Local calendar day of a moment, as YYYY-MM-DD. */
function dayOf(ms: number): string {
  const date = new Date(ms)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** "18. Dez." from YYYY-MM-DD, in the language of the band. */
function shortDay(day: string): string {
  const date = new Date(`${day}T12:00:00`)
  return Number.isNaN(date.getTime()) ? day : date.toLocaleDateString(t().locale, { day: 'numeric', month: 'short' })
}

const isOpen = (issue: IssueRow): boolean => !['completed', 'canceled', 'duplicate'].includes(issue.statusType)

/** Warning chips of an open ticket: blocked, SLA. Due dates color their own chip. Nothing for closed tickets. */
export function warningChips(issue: Issue, latest: Latest | null, now: number): Drawn[] {
  if (!isOpen(issue)) {
    return []
  }
  const say = t().card
  const chips: Drawn[] = []
  // Only blockers known to be open count; until they are read, nothing is claimed.
  const blockers = latest?.of === issue.id ? latest.openBlockers : []
  if (blockers.length > 0) {
    chips.push(chipSvg(BLOCKED, say.blockedChip(blockers[0]!, blockers.length - 1), say.blockedBy(blockers[0]!, blockers.length - 1), 'warning'))
  }
  const breach = issue.slaBreachesAt === null ? NaN : Date.parse(issue.slaBreachesAt)
  const risk = issue.slaHighRiskAt === null ? NaN : Date.parse(issue.slaHighRiskAt)
  if (breach <= now) {
    chips.push(chipSvg(sla('#f85149'), say.slaBreached, say.slaBreached, 'error'))
  } else if (risk <= now) {
    const when = shortDate(issue.slaBreachesAt ?? '')
    chips.push(chipSvg(sla('#e2b203'), say.slaChip(when), say.slaEnds(when), 'warning'))
  }
  return chips
}

/** Due date chip: neutral when later, yellow today, red when overdue; none for closed tickets past their date. */
function dueChip(issue: Issue, now: number): Drawn | null {
  if (issue.dueDate === null) {
    return null
  }
  const say = t().card
  const today = dayOf(now)
  if (issue.dueDate > today) {
    return chipSvg(CALENDAR, shortDay(issue.dueDate), say.due(shortDay(issue.dueDate)))
  }
  if (!isOpen(issue)) {
    return null
  }
  if (issue.dueDate === today) {
    return chipSvg(CALENDAR, say.dueToday, say.dueToday, 'warning')
  }
  const days = Math.round((Date.parse(`${today}T12:00:00`) - Date.parse(`${issue.dueDate}T12:00:00`)) / 86_400_000)
  return chipSvg(CALENDAR, say.overdueChip(days), say.overdue(days), 'error')
}

/**
 * What is it, where does it stand, what stops it, what is it about, what happened last.
 * Empty parts drop out instead of showing a placeholder.
 */
export function ticketPreview(issue: Issue, latest: Latest | null, now: number): Preview {
  const say = t().card
  const own = latest !== null && latest.of === issue.id ? latest : null
  const children = own?.children ?? null
  const cycle = own?.cycle ?? null
  const due = dueChip(issue, now)
  const chips = [
    ...warningChips(issue, own, now),
    issue.assignee === null ? chipSvg(UNASSIGNED, say.unassigned, say.unassigned) : chipSvg(avatarSvg(issue.assignee), issue.assignee, issue.assignee),
    ...(due === null ? [] : [due]),
    ...(issue.release !== null ? [chipSvg(RELEASE, issue.release, say.release(issue.release))] : cycle !== null ? [chipSvg(CYCLE, cycle, cycle)] : []),
    ...(children === null || children.total === 0 ? [] : [chipSvg(subIssueIcon(children.done, children.total), `${children.done}/${children.total}`, say.subIssues(children.done, children.total))]),
  ]
  const comment = own?.comment ?? null
  const words = comment === null ? '' : cutWords(plainText(comment.body), PREVIEW.comment)
  return {
    head: { priority: priorityIcon(issue.priority), id: issue.id, status: labelSvg(statusIcon(issue), issue.status, statusColor(issue), `${say.status}: ${issue.status}`) },
    title: cutWords(issue.title, PREVIEW.title),
    chips,
    description: cutWords(plainText(issue.description), PREVIEW.description),
    comment: comment === null || words === '' ? null : { avatar: avatarSvg(comment.author), author: comment.author, when: shortDate(comment.at), text: words },
    url: issue.url,
    host: issue.url.startsWith('https://linear.app/') ? 'Linear' : 'YouTrack',
  }
}

export function noTicketCard(id: string | null): Card {
  const say = t().card
  return {
    sections: [
      id === null
        ? { icon: cardIcon('ticket', 'warning'), title: say.noneChosen, tag: say.ticket, text: say.noTicket }
        : { icon: cardIcon('ticket', 'neutral'), title: id, tag: say.ticket, text: say.noData },
    ],
  }
}

export function titleCard(id: string | null, title: string | null): Card {
  const say = t().card
  if (id === null) {
    return { ...noTicketCard(null), click: { text: say.listsTickets } }
  }
  return {
    sections: [{ icon: cardIcon('ticket', 'neutral'), title: id, tag: say.ticket, ...(title === null ? {} : { text: title }) }],
    click: { text: say.opensPanel, detail: say.panelContent },
  }
}

export function prTitleCard(number: number, title: string, state: PrState | null): Card {
  return { sections: [{ icon: prIcon(state ?? 'open'), title: `#${number}`, tag: 'Pull Request', text: title }], click: { text: t().card.opensPr } }
}

export function prCard(pr: PullRequest, state: PrState): Card {
  const say = t()
  const [word, meaning] = say.pr.meaning[state]
  const isOpen = state !== 'merged' && state !== 'closed'
  const failed = pr.checks === 'fail' ? (pr.failed ?? []) : []
  return {
    sections: [
      { icon: prIcon(state), title: `#${pr.number} ${word}`, tag: 'Pull Request', text: meaning },
      ...(isOpen && pr.checks !== null ? [{ icon: ciIcon(pr.checks), title: say.pr.ciCard[pr.checks][0], tag: 'CI', text: failed.length > 0 ? say.pr.failed(failed.slice(0, 3).join(', '), failed.length - 3) : say.pr.ciCard[pr.checks][1] }] : []),
    ],
    link: { href: pr.url, label: say.card.openInBrowser },
  }
}

/** Review comments still open on the PR. */
export function threadsCard(pr: PullRequest, count: number): Card {
  const say = t()
  return {
    sections: [{ icon: cardSvg(THREADS_PATH, TONE_FILL.warning), title: say.pr.threads(count), tag: `PR #${pr.number}`, text: say.pr.threadsMeaning }],
    link: { href: `${pr.url}/files`, label: say.card.openInBrowser },
  }
}

export function branchCard(branchTicket: string, ticket: string | null): Card {
  return {
    sections: [
      {
        icon: cardIcon('branch', 'warning'),
        title: branchTicket,
        tag: 'Branch',
        text: ticket === null ? t().card.branchOnly : t().card.branchOther(ticket),
      },
    ],
  }
}

export function deployCard(deploy: Deploy): Card {
  const [title, text] = t().deploy.card[deploy.state]
  return { sections: [{ icon: ciIcon(deploy.state), title, tag: 'Deployment', text: t().card.source(text, deploy.source) }] }
}

export function badgeCard(badge: Badge): Card {
  const say = t().card
  return { sections: [{ icon: badgeIcon(badge), title: badge.label, tag: say.byClaude, text: `${say.badge[badge.icon]} ${say.vanishes}` }] }
}

const PLAN_ROWS = 8
/** Excerpt of the tasks around the current one, so the card stays short. */
export function planRows(plan: readonly PlanItem[]): { rows: readonly PlanItem[]; before: number; after: number } {
  const active = plan.findIndex(item => item.state !== 'done')
  const start = Math.max(0, Math.min(plan.length - PLAN_ROWS, (active < 0 ? plan.length : active) - 3))
  const rows = plan.slice(start, start + PLAN_ROWS)
  return { rows, before: start, after: plan.length - start - rows.length }
}

export function planCard(plan: readonly PlanItem[]): Card {
  const done = plan.filter(item => item.state === 'done').length
  return { sections: [{ icon: progressGlyph(done, plan.length), title: t().card.done(done, plan.length), tag: t().card.tasks }], plan }
}

/** The request a click puts into the prompt, in a short version. */
export function promptPreview(prompt: string): string {
  const flat = prompt.replace(/\s+/g, ' ').trim()
  return t().quote(flat.length > 160 ? `${flat.slice(0, 157).trimEnd()}…` : flat)
}

/** Heading above the current activity: it says how it is going. */
function markLabel(mark: FlowMark | undefined): string | undefined {
  const say = t().card
  return mark === null || mark === undefined ? undefined : { running: say.running, done: say.last, failed: say.failed, waiting: say.waiting, blocked: say.blocked }[mark]
}

/** The button that puts all open steps into one request. */
export function chainCard(chain: Chain): Card {
  const say = t()
  const icon = flowIcon({ icon: 'chain', word: '', tone: 'next', hint: '' })
  return {
    sections: [{ icon, title: chain.word, tag: say.chain.tag, text: say.chain.meaning(chain.steps.map(step => say.chain.name[step]).join(', ')) }],
    click: { text: say.card.draft, detail: promptPreview(chain.prompt) },
  }
}

const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`

/** The badge on the right: what happened or is running, what is up next and what a click on it does. */
export function stepCard(flow: Flow, prompt: string): Card {
  const { now, next } = flow
  const say = t()
  const label = markLabel(now?.mark)
  // For suggestions without a fixed step, the request itself explains what happens.
  const meaning = next === null ? undefined : (say.card.next as Partial<Record<string, string>>)[next.icon]
  return {
    sections: [
      ...(now === null ? [] : [{ icon: flowIcon(now), title: now.word, tag: label ?? say.flow.now, ...(label === undefined ? { text: sentence(now.hint.replace(`${now.word}, `, '')) } : {}) }]),
      ...(next === null ? [] : [{ icon: flowIcon(next), title: next.word, tag: say.flow.next, ...(meaning === undefined ? {} : { text: meaning }) }]),
    ],
    ...(next === null || prompt === '' ? {} : { click: { text: say.card.draft, detail: promptPreview(prompt) } }),
  }
}
