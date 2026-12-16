// Issues from YouTrack in the shape the band and the lists use for Linear. Pure functions without $.

import type { Issue } from '../types'

type Raw = Record<string, unknown>
const clean = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** My open issues, newest change first. `Assignee: me` finds them where `for: me` stays empty. */
export const MY_ISSUES = 'Assignee: me #Unresolved sort by: updated desc'
export const YOUTRACK_FIELDS = ['State', 'Priority', 'Assignee']
/** The most one call returns, and how many calls a list makes. */
export const YOUTRACK_PAGE = 20
export const YOUTRACK_PAGES = 3

/** States are free text per project: a resolved date decides, then the usual words in German and English. */
export function stateType(state: string, isResolved: boolean): string {
  if (isResolved) return 'completed'
  if (/progress|bearbeitung|arbeit|doing|review|develop|entwicklung|test/i.test(state)) return 'started'
  return /backlog/i.test(state) ? 'backlog' : 'unstarted'
}

/** 1 urgent to 4 low as in Linear, 0 for an unknown name. */
export function priorityRank(name: string): number {
  if (/showstopper|blocker|dringend|urgent/i.test(name)) return 1
  if (/kritisch|critical|major|schwer|hoch|high/i.test(name)) return 2
  if (/normal|mittel|medium/i.test(name)) return 3
  return /minor|niedrig|gering|low/i.test(name) ? 4 : 0
}

/** One page of search_issues. */
export function youtrackPage(payload: unknown): { issues: Issue[]; hasMore: boolean } {
  const page = (payload ?? {}) as Raw
  const rows = Array.isArray(page.issuesPage) ? (page.issuesPage as Raw[]) : []
  const issues = rows
    .map((raw): Issue => {
      const fields = (raw.customFields ?? {}) as Raw
      const status = clean(fields.State)
      return {
        id: clean(raw.id),
        title: clean(raw.summary).replace(/\s+/g, ' '),
        status,
        statusType: stateType(status, raw.resolvedAt !== null && raw.resolvedAt !== undefined),
        priority: priorityRank(clean(fields.Priority)),
        description: '',
        team: clean(raw.project),
        url: /^https:\/\//.test(clean(raw.url)) ? clean(raw.url) : '',
        assignee: clean(fields.Assignee) || null,
        updatedAt: clean(raw.updatedAt),
        dueDate: null,
        slaHighRiskAt: null,
        slaBreachesAt: null,
        blockedBy: [],
        release: null,
        cycleId: null,
      }
    })
    .filter(issue => /^[A-Z][A-Z0-9]*-\d+$/i.test(issue.id) && issue.title !== '')
  return { issues, hasMore: page.hasNextPage === true }
}
