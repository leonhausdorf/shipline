// Badges, step indicator and divider as Svg for the desktop. Pure functions without $.

import type { ActKind, Badge, BadgeIcon, BadgeTone, Deploy, IssueRow, PlanItem } from '../types'
import { ACTS } from './acts'
import type { FlowItem } from './flow'
import { t } from './i18n'

export type Drawn = { source: string; width: number; alt: string }
export const BADGE_HEIGHT = 22

/** Segoe UI 600 at 12 px, measured; other characters count as 7. */
const CHAR_WIDTH: Record<string, number> = {
  a: 6.26, b: 7.23, c: 5.64, d: 7.23, e: 6.38, f: 4.14, g: 7.23, h: 6.98, i: 3.13, j: 3.13, k: 6.3, l: 3.13, m: 10.63,
  n: 7, o: 7.17, p: 7.23, q: 7.23, r: 4.44, s: 5.17, t: 4.34, u: 7, v: 6.09, w: 9.08, x: 6.01, y: 6.1, z: 5.57,
  ä: 6.26, ö: 7.17, ü: 7, ß: 6.98, A: 8.06, B: 7.25, C: 7.45, D: 8.61, E: 6.21, F: 6.03, G: 8.37, H: 8.82, I: 3.5,
  J: 4.76, K: 7.33, L: 5.87, M: 11.09, N: 9.21, O: 9.07, P: 7.01, Q: 9.07, R: 7.47, S: 6.53, T: 6.62, U: 8.44, V: 7.7,
  W: 11.59, X: 7.43, Y: 6.93, Z: 7.04, Ä: 8.06, Ö: 9.07, Ü: 8.44, '0': 6.66, '1': 4.83, '2': 6.66, '3': 6.66, '4': 6.91,
  '5': 6.66, '6': 6.7, '7': 6.43, '8': 6.66, '9': 6.7, ' ': 3.3, '#': 7.1, '/': 4.96, '.': 2.89, ',': 2.89, ':': 2.89,
  '-': 4.82, '+': 8.33, '%': 10.08, '&': 8.58, '(': 3.98, ')': 3.98, '…': 9.76,
}

const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// ---------- Style ----------
// Tinted fill with 6 px corner radius, text and icon in the bright color.

/** Bright sibling of each fill color, for text and icon on a tinted fill (dark theme). */
const BRIGHT: Record<string, string> = {
  '#57606a': '#b1bac4',
  '#0969da': '#58a6ff',
  '#1a7f37': '#3fb950',
  '#9a6700': '#d29922',
  '#cf222e': '#f85149',
  '#b4532f': '#f0885c',
  '#8250df': '#a371f7',
  '#5e6ad2': '#8b93f8',
}
function bright(fill: string): string {
  const known = BRIGHT[fill.toLowerCase()]
  if (known !== undefined) {
    return known
  }
  const mixed = [1, 3, 5].map(at => Math.round(parseInt(fill.slice(at, at + 2), 16) * 0.45 + 255 * 0.55))
  return `#${mixed.map(part => part.toString(16).padStart(2, '0')).join('')}`
}

/** Fill from x0 to x1, 18 high; `left` and `right` say which side is rounded. Returns markup and foreground color. */
function surface(x0: number, x1: number, fill: string, left = true, right = true): { shape: string; ink: string } {
  const rl = left ? 6 : 0
  const rr = right ? 6 : 0
  const d =
    `M${x0 + rl} 0H${x1 - rr}` +
    (rr > 0 ? `A${rr} ${rr} 0 0 1 ${x1} ${rr}V${18 - rr}A${rr} ${rr} 0 0 1 ${x1 - rr} 18` : 'V18') +
    `H${x0 + rl}` +
    (rl > 0 ? `A${rl} ${rl} 0 0 1 ${x0} ${18 - rl}V${rl}A${rl} ${rl} 0 0 1 ${x0 + rl} 0` : 'V0') +
    'Z'
  const ink = bright(fill)
  return { shape: `<path d="${d}" fill="${ink}" fill-opacity="0.17"/>`, ink }
}

const FONT = `font-family="'Segoe UI', -apple-system, system-ui, sans-serif" font-size="12" font-weight="600"`
const marks = (ink: string): string => `fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"`
/** Icons are drawn in white; on a tinted fill they take the text color. */
const inked = (icon: string, ink: string): string => icon.replace(/#fff/g, ink)

/**
 * For buttons: without the free margin at top and bottom. On hover the app lays a fill
 * exactly over the image; with a margin it would stick out beyond the badge.
 */
export const PRESS_HEIGHT = 18
export const pressable = (one: Drawn): Drawn => ({
  ...one,
  source: one.source.replace(`height="${BADGE_HEIGHT}" viewBox="0 -2.5 ${one.width} ${BADGE_HEIGHT}"`, `height="${PRESS_HEIGHT}" viewBox="0 0 ${one.width} ${PRESS_HEIGHT}"`),
})

/**
 * Inside every badge, chip and label: 8 px to the edge, 4 px from icon to word. Icons sit on a 12 px grid.
 * The text gets the width it was measured with (`textLength`), so the room after it is the same in every font:
 * left to the font, it shrank to 1 px on macOS.
 */
const PAD = 8
const ICON = 12
const TO_WORD = 4
const WORD_AT = PAD + ICON + TO_WORD
/** Between the widths of Segoe UI and the macOS font, so neither is stretched by more than 3 %. */
const BETWEEN = 1.03
/** Width of a text and the attribute that holds it there; text with unmeasured characters keeps its own width. */
function fitted(text: string, table: Record<string, number>, other: number, scale = 1): { width: number; hold: string } {
  const letters = [...text]
  const width = Math.round(letters.reduce((sum, ch) => sum + (table[ch] ?? other), 0) * scale * BETWEEN * 10) / 10
  return { width, hold: letters.length > 1 && letters.every(ch => table[ch] !== undefined) ? ` textLength="${width}" lengthAdjust="spacing"` : '' }
}
const word = (text: string): { width: number; hold: string } => fitted(text, CHAR_WIDTH, 7)

/** Badge with icon and text, half a px lower than the box: that is where the middle of the capitals sits (measured). `icon` is drawn on the 12 x 12 grid. */
export function pillSvg(icon: string, text: string, fill: string, alt: string, at = { icon: PAD, text: WORD_AT }): Drawn {
  const { width: textWidth, hold } = word(text)
  // Without text a round badge: just the icon, centered.
  const width = text === '' ? at.icon * 2 + 12 : Math.round(at.text + textWidth + PAD)
  const { shape, ink } = surface(0, width, fill)
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${BADGE_HEIGHT}" viewBox="0 -2.5 ${width} ${BADGE_HEIGHT}">` +
    `<title>${escape(alt)}</title>${shape}` +
    `<g transform="translate(${at.icon} 3)" ${marks(ink)}>${inked(icon, ink)}</g>` +
    `<text x="${at.text}" y="8.6"${hold} dominant-baseline="central" fill="${ink}" ${FONT}>${escape(text)}</text></svg>`
  return { source, width, alt }
}

/** Segoe UI medium at 13 px, measured in Chromium (December 2026); widths scale with the size. Others count as 7.2. */
const MEDIUM_13: Record<string, number> = {"0": 7.22, "1": 5.23, "2": 7.22, "3": 7.22, "4": 7.49, "5": 7.22, "6": 7.26, "7": 6.97, "8": 7.22, "9": 7.26, " ": 3.57, "!": 3.95, "\"": 5.69, "#": 7.69, "$": 7.22, "%": 10.92, "&": 9.3, "'": 3.36, "(": 4.32, ")": 4.32, "*": 5.64, "+": 9.03, ",": 3.14, "-": 5.22, ".": 3.14, "/": 5.38, ":": 3.14, ";": 3.14, "<": 9.03, "=": 9.03, ">": 9.03, "?": 5.77, "@": 12.41, "A": 8.73, "B": 7.85, "C": 8.07, "D": 9.32, "E": 6.73, "F": 6.53, "G": 9.06, "H": 9.56, "I": 3.79, "J": 5.15, "K": 7.94, "L": 6.35, "M": 12.02, "N": 9.97, "O": 9.83, "P": 7.6, "Q": 9.83, "R": 8.09, "S": 7.08, "T": 7.17, "U": 9.14, "V": 8.34, "W": 12.56, "X": 8.05, "Y": 7.5, "Z": 7.63, "[": 4.32, "\\": 5.26, "]": 4.32, "^": 9.03, "_": 5.4, "`": 3.75, "a": 6.79, "b": 7.83, "c": 6.11, "d": 7.83, "e": 6.91, "f": 4.48, "g": 7.83, "h": 7.57, "i": 3.4, "j": 3.4, "k": 6.82, "l": 3.4, "m": 11.51, "n": 7.59, "o": 7.76, "p": 7.83, "q": 7.83, "r": 4.81, "s": 5.6, "t": 4.7, "u": 7.59, "v": 6.6, "w": 9.83, "x": 6.51, "y": 6.61, "z": 6.04, "{": 4.32, "|": 3.62, "}": 4.32, "~": 9.03, "Ä": 8.73, "Ö": 9.83, "Ü": 9.14, "ä": 6.79, "ö": 7.76, "ü": 7.59, "ß": 7.56, "é": 6.91, "è": 6.91, "á": 6.79, "à": 6.79, "ç": 6.11, "„": 5.58, "“": 5.58, "”": 5.58, "‘": 3.33, "’": 3.33, "…": 10.58, "–": 6.5, "·": 3.14}

const mediumWord = (text: string, size: number): { width: number; hold: string } => fitted(text, MEDIUM_13, 7.2, size / 13)

/** Icon and word in one color without a surface, 17 px high like a footnote line: the status in the preview head. */
export function labelSvg(icon: string, text: string, color: string, alt: string): Drawn {
  // A 16 px icon stands before its word like any other icon in a row: 8 px.
  const start = 16 + PAD
  const { width: textWidth, hold } = mediumWord(text, 13)
  const width = Math.ceil(start + textWidth)
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="17" viewBox="0 0 ${width} 17">` +
    `<title>${escape(alt)}</title>${placed(icon, 0, 0.5, 16)}` +
    // y measured: "central" centres the em box, so the capitals sat 1.4 px low; 7.5 puts their middle at 8.5.
    `<text x="${start}" y="7.5"${hold} dominant-baseline="central" fill="${color}" font-family="'Segoe UI', -apple-system, system-ui, sans-serif" font-size="13" font-weight="500">${escape(text)}</text></svg>`
  return { source, width, alt }
}

/** Height of a property chip in the ticket preview. */
export const CHIP_HEIGHT = 20

/** A 16 px icon (svg16) placed into another Svg at x, y with the given size. */
function placed(icon: string, x: number, y: number, size: number): string {
  return icon.replace(/^<svg\b[^>]*?width="16" height="16"/, `<svg x="${x}" y="${y}" width="${size}" height="${size}"`)
}

/**
 * Property chip as in Linear: a quiet surface, the icon keeps its own color, the text stays readable.
 * Without an icon the text starts at the edge.
 */
export function chipSvg(icon: string, text: string, alt: string, tone: 'neutral' | 'warning' | 'error' = 'neutral'): Drawn {
  // A warning keeps the shape of every chip and only takes the color of its tone: surface, edge and text.
  const ink = { neutral: '#8b949e', warning: '#e2b203', error: '#f85149' }[tone]
  const words = tone === 'neutral' ? '#e6edf3' : ink
  const { width: textWidth, hold } = mediumWord(text, 12)
  const start = icon === '' ? PAD : PAD + 14 + TO_WORD
  const width = Math.round(start + textWidth + PAD)
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${CHIP_HEIGHT}" viewBox="0 0 ${width} ${CHIP_HEIGHT}">` +
    `<title>${escape(alt)}</title><rect x="0.5" y="0.5" width="${width - 1}" height="${CHIP_HEIGHT - 1}" rx="6" fill="${ink}" fill-opacity="0.14" stroke="${ink}" stroke-opacity="${tone === 'neutral' ? 0.22 : 0.4}"/>` +
    // In a colored chip the icon takes the color too: grey strokes and fills become the tone's.
    (icon === '' ? '' : placed(tone === 'neutral' ? icon : icon.replaceAll('#8b949e', ink), PAD, 3, 14)) +
    // y measured: 9.4 puts the middle of the capitals on the middle of the chip (10).
    `<text x="${start}" y="9.4"${hold} dominant-baseline="central" fill="${words}" font-family="'Segoe UI', -apple-system, system-ui, sans-serif" font-size="12" font-weight="500">${escape(text)}</text></svg>`
  return { source, width, alt }
}

const AVATAR_FILLS = ['#8957e5', '#1f6feb', '#bf3989', '#2da44e', '#bc4c00', '#0969da', '#9a6700', '#cf222e']

/** Round avatar with initials, the color fixed per name, as svg16 so chips and comments can place it. */
export function avatarSvg(name: string): string {
  const initials = name
    .split(/\s+/)
    .filter(part => part !== '')
    .slice(0, 2)
    .map(part => part[0]!.toUpperCase())
    .join('')
  const fill = AVATAR_FILLS[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_FILLS.length]!
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">' +
    `<title>${escape(name)}</title><circle cx="8" cy="8" r="8" fill="${fill}"/>` +
    `<text x="8" y="8.4" text-anchor="middle" dominant-baseline="central" fill="#fff" font-family="'Segoe UI', -apple-system, system-ui, sans-serif" font-size="7" font-weight="600">${escape(initials)}</text></svg>`
  )
}

/**
 * Two facts in one badge: on the left icon and text with a straight right edge, a narrow gap,
 * on the right an icon in its own color that closes the badge with a round end.
 */
export function splitPill(icon: string, text: string, fill: string, endIcon: string, endFill: string, alt: string): Drawn {
  const { width: textWidth, hold } = word(text)
  // Without text the head carries only the icon.
  const left = text === '' ? PAD + ICON + PAD : Math.round(WORD_AT + textWidth + PAD)
  const start = left + 2
  const width = start + PAD + ICON + PAD
  const head = surface(0, left, fill, true, false)
  const tail = surface(start, width, endFill, false, true)
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${BADGE_HEIGHT}" viewBox="0 -2.5 ${width} ${BADGE_HEIGHT}">` +
    `<title>${escape(alt)}</title>${head.shape}${tail.shape}` +
    `<g transform="translate(8 3)" ${marks(head.ink)}>${inked(icon, head.ink)}</g><g transform="translate(${start + PAD} 3)" ${marks(tail.ink)}>${inked(endIcon, tail.ink)}</g>` +
    `<text x="${WORD_AT}" y="8.6"${hold} dominant-baseline="central" fill="${head.ink}" ${FONT}>${escape(text)}</text></svg>`
  return { source, width, alt }
}

/** Dark enough for white text (at least 4.5:1). Every color here needs its bright sibling in BRIGHT. */
export const TONE_FILL: Record<BadgeTone, string> = {
  neutral: '#57606a',
  info: '#0969da',
  success: '#1a7f37',
  warning: '#9a6700',
  danger: '#cf222e',
}

const BADGE_PATH: Record<BadgeIcon, string> = {
  deploy: '<path d="M6 .9c2.1 1.3 3 3.3 3 5.5L7.7 8.3H4.3L3 6.4C3 4.2 3.9 2.2 6 .9Z"/><circle cx="6" cy="4.7" r="1"/><path d="M4.3 8.3 2.9 10.7M7.7 8.3 9.1 10.7M6 9.7v1.4"/>',
  agents: '<circle cx="4.2" cy="3.8" r="1.9"/><path d="M1 10.5c0-2 1.4-3.2 3.2-3.2s3.2 1.2 3.2 3.2M8 2.1a1.9 1.9 0 0 1 0 3.5M9 7.5c1.2.4 2 1.4 2 3"/>',
  test: '<path d="M4.5 1.2h3M5 1.2v3.3L2 9.6c-.4.7.1 1.4.8 1.4h6.4c.7 0 1.2-.7.8-1.4L7 4.5V1.2M3.4 7.5h5.2"/>',
  bug: '<rect x="3.6" y="3.8" width="4.8" height="6.7" rx="2.4"/><path d="M4.4 3.6a1.6 1.6 0 0 1 3.2 0M1.2 4.5l2.4 1M1 7.3h2.6M1.4 10.3l2.4-1.2M10.8 4.5l-2.4 1M11 7.3H8.4M10.6 10.3 8.2 9.1"/>',
  wait: '<circle cx="6" cy="6" r="4.8"/><path d="M6 3.2V6l1.9 1.2"/>',
  review: '<path d="M.9 6S2.7 2.6 6 2.6 11.1 6 11.1 6 9.3 9.4 6 9.4.9 6 .9 6Z"/><circle cx="6" cy="6" r="1.4"/>',
  search: '<circle cx="5.2" cy="5.2" r="3.7"/><path d="m8 8 2.9 2.9"/>',
  data: '<ellipse cx="6" cy="2.8" rx="4.3" ry="1.6"/><path d="M1.7 2.8v6.4c0 .9 1.9 1.6 4.3 1.6s4.3-.7 4.3-1.6V2.8M1.7 6c0 .9 1.9 1.6 4.3 1.6s4.3-.7 4.3-1.6"/>',
  security: '<path d="M6 1 1.9 2.6v3.2c0 2.5 1.7 4.3 4.1 5.2 2.4-.9 4.1-2.7 4.1-5.2V2.6Z"/>',
  design: '<path d="M1.3 10.7 2 8 8.3 1.7a1.4 1.4 0 0 1 2 2L4 10Z"/><path d="m7.2 2.8 2 2"/>',
  doc: '<path d="M7 1.2H3.2c-.6 0-1 .4-1 1v7.6c0 .6.4 1 1 1h5.6c.6 0 1-.4 1-1V4Z"/><path d="M7 1.2V4h2.8M4.2 6.5h3.6M4.2 8.5h3.6"/>',
  alert: '<path d="M6 1.4 11 10.4H1Z"/><path d="M6 4.8v2.4M6 8.9v.1"/>',
}

/** State of a CI run or a deployment as the end cap of a two-part badge. */
export const CI_MARK = {
  pending: {
    fill: '#b4532f',
    icon:
      '<circle cx="6" cy="6" r="4.4" stroke-opacity="0.35" stroke-width="1.7"/><circle cx="6" cy="6" r="4.4" stroke-width="1.7" stroke-dasharray="8 30">' +
      '<animateTransform attributeName="transform" type="rotate" from="0 6 6" to="360 6 6" dur="1.2s" repeatCount="indefinite"/></circle>',
  },
  pass: { fill: TONE_FILL.success, icon: '<path d="m2.4 6.3 2.4 2.4 4.8-5.2" stroke-width="1.7"/>' },
  fail: { fill: TONE_FILL.danger, icon: '<path d="m2.8 2.8 6.4 6.4m0-6.4-6.4 6.4" stroke-width="1.7"/>' },
}

/**
 * Deployment as a rocket; the badge color also states the status as a mark:
 * info running, success done, danger failed. The text is in the tooltip.
 */
export function deployPill(badge: Badge): Drawn {
  const state = badge.tone === 'info' ? CI_MARK.pending : badge.tone === 'success' ? CI_MARK.pass : badge.tone === 'danger' ? CI_MARK.fail : null
  return state === null
    ? pillSvg(BADGE_PATH.deploy, '', TONE_FILL[badge.tone], badge.label, { icon: 6, text: 0 })
    : splitPill(BADGE_PATH.deploy, '', TONE_FILL.info, state.icon, state.fill, `Deployment: ${badge.label}`)
}

/** Self-detected deployment. */
export function deployBadge(deploy: Deploy): Drawn {
  const mark = CI_MARK[deploy.state]
  return splitPill(BADGE_PATH.deploy, '', TONE_FILL.info, mark.icon, mark.fill, t().deploy.alt(deploy.state, deploy.source))
}

/** Claude's badge. If the text starts with a count ("3 agents"), icon and number are enough; the word goes in the tooltip. */
export function badgeSvg(badge: Badge): Drawn {
  const count = /^(\d+)\s+\S/.exec(badge.label)?.[1]
  return pillSvg(BADGE_PATH[badge.icon], count ?? badge.label, TONE_FILL[badge.tone], badge.label)
}

/** Linear status as fill color, dark enough for white text. */
function statusFill(row: IssueRow): string {
  switch (row.statusType) {
    case 'started':
      return /review/i.test(row.status) ? TONE_FILL.success : TONE_FILL.warning
    case 'completed':
      return '#5e6ad2'
    default:
      return TONE_FILL.neutral
  }
}

/**
 * Progress in the style of the Linear statuses: empty circle, growing pie slice, finally a full circle
 * with a check mark. The slice is never smaller than an eighth, or the first step would not be visible.
 */
export function progressIcon(done: number, total: number): string {
  if (done >= total) {
    return `<circle cx="6" cy="6" r="6" fill="#fff" stroke="none"/><path d="m3.4 6.2 1.8 1.8 3.4-3.7" stroke="#1c2128" stroke-width="1.6"/>`
  }
  const outline = '<circle cx="6" cy="6" r="5.3" stroke-width="1.4"/>'
  if (done <= 0) {
    return outline
  }
  const share = Math.min(0.875, Math.max(0.125, done / total))
  const angle = 2 * Math.PI * share
  const x = (6 + 3.3 * Math.sin(angle)).toFixed(2)
  const y = (6 - 3.3 * Math.cos(angle)).toFixed(2)
  return `${outline}<path d="M6 6V2.7A3.3 3.3 0 ${share > 0.5 ? 1 : 0} 1 ${x} ${y}Z" fill="#fff" stroke="none"/>`
}

/** Task progress. With a ticket only the number, in the color of the Linear status, whose icon stands on its own in front. Without a ticket the badge carries its own icon. */
export function planBadge(plan: readonly PlanItem[], issue: IssueRow | null = null): Drawn | null {
  if (plan.length < 2) {
    return null
  }
  const done = plan.filter(item => item.state === 'done').length
  const active = plan.find(item => item.state === 'active')
  const progress = t().band.tasks(done, plan.length, active?.text ?? null)
  const text = `${done}/${plan.length}`
  return issue === null
    ? pillSvg(progressIcon(done, plan.length), text, TONE_FILL.neutral, progress)
    : pillSvg('', text, statusFill(issue), progress, { icon: 0, text: PAD })
}

// ---------- Now and up next ----------

/** Open review comments: a speech bubble. */
export const THREADS_PATH = '<path d="M2.2 1.6h7.6c.6 0 1 .4 1 1v4.8c0 .6-.4 1-1 1H6L3.4 10.6V8.4H2.2c-.6 0-1-.4-1-1V2.6c0-.6.4-1 1-1Z"/><path d="M4 4h4M4 6h2.4"/>'
export type FlowIcon = ActKind | 'chain' | 'comment' | 'fix' | 'go' | 'finish' | 'stop' | 'alert'

const OTHER_PATH: Record<Exclude<FlowIcon, ActKind>, string> = {
  comment: THREADS_PATH,
  chain: '<path d="M1.8 2.4v7.2L6 6ZM6.2 2.4v7.2L10.4 6Z"/>',
  fix: BADGE_PATH.bug,
  alert: BADGE_PATH.alert,
  stop: '<path d="M4 1.2h4L10.8 4v4L8 10.8H4L1.2 8V4ZM4.4 4.4l3.2 3.2M7.6 4.4 4.4 7.6"/>',
  go: '<path d="M3.5 2v8l6-4Z"/>',
  finish: '<path d="M2.6 11V1.4M2.6 2c2.6-1.4 4.2 1.2 7.2 0v5.2c-3 1.2-4.6-1.4-7.2 0"/>',
}
const flowPath = (icon: FlowIcon): string => (icon in ACTS ? ACTS[icon as ActKind].icon : OTHER_PATH[icon as keyof typeof OTHER_PATH])

const MARK_PATH = {
  running: CI_MARK.pending.icon,
  done: CI_MARK.pass.icon,
  failed: CI_MARK.fail.icon,
  blocked: '<path d="M2 6h8" stroke-width="1.9"/>',
  waiting: '<path d="M4 2.6v6.8M8 2.6v6.8" stroke-width="1.9"/>',
}

const FLOW_FILL: Record<FlowItem['tone'], string> = {
  active: '#b4532f',
  done: TONE_FILL.success,
  failed: TONE_FILL.danger,
  next: TONE_FILL.neutral,
  missing: TONE_FILL.warning,
}

const at = (x: number, y: number, ink: string, icon: string, scale = 1): string =>
  `<g transform="translate(${x} ${y})${scale === 1 ? '' : ` scale(${scale})`}" ${marks(ink)}>${inked(icon, ink)}</g>`
const label = (x: number, ink: string, text: string): string =>
  `<text x="${x}" y="8.6"${word(text).hold} dominant-baseline="central" fill="${ink}" ${FONT}>${escape(text)}</text>`

/** Only one step: icon and word, the mark sits at the corner of the icon as usual. */
export function flowBadge(item: FlowItem, role: 'now' | 'next'): Drawn {
  const alt = `${t().flow[role]}: ${item.hint}`
  const fill = FLOW_FILL[item.tone]
  if (item.mark === undefined || item.mark === null) {
    return pillSvg(flowPath(item.icon), item.word, fill, alt)
  }
  const ink = bright(fill)
  const textAt = stepHead(item, ink).width - PAD + TO_WORD
  const width = Math.round(textAt + word(item.word).width + PAD)
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${BADGE_HEIGHT}" viewBox="0 -2.5 ${width} ${BADGE_HEIGHT}">` +
    `<title>${escape(alt)}</title>${surface(0, width, fill).shape}${stepHead(item, ink).inner}${label(textAt, ink, item.word)}</svg>`
  return { source, width, alt }
}

/** Cutout in the icon so the mark stands clear at the bottom right. */
const CUT =
  '<mask id="corner" maskUnits="userSpaceOnUse" x="-2" y="-2" width="18" height="18"><rect x="-2" y="-2" width="18" height="18" fill="white" stroke="none"/>' +
  '<circle cx="11" cy="10" r="4.7" fill="black" stroke="none"/></mask>'

/** Icon with a mark at its corner: 8 px, the icon and its mark (16 px), 8 px. */
export const STEP_ICON_WIDTH = PAD + 16 + PAD

/** Head of the badge: what happened (icon) and, at its corner, how it ended. Returns width and content. */
function stepHead(now: FlowItem, ink: string): { width: number; inner: string } {
  const icon = flowPath(now.icon)
  if (now.mark === undefined || now.mark === null) {
    return { width: PAD + ICON + PAD, inner: at(PAD, 3, ink, icon) }
  }
  // The mark is drawn bolder than the icon, otherwise it would get lost at this size.
  const mark = MARK_PATH[now.mark].replace(/stroke-width="[\d.]+"/g, 'stroke-width="2.5"')
  return { width: STEP_ICON_WIDTH, inner: `${at(PAD, 2, ink, `${CUT}<g mask="url(#corner)">${icon}</g>`)}${at(15, 8, ink, mark, 0.68)}` }
}

/** Icon with mark as its own small badge, for the legend. */
export function stepIcon(item: FlowItem): Drawn {
  // As wide with a mark as without, so the words of a list start at one line.
  const ink = bright(FLOW_FILL[item.tone])
  const width = STEP_ICON_WIDTH
  const inner = item.mark === undefined || item.mark === null ? at((width - ICON) / 2, 3, ink, flowPath(item.icon)) : stepHead(item, ink).inner
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${BADGE_HEIGHT}" viewBox="0 -2.5 ${width} ${BADGE_HEIGHT}">` +
    `<title>${escape(item.hint)}</title>${surface(0, width, FLOW_FILL[item.tone]).shape}${inner}</svg>`
  return { source, width, alt: item.hint }
}

/** "Now" as a head cut off straight, joined by "up next" with a word: the same shape as PR and CI. */
export function joinedStep(now: FlowItem, next: FlowItem): Drawn {
  const headInk = bright(FLOW_FILL[now.tone])
  const { width: end, inner } = stepHead(now, headInk)
  const start = end + 2
  const width = Math.round(start + WORD_AT + word(next.word).width + PAD)
  const head = surface(0, end, FLOW_FILL[now.tone], true, false)
  const tail = surface(start, width, FLOW_FILL[next.tone], false, true)
  const alt = `${t().flow.now}: ${now.hint}. ${t().flow.next}: ${next.hint}`
  const source =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${BADGE_HEIGHT}" viewBox="0 -2.5 ${width} ${BADGE_HEIGHT}">` +
    `<title>${escape(alt)}</title>${head.shape}${tail.shape}${inner}${at(start + PAD, 3, tail.ink, flowPath(next.icon))}${label(start + WORD_AT, tail.ink, next.word)}</svg>`
  return { source, width, alt }
}

/** A 16 px icon in the middle of the column of `stepIcon`, for lists that stand below each other. */
export const columnIcon = (icon: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${STEP_ICON_WIDTH}" height="20" viewBox="0 0 ${STEP_ICON_WIDTH} 20"><g transform="translate(${(STEP_ICON_WIDTH - 16) / 2} 2)">${icon}</g></svg>`

/** Card icons: 24 x 20 px, the icon 14 px in a 16 px column, then 8 px of space before the text. */
export function cardSvg(path: string, fill: string): string {
  const ink = bright(fill)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="20" viewBox="0 0 24 20"><g transform="translate(1 3) scale(1.1667)" ${marks(ink)}>${inked(path, ink)}</g></svg>`
}
const BRANCH_PATH = '<circle cx="3" cy="2.4" r="1.4"/><circle cx="3" cy="9.6" r="1.4"/><circle cx="9" cy="3.4" r="1.4"/><path d="M3 3.8v4.4M9 4.8c0 2-6 1.4-6 3.4"/>'
export const cardIcon = (icon: 'ticket' | 'branch', tone: BadgeTone): string => cardSvg(icon === 'branch' ? BRANCH_PATH : ACTS.ticket.icon, TONE_FILL[tone])
export const ciIcon = (state: keyof typeof CI_MARK): string => cardSvg(CI_MARK[state].icon, CI_MARK[state].fill)
export const badgeIcon = (badge: Badge): string => cardSvg(BADGE_PATH[badge.icon], TONE_FILL[badge.tone])
export const flowIcon = (item: FlowItem): string => cardSvg(flowPath(item.icon), FLOW_FILL[item.tone])
export const progressGlyph = (done: number, total: number): string => cardSvg(progressIcon(done, total), TONE_FILL.neutral)
