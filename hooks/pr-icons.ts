// Marks and colors of the PR states, shared by badge and card.

import type { PrState } from '../types'
import { TONE_FILL, cardSvg } from './badges'

/** GitHub colors of the PR states, dark enough for white text. */
export const PR_COLOR: Record<PrState, string> = {
  draft: TONE_FILL.neutral,
  open: TONE_FILL.success,
  review: TONE_FILL.success,
  approved: TONE_FILL.success,
  behind: TONE_FILL.warning,
  changes: TONE_FILL.danger,
  conflict: TONE_FILL.danger,
  blocked: TONE_FILL.warning,
  merged: '#8250df',
  closed: TONE_FILL.danger,
}
/** GitHub paths (Octicons, MIT), 16 x 16 grid. */
const PR_PATH: Partial<Record<PrState, string>> & { open: string } = {
  draft: 'M3.25 1A2.25 2.25 0 0 1 4 5.372v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.251 2.251 0 0 1 3.25 1Zm9.5 14a2.25 2.25 0 1 1 0-4.5 2.25 2.25 0 0 1 0 4.5ZM2.5 3.25a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0ZM3.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm9.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5ZM14 7.5a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Zm0-4.25a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z',
  open: 'M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z',
  merged: 'M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z',
  closed: 'M3.25 1A2.25 2.25 0 0 1 4 5.372v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.251 2.251 0 0 1 3.25 1Zm9.5 5.5a.75.75 0 0 1 .75.75v3.378a2.251 2.251 0 1 1-1.5 0V7.25a.75.75 0 0 1 .75-.75Zm-2.03-5.273a.75.75 0 0 1 1.06 0l.97.97.97-.97a.748.748 0 0 1 1.265.332.75.75 0 0 1-.205.729l-.97.97.97.97a.751.751 0 0 1-.018 1.042.751.751 0 0 1-1.042.018l-.97-.97-.97.97a.749.749 0 0 1-1.275-.326.749.749 0 0 1 .215-.734l.97-.97-.97-.97a.75.75 0 0 1 0-1.06ZM2.5 3.25a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0ZM3.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm9.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z',
}

/** Custom marks for states GitHub has no icon for; on the 12 x 12 grid, as lines. */
const PR_MARK: Partial<Record<PrState, string>> = {
  conflict: '<path d="M6 1.4 11 10.4H1Z"/><path d="M6 4.8v2.4M6 8.9v.1"/>',
  review: '<path d="M.9 6S2.7 2.6 6 2.6 11.1 6 11.1 6 9.3 9.4 6 9.4.9 6 .9 6Z"/><circle cx="6" cy="6" r="1.4"/>',
  // A person with a check mark, and an arrow up to a line: the target branch is ahead.
  approved: '<circle cx="4.6" cy="3.6" r="2.1"/><path d="M1 10.6c0-2.2 1.5-3.5 3.6-3.5.9 0 1.7.2 2.3.7M7.3 9.2l1.4 1.4 2.6-3"/>',
  behind: '<path d="M2 1.4h8M6 10.8V4.2M3.2 7 6 4.2 8.8 7"/>',
  changes: '<path d="M2.2 1.6h7.6c.6 0 1 .4 1 1v4.8c0 .6-.4 1-1 1H6L3.4 10.6V8.4H2.2c-.6 0-1-.4-1-1V2.6c0-.6.4-1 1-1Z"/><path d="M4 5h4"/>',
  blocked: '<rect x="2.4" y="5.4" width="7.2" height="5.2" rx="1.2"/><path d="M4 5.4V3.8a2 2 0 0 1 4 0v1.6"/>',
}

/** Open review comments: a speech bubble. */
export const THREADS_PATH = '<path d="M2.2 1.6h7.6c.6 0 1 .4 1 1v4.8c0 .6-.4 1-1 1H6L3.4 10.6V8.4H2.2c-.6 0-1-.4-1-1V2.6c0-.6.4-1 1-1Z"/><path d="M4 4h4M4 6h2.4"/>'
export const prPath = (state: PrState): string =>
  PR_MARK[state] ?? `<path transform="scale(0.75)" stroke="none" fill="#fff" d="${PR_PATH[state] ?? PR_PATH.open}"/>`
export const prIcon = (state: PrState): string => cardSvg(prPath(state), PR_COLOR[state])
