// Issues from Jira Cloud in the shape the band and the lists use for Linear. Pure functions without $.

import type { Issue } from '../types'
import { t } from './i18n'
import { priorityRank, stateType } from './youtrack'

type Raw = Record<string, unknown>
const clean = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')
const part = (value: unknown): Raw => (typeof value === 'object' && value !== null ? (value as Raw) : {})

export type JiraSite = { id: string; url: string }

export const JIRA_FIELDS = ['summary', 'status', 'priority', 'assignee', 'updated', 'duedate']
/** The most one call returns. */
export const JIRA_PAGE = 50

const OPEN = 'statusCategory != Done ORDER BY updated DESC'
export const MY_JIRA_ISSUES = `assignee = currentUser() AND ${OPEN}`

/** Open issues with these words. Only letters, digits and hyphens reach the query, so nobody's text can change it. */
export function jiraSearch(words: string): string {
  const plain = words.replace(/[^\p{L}\p{N}-]+/gu, ' ').trim()
  const key = plain.match(/^[A-Z][A-Z0-9]{1,9}-\d{1,6}$/i)
  return key !== null ? jiraKey(plain.toUpperCase()) : plain === '' ? MY_JIRA_ISSUES : `text ~ "${plain}" AND ${OPEN}`
}

export const jiraKey = (ticket: string): string => `key = "${ticket.replace(/[^A-Z0-9-]/g, '')}"`

/** Answer of getAccessibleAtlassianResources. Jira and Confluence of one site come as two entries. */
export function jiraSites(payload: unknown): JiraSite[] {
  const rows = (Array.isArray(payload) ? payload : []) as Raw[]
  const sites = rows
    .map(raw => ({ id: clean(raw.id), url: clean(raw.url).replace(/\/+$/, '') }))
    .filter(site => site.id !== '' && /^https:\/\/[\w.-]+$/.test(site.url))
  return [...new Map(sites.map(site => [site.id, site])).values()]
}

/** Jira has three fixed categories behind the free names; the name only tells more about the first one. */
function typeOf(status: Raw): string {
  const category = clean(part(status.statusCategory).key)
  if (category === 'done') return 'completed'
  if (category === 'indeterminate') return 'started'
  const byName = stateType(clean(status.name), false)
  return category === 'new' && byName === 'started' ? 'unstarted' : byName
}

/** One answer of searchJiraIssuesUsingJql. The list stands in `issues` or in `issues.nodes`, depending on the server's version. */
export function jiraPage(payload: unknown, site: JiraSite): { issues: Issue[]; hasMore: boolean } {
  const page = part(payload)
  const nested = part(page.issues)
  const rows = Array.isArray(page.issues) ? page.issues : nested.nodes
  if (!Array.isArray(rows)) {
    // Otherwise a changed answer would look like "no tickets".
    throw new Error(t().linear.unreadable)
  }
  const issues = (rows as Raw[])
    .map((raw): Issue => {
      const fields = part(raw.fields)
      const status = part(fields.status)
      const id = clean(raw.key)
      return {
        id,
        title: clean(fields.summary).replace(/\s+/g, ' '),
        status: clean(status.name),
        statusType: typeOf(status),
        // Jira's own "Highest" and "Lowest" are the ends of its scale.
        priority: /highest|höchste/i.test(clean(part(fields.priority).name)) ? 1 : priorityRank(clean(part(fields.priority).name)),
        description: '',
        team: id.replace(/-\d+$/, ''),
        url: `${site.url}/browse/${id}`,
        assignee: clean(part(fields.assignee).displayName) || null,
        updatedAt: clean(fields.updated),
        dueDate: clean(fields.duedate) || null,
        slaHighRiskAt: null,
        slaBreachesAt: null,
        blockedBy: [],
        release: null,
        cycleId: null,
      }
    })
    .filter(issue => /^[A-Z][A-Z0-9_]*-\d+$/.test(issue.id) && issue.title !== '')
  const hasMore = page.isLast === false || clean(page.nextPageToken) !== '' || part(nested.pageInfo).hasNextPage === true
  return { issues, hasMore }
}
