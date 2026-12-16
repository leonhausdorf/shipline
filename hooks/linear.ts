// Linear for the band: parsing responses, without access to $. The calls live in register.tsx.

import type { Issue, IssueComment, IssueRow } from '../types'
import { t } from './i18n'
import { LINEAR_TEAMS } from './track'

/** Without control characters the UI rejects (allowed: tab and newline). */
function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '') : ''
}

type Block = { type?: string; text?: unknown }

/** JSON from a Linear tool response; throws with its message if the tool failed. */
export function payloadOf(result: { content: readonly unknown[]; isError?: boolean }): unknown {
  const text = (result.content as readonly Block[]).map(block => (typeof block.text === 'string' ? block.text : '')).join('')
  if (result.isError === true) {
    throw new Error(clean(text).slice(0, 200) || t().linear.refused)
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(t().linear.unreadable)
  }
}

type Raw = Record<string, unknown>

function rowsOf(payload: unknown, key: string): Raw[] {
  const list = Array.isArray(payload) ? payload : (payload as Raw | null)?.[key]
  return Array.isArray(list) ? (list as Raw[]) : []
}

function priorityOf(raw: Raw): number {
  const value = typeof raw.priority === 'number' ? raw.priority : (raw.priority as Raw | null | undefined)?.value
  return typeof value === 'number' && value >= 0 && value <= 4 ? value : 0
}

function rowOf(raw: Raw): IssueRow {
  return {
    id: clean(raw.id),
    title: clean(raw.title).replace(/\s+/g, ' '),
    status: clean(raw.status),
    statusType: clean(raw.statusType),
    priority: priorityOf(raw),
  }
}

export function issueOf(payload: unknown): Issue {
  const raw = (payload ?? {}) as Raw
  const row = rowOf(raw)
  if (row.id === '' || row.title === '') {
    throw new Error(t().linear.noIssue)
  }
  return { ...row, description: clean(raw.description), team: clean(raw.team), url: clean(raw.url) }
}

export function issuesOf(payload: unknown): IssueRow[] {
  return rowsOf(payload, 'issues').map(rowOf).filter(row => row.id !== '')
}

export function statusesOf(payload: unknown): string[] {
  const order = ['triage', 'backlog', 'unstarted', 'started', 'completed', 'canceled', 'duplicate']
  return rowsOf(payload, 'statuses')
    .map(raw => ({ name: clean(raw.name), rank: order.indexOf(clean(raw.type)) }))
    .filter(status => status.name !== '')
    .sort((a, b) => a.rank - b.rank)
    .map(status => status.name)
}

export function commentsOf(payload: unknown): IssueComment[] {
  return rowsOf(payload, 'comments')
    .map(raw => {
      const author = raw.author as Raw | string | null | undefined
      return {
        author: clean(typeof author === 'string' ? author : author?.name) || t().linear.unknownAuthor,
        body: clean(raw.body),
        at: clean(raw.createdAt),
      }
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}

/** Each ticket once, started ones first, then by priority; unrated ones last. */
export function sortRows(rows: readonly IssueRow[]): IssueRow[] {
  const rank = (row: IssueRow): number => (row.statusType === 'started' ? 0 : 10) + (row.priority === 0 ? 5 : row.priority)
  return [...new Map(rows.map(row => [row.id, row])).values()].sort((a, b) => rank(a) - rank(b))
}

/** Only tickets of known Linear teams are fetched. */
export function isLinearTicket(ticket: string | null): ticket is string {
  const team = ticket?.match(/^([A-Z][A-Z0-9]{1,9})-\d+$/)?.[1]
  return team !== undefined && LINEAR_TEAMS.has(team)
}

/** Ticket from a Linear link. */
export function ticketInLink(href: string | undefined): string | undefined {
  const ticket = href?.match(/^https:\/\/linear\.app\/[^/]+\/issue\/([A-Za-z][A-Za-z0-9]{1,9}-\d+)/)?.[1]?.toUpperCase()
  return ticket !== undefined && isLinearTicket(ticket) ? ticket : undefined
}

/** Number of a just created ticket from the save_issue response. */
export function createdIn(result: unknown): string | undefined {
  return JSON.stringify(result ?? null).match(/\\*"id\\*":\s*\\*"([A-Z][A-Z0-9]{1,9}-\d+)\\*"/)?.[1]
}

/** "16 Dec, 02:59" from an ISO timestamp, in the language and time zone of the machine; empty if unreadable. */
export function shortDate(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(t().locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function startPrompt(issue: IssueRow): string {
  const { continueTicket, startTicket } = t().prompt
  return (issue.statusType === 'started' ? continueTicket : startTicket)(issue.id, issue.title)
}

/** Team keys from one page of list_teams, plus the cursor to the next. */
export function teamsOf(payload: unknown): { keys: string[]; cursor: string | null } {
  const raw = (payload ?? {}) as Raw
  return {
    keys: rowsOf(payload, 'teams').map(team => clean(team.key).toUpperCase()).filter(key => key !== ''),
    cursor: raw.hasNextPage === true && typeof raw.cursor === 'string' ? raw.cursor : null,
  }
}

/** Workspace address from a ticket link. */
export const workspaceOf = (url: string): string | undefined => url.match(/^https:\/\/linear\.app\/[^/]+/)?.[0]

export function cut(text: string, length: number): string {
  return text.length <= length ? text : `${text.slice(0, Math.max(0, length - 1)).trimEnd()}…`
}
