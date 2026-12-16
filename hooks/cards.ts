// Content of the cards that open on hover. All share the same structure: sections of icon, value, kind
// and explanation, separated by lines, and at the end what a click does.
// Pure functions without $.

import type { Badge, Deploy, Issue, IssueComment, IssueRow, PlanItem, PrState, PullRequest } from '../types'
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
  /** "WEB-42 · Web", small above the title. */
  kicker: string
  title: string
  /** Status, priority and assignee as chips in one row. */
  chips: readonly Drawn[]
  description: string
  comment: { avatar: string; author: string; when: string; text: string } | null
  /** What a click does. Linear itself is one click away on the ticket number. */
  click: string
}

/**
 * Lengths at the sizes of the app: the title semibold at 14 px fits about 36 characters a line, the
 * footnote text at 13 px about 44. Two lines of title, three of description, two of comment.
 */
const PREVIEW = { title: 70, description: 130, comment: 88 }

const UNASSIGNED = svg16('<circle cx="8" cy="8" r="6.2" stroke="#8b949e" stroke-width="1.4" stroke-dasharray="2.2 1.8"/>', '')

/**
 * What is it, where does it stand, what is it about, what happened last, what does a click do.
 * Empty parts drop out instead of showing a placeholder.
 */
export function ticketPreview(issue: Issue, comment: IssueComment | null, opens: 'panel' | 'browser'): Preview {
  const say = t().card
  const priority = issue.priority === 0 ? null : say.priorities[issue.priority]
  const chips = [
    chipSvg(statusIcon(issue), issue.status, `${say.status}: ${issue.status}`),
    ...(priority === undefined || priority === null ? [] : [chipSvg(priorityIcon(issue.priority), priority, `${say.priority}: ${priority}`)]),
    issue.assignee === null ? chipSvg(UNASSIGNED, say.unassigned, say.unassigned) : chipSvg(avatarSvg(issue.assignee), issue.assignee, issue.assignee),
  ]
  const words = comment === null ? '' : cutWords(plainText(comment.body), PREVIEW.comment)
  return {
    kicker: issue.team === '' ? issue.id : `${issue.id} · ${issue.team}`,
    title: cutWords(issue.title, PREVIEW.title),
    chips,
    description: cutWords(plainText(issue.description), PREVIEW.description),
    comment: comment === null || words === '' ? null : { avatar: avatarSvg(comment.author), author: comment.author, when: shortDate(comment.at), text: words },
    click: opens === 'panel' ? say.clickPanel : say.clickBrowser,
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
