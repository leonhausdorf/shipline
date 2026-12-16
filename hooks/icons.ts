// Status and priority icons modeled on Linear. The shape carries the meaning, color only supports it.

import type { IssueRow } from '../types'
import { t } from './i18n'

const GREY = '#8b949e'

/**
 * Icon in the 16 px box, drawn half a px lower: the desktop app centers the box,
 * and the capitals next to it sit just below center (measured at 120% zoom).
 */
export function svg16(body: string, title: string): string {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -0.5 16 16" fill="none">' +
    `<title>${title.replace(/[&<>]/g, '')}</title>${body}</svg>`
  )
}

const ring = (color: string, dash = ''): string =>
  `<circle cx="8" cy="8" r="6" stroke="${color}" stroke-width="1.6"${dash === '' ? '' : ` stroke-dasharray="${dash}"`}/>`
const CHECK = '<path d="m5.3 8.2 1.9 1.9 3.6-3.9" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>'
const CROSS = '<path d="m6 6 4 4m0-4-4 4" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'

/** Color of a status for text next to its icon: the icon's own color, bright enough for text on the dark card. */
export function statusColor(row: IssueRow): string {
  switch (row.statusType) {
    case 'started':
      return /review/i.test(row.status) ? '#3fb950' : '#e2b203'
    case 'completed':
      return '#8b93f8'
    default:
      return GREY
  }
}

/** Backlog dashed, todo empty, in progress half full, review three quarters, done a check mark, canceled a cross. */
export function statusIcon(row: IssueRow): string {
  const title = `${t().card.status}: ${row.status}`
  switch (row.statusType) {
    case 'started':
      return /review/i.test(row.status)
        ? svg16(`${ring('#3fb950')}<path d="M8 8V4.4A3.6 3.6 0 1 1 4.4 8Z" fill="#3fb950"/>`, title)
        : svg16(`${ring('#e2b203')}<path d="M8 4.4a3.6 3.6 0 0 1 0 7.2Z" fill="#e2b203"/>`, title)
    case 'completed':
      return svg16(`<circle cx="8" cy="8" r="6.8" fill="#5e6ad2"/>${CHECK}`, title)
    case 'canceled':
    case 'duplicate':
      return svg16(`<circle cx="8" cy="8" r="6.8" fill="${GREY}"/>${CROSS}`, title)
    case 'backlog':
    case 'triage':
      return svg16(ring(GREY, '2.2 1.6'), title)
    default:
      return svg16(ring(GREY), title)
  }
}

/** Three bars as in Linear, urgent an exclamation mark; empty when unrated. */
export function priorityIcon(priority: number): string {
  const word = t().card.priorities[priority]
  if (priority === 0 || word === undefined) {
    return ''
  }
  const title = `${t().card.priority}: ${word}`
  if (priority === 1) {
    return svg16(
      '<rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="#e5534b"/><path d="M8 4.6v4" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="11.3" r="1" fill="#fff"/>',
      title,
    )
  }
  const filled = 5 - priority
  const bars = [
    [2, 9, 4.5],
    [6.5, 6, 7.5],
    [11, 3, 10.5],
  ] as const
  return svg16(
    bars
      .map(([x, y, height], index) => `<rect x="${x}" y="${y}" width="3" height="${height}" rx="1" fill="${GREY}" fill-opacity="${index < filled ? 1 : 0.3}"/>`)
      .join(''),
    title,
  )
}

/** The same icon for the card icon column: 24 x 20 px, 16 px icon, 8 px of space. Without an icon an empty circle remains. */
export const cardGlyph = (source: string): string =>
  (source === '' ? svg16(ring(GREY), '') : source).replace('width="16" height="16" viewBox="0 -0.5 16 16"', 'width="24" height="20" viewBox="0 -2 24 20"')
