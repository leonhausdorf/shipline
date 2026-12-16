// What fits into the single line on the desktop. Pure function without $.

/**
 * CSS pixels, measured on a screenshot and divided by the app zoom (1.2).
 * Svg widths are CSS pixels too; with screen pixels the line would overflow on the right.
 */
const CELL = 7.5
/** The title is bold. */
const CHAR = 7.5
const CHAR_BOLD = 8.2
/** Padding of the title button: one column plus four px of space on each side. */
const BUTTON_PAD = 24
const ITEM_GAP = 8
const GROUP_GAP = 16

export type DesktopParts = {
  /** Characters of the ticket number and the title. */
  id: number
  title: number
  /** Badge widths in px, most important first. */
  badges: readonly number[]
  hasPriority: boolean
  /** Width of the status icon in px, including the steps badge next to it. */
  status: number
  /** Width of "now" and "up next" in px, 0 if absent. */
  steps: number
  /** Width of "up next" alone. */
  nextStep: number
  /** Width of what is fixed on the left before the title (the Git badges), in px. */
  lead?: number
}
export type DesktopFit = { badges: number; title: number; hasPriority: boolean; steps: 'both' | 'next' | 'none' }

/**
 * The number always stays. In this order, these give way: trailing badges,
 * the title, the priority, the current step, the next one, and finally the first badge.
 */
export function fitDesktop(columns: number, parts: DesktopParts): DesktopFit {
  const total = columns * CELL - 8
  const fixed = Math.max(16, parts.status) + ITEM_GAP + parts.id * CHAR_BOLD + (parts.lead ?? 0)
  const used = (badges: number, hasPriority: boolean, steps: DesktopFit['steps']): number =>
    fixed +
    parts.badges.slice(0, badges).reduce((sum, width) => sum + width + ITEM_GAP, 0) +
    (hasPriority ? 16 + ITEM_GAP : 0) +
    (steps === 'none' || parts.steps === 0 ? 0 : GROUP_GAP + (steps === 'both' ? parts.steps : parts.nextStep))
  const room = (badges: number): number => Math.floor((total - used(badges, parts.hasPriority, 'both') - BUTTON_PAD) / CHAR)
  for (let badges = parts.badges.length; badges >= Math.min(1, parts.badges.length); badges -= 1) {
    if (room(badges) >= Math.min(parts.title, badges > 1 ? 16 : 12)) {
      return { badges, title: Math.min(parts.title, Math.max(0, room(badges))), hasPriority: parts.hasPriority, steps: 'both' }
    }
  }
  const first = Math.min(1, parts.badges.length)
  const tight: DesktopFit[] = (['both', 'next', 'none'] as const).flatMap(steps =>
    [parts.hasPriority, false].map(hasPriority => ({ badges: first, title: 0, hasPriority, steps })),
  )
  return tight.find(fit => used(fit.badges, fit.hasPriority, fit.steps) <= total) ?? { badges: 0, title: 0, hasPriority: false, steps: 'none' }
}
