// Content of the cards that open on hover. All share the same structure: sections of icon, value, kind
// and explanation, separated by lines, and at the end what a click does.
// Pure functions without $.

import type { Badge, Deploy, Issue, IssueRow, Latest, PlanItem, PrState, PullRequest } from '../types'
import { avatarSvg, badgeIcon, cardIcon, chipSvg, ciIcon, flowIcon, progressGlyph } from './badges'
import type { Drawn } from './badges'
import type { Flow, FlowMark } from './flow'
import { cardGlyph, priorityIcon, statusIcon, svg16 } from './icons'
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
  /** Head as in the band: priority icon, number, status icon and status written out. */
  head: { priority: string; id: string; statusIcon: string; status: string }
  /** What a click does, small and right-aligned in the head. */
  hint: string
  title: string
  /** What stops or rushes the work, only when it applies. */
  alerts: readonly { text: string; tone: 'warning' | 'error' }[]
  /** Assignee, then due date, release or cycle and sub-issues when there are any. */
  chips: readonly Drawn[]
  description: string
  comment: { avatar: string; author: string; when: string; text: string } | null
}

/**
 * Lengths at the sizes of the app: the title semibold at 14 px fits about 36 characters a line, the
 * footnote text at 13 px about 44. Two lines of title, three of description, two of comment.
 */
const PREVIEW = { title: 70, description: 130, comment: 88 }

const line16 = (body: string): string => svg16(`<g transform="translate(2 2)" stroke="#8b949e" stroke-width="1.3" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g>`, '')
const UNASSIGNED = svg16('<circle cx="8" cy="8" r="6.2" stroke="#8b949e" stroke-width="1.4" stroke-dasharray="2.2 1.8"/>', '')
const CALENDAR = line16('<rect x="1" y="2" width="10" height="9" rx="1.6"/><path d="M1 5h10M4 .8v2.4M8 .8v2.4"/>')
const RELEASE = line16('<path d="M1.2 1.2h4.6l5 5-4.6 4.6-5-5ZM3.7 3.7v.1"/>')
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

/** Blocked, overdue, due today, SLA breached or at risk. Nothing for closed tickets. */
export function alertsOf(issue: Issue, latest: Latest | null, now: number): Preview['alerts'] {
  if (!isOpen(issue)) {
    return []
  }
  const say = t().card
  const alerts: { text: string; tone: 'warning' | 'error' }[] = []
  // Only blockers known to be open count; until they are read, nothing is claimed.
  const blockers = latest?.of === issue.id ? latest.openBlockers : []
  if (blockers.length > 0) {
    alerts.push({ text: say.blockedBy(blockers[0]!, blockers.length - 1), tone: 'warning' })
  }
  const breach = issue.slaBreachesAt === null ? NaN : Date.parse(issue.slaBreachesAt)
  const risk = issue.slaHighRiskAt === null ? NaN : Date.parse(issue.slaHighRiskAt)
  if (breach <= now) {
    alerts.push({ text: say.slaBreached, tone: 'error' })
  } else if (risk <= now) {
    alerts.push({ text: say.slaEnds(shortDate(issue.slaBreachesAt ?? '')), tone: 'warning' })
  }
  if (issue.dueDate !== null) {
    const today = dayOf(now)
    if (issue.dueDate < today) {
      const days = Math.round((Date.parse(`${today}T12:00:00`) - Date.parse(`${issue.dueDate}T12:00:00`)) / 86_400_000)
      alerts.push({ text: say.overdue(days), tone: 'error' })
    } else if (issue.dueDate === today) {
      alerts.push({ text: say.dueToday, tone: 'warning' })
    }
  }
  return alerts
}

/**
 * What is it, where does it stand, what stops it, what is it about, what happened last.
 * Empty parts drop out instead of showing a placeholder.
 */
export function ticketPreview(issue: Issue, latest: Latest | null, opens: 'panel' | 'browser', now: number): Preview {
  const say = t().card
  const own = latest !== null && latest.of === issue.id ? latest : null
  const children = own?.children ?? null
  const isDueLater = issue.dueDate !== null && issue.dueDate > dayOf(now)
  const cycle = own?.cycle ?? null
  const chips = [
    issue.assignee === null ? chipSvg(UNASSIGNED, say.unassigned, say.unassigned) : chipSvg(avatarSvg(issue.assignee), issue.assignee, issue.assignee),
    ...(isDueLater ? [chipSvg(CALENDAR, shortDay(issue.dueDate!), say.due(shortDay(issue.dueDate!)))] : []),
    ...(issue.release !== null ? [chipSvg(RELEASE, issue.release, say.release(issue.release))] : cycle !== null ? [chipSvg(CYCLE, cycle, cycle)] : []),
    ...(children === null || children.total === 0 ? [] : [chipSvg(subIssueIcon(children.done, children.total), `${children.done}/${children.total}`, say.subIssues(children.done, children.total))]),
  ]
  const comment = own?.comment ?? null
  const words = comment === null ? '' : cutWords(plainText(comment.body), PREVIEW.comment)
  return {
    head: { priority: priorityIcon(issue.priority), id: issue.id, statusIcon: statusIcon(issue), status: issue.status },
    hint: opens === 'panel' ? say.clickPanel : say.clickBrowser,
    title: cutWords(issue.title, PREVIEW.title),
    alerts: alertsOf(issue, own, now),
    chips,
    description: cutWords(plainText(issue.description), PREVIEW.description),
    comment: comment === null || words === '' ? null : { avatar: avatarSvg(comment.author), author: comment.author, when: shortDate(comment.at), text: words },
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
  return {
    sections: [
      { icon: prIcon(state), title: `#${pr.number} ${word}`, tag: 'Pull Request', text: meaning },
      ...(isOpen && pr.checks !== null ? [{ icon: ciIcon(pr.checks), title: say.pr.ciCard[pr.checks][0], tag: 'CI', text: say.pr.ciCard[pr.checks][1] }] : []),
    ],
    link: { href: pr.url, label: say.card.openInBrowser },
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
