// Linear for the band: parsing responses, without access to $. The calls live in register.tsx.

import type { Issue, IssueComment, IssueRow } from '../types'
import { t } from './i18n'
import { LINEAR_TEAMS, isYouTrackTicket } from './track'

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
  const assignee = raw.assignee as Raw | string | null | undefined
  const name = clean(typeof assignee === 'string' ? assignee : assignee?.name)
  const orNull = (value: unknown): string | null => (clean(value) === '' ? null : clean(value))
  const relations = (raw.relations ?? {}) as Raw
  const releases = rowsOf(raw.releases, 'releases')
  const open = releases.find(one => !['completed', 'canceled'].includes(clean((one.stage as Raw | undefined)?.type)))
  const release = open ?? releases[releases.length - 1]
  return {
    ...row,
    description: clean(raw.description),
    team: clean(raw.team),
    url: clean(raw.url),
    assignee: name === '' ? null : name,
    updatedAt: clean(raw.updatedAt),
    dueDate: orNull(raw.dueDate),
    slaHighRiskAt: orNull(raw.slaHighRiskAt),
    slaBreachesAt: orNull(raw.slaBreachesAt),
    blockedBy: rowsOf(relations.blockedBy, 'blockedBy').map(one => clean(one.id)).filter(id => id !== ''),
    release: release === undefined ? null : orNull(release.version) ?? orNull(release.name),
    cycleId: orNull(raw.cycleId),
  }
}

export function issuesOf(payload: unknown): IssueRow[] {
  return rowsOf(payload, 'issues').map(rowOf).filter(row => row.id !== '')
}

/** Address of the first listed issue; it names the workspace. */
export const firstUrl = (payload: unknown): string => clean(rowsOf(payload, 'issues')[0]?.url)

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
  return team !== undefined && LINEAR_TEAMS.has(team) && !isYouTrackTicket(ticket)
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

/** Name of the cycle with this id from list_cycles: its own name, else its number. */
export function cycleName(payload: unknown, id: string, word: (number: number) => string): string | null {
  const one = rowsOf(payload, 'cycles').find(row => clean(row.id) === id)
  if (one === undefined) {
    return null
  }
  const name = clean(one.name)
  return name !== '' ? name : typeof one.number === 'number' ? word(one.number) : null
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

/**
 * Markdown from Linear as one plain paragraph for a preview: headings and images drop out, lists become a series,
 * links and mentions keep their text. Inline code keeps its backticks, `codeRuns` sets it apart.
 */
export function plainText(markdown: string): string {
  const inline = (line: string): string =>
    line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/<[a-z-]+\b[^>]*\blabel="([^"]*)"[^>]*\/?>/gi, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|__|~~)/g, '')
      .replace(/`+([^`]*)`+/g, (_, code: string) => (code.trim() === '' ? '' : `\`${code.trim()}\``))
      .replace(/^\s*(?:>+|>>>|\+\+\+)\s?/, '')
      .trim()
  const blocks: string[] = []
  let list: string[] = []
  const flush = (): void => {
    if (list.length > 0) {
      blocks.push(`${list.join(', ')}.`)
      list = []
    }
  }
  for (const raw of markdown.split('\n')) {
    const item = raw.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/)
    if (item !== null) {
      const text = inline(item[1] ?? '').replace(/[.;,:]$/, '')
      if (text !== '') list.push(text)
      continue
    }
    flush()
    if (/^\s*(#{1,6}\s|```|---\s*$|\|)/.test(raw)) continue
    const text = inline(raw)
    if (text !== '') blocks.push(text)
  }
  flush()
  return blocks.join(' ').replace(/\s+/g, ' ').trim()
}

/**
 * Markdown from Linear for the Markdown element: mentions of tickets, documents and people come as tags it would show
 * as they are. With an address they become links, without one their name; headings of folded parts become bold lines.
 */
export function richText(markdown: string): string {
  const fence = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/
  const attribute = (tag: string, name: string): string => tag.match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1] ?? ''
  return markdown
    .split(fence)
    .map((part, index) =>
      // Code stays as it was written.
      index % 2 === 1
        ? part
        : part
            .replace(/<[a-z-]+\b[^>]*\/?>(?:[^<\n]*<\/[a-z-]+>)?/gi, tag => {
              const label = attribute(tag, 'label') || (tag.match(/>([^<]*)<\//)?.[1] ?? '')
              const href = attribute(tag, 'href')
              return label !== '' && /^https:\/\//.test(href) ? `[${label}](${href})` : label
            })
            .replace(/^(?:>>>|\+\+\+)[ \t]+(?:#{1,6}[ \t]+)?(.+)$/gm, '**$1**')
            .replace(/^(?:>>>|\+\+\+)[ \t]*$/gm, ''),
    )
    .join('')
    .trim()
}

/** A description longer than this is folded in the ticket panel, so that its controls stay in reach. */
export const FOLD_AT = 500

/** The start of a long Markdown text, cut between two lines so no mark is left open; an open code block is closed. */
export function foldText(markdown: string, length: number): string {
  // A little more than allowed is not worth a click.
  if (markdown.length <= length * 1.3) {
    return markdown
  }
  const head = markdown.slice(0, length)
  const line = head.lastIndexOf('\n')
  const text = line > length * 0.4 ? head.slice(0, line).trimEnd() : cutWords(head, length - 1)
  return (text.match(/^```/gm) ?? []).length % 2 === 1 ? `${text}\n\`\`\`` : `${text}${text.endsWith('…') ? '' : ' …'}`
}

/** A piece of a preview text: plain, or inline code. */
export type Run = { text: string; code: boolean }

/**
 * Text with inline code in backticks as plain and code pieces. A span cut open by `cutWords` runs to the end, and
 * the ellipsis stays plain.
 */
export function codeRuns(text: string): Run[] {
  const runs: Run[] = []
  const parts = text.split('`')
  parts.forEach((part, index) => {
    const code = index % 2 === 1
    const isOpen = code && index === parts.length - 1
    const [body, tail] = isOpen && part.endsWith('…') ? [part.slice(0, -1).trimEnd(), '…'] : [part, '']
    if (body !== '') runs.push({ text: body, code })
    if (tail !== '') runs.push({ text: tail, code: false })
  })
  return runs
}

/** Like cut, but ends at a word so a preview never stops in the middle of one. */
export function cutWords(text: string, length: number): string {
  if (text.length <= length) {
    return text
  }
  const head = text.slice(0, Math.max(0, length - 1))
  const space = head.lastIndexOf(' ')
  return `${(space > length * 0.6 ? head.slice(0, space) : head).replace(/[\s.,;:]+$/, '')}…`
}

export function cut(text: string, length: number): string {
  return text.length <= length ? text : `${text.slice(0, Math.max(0, length - 1)).trimEnd()}…`
}
