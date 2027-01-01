// What fits into the single line, on the desktop and in the terminal. Pure functions without $.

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
  /** Width of the steps badge including its gap, if `status` contains one: it gives way to the title. */
  tasks?: number
}
export type DesktopFit = { badges: number; title: number; hasPriority: boolean; steps: 'both' | 'next' | 'none'; hasTasks: boolean }

/**
 * The number always stays. In this order, these give way: trailing badges, the steps badge,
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
      return { badges, title: Math.min(parts.title, Math.max(0, room(badges))), hasPriority: parts.hasPriority, steps: 'both', hasTasks: true }
    }
  }
  const first = Math.min(1, parts.badges.length)
  const withoutTasks = room(first) + Math.floor((parts.tasks ?? 0) / CHAR)
  if (parts.tasks !== undefined && withoutTasks >= Math.min(parts.title, 12)) {
    return { badges: first, title: Math.min(parts.title, withoutTasks), hasPriority: parts.hasPriority, steps: 'both', hasTasks: false }
  }
  const tight: DesktopFit[] = (['both', 'next', 'none'] as const).flatMap(steps =>
    [parts.hasPriority, false].map(hasPriority => ({ badges: first, title: 0, hasPriority, steps, hasTasks: true })),
  )
  const found = tight.find(fit => used(fit.badges, fit.hasPriority, fit.steps) <= total)
  if (found === undefined) {
    return { badges: 0, title: 0, hasPriority: false, steps: 'none', hasTasks: true }
  }
  // Without the title there may be room for more badges again.
  while (found.badges < parts.badges.length && used(found.badges + 1, found.hasPriority, found.steps) <= total) {
    found.badges += 1
  }
  return found
}

/**
 * The first of `widths` that fits beside everything else, null for none: an extra button never costs
 * a badge, the steps or a readable title.
 */
export function roomForExtra(columns: number, parts: DesktopParts, widths: readonly number[]): number | null {
  const plain = fitDesktop(columns, parts)
  const fits = (width: number): boolean => {
    const fit = fitDesktop(columns, { ...parts, lead: (parts.lead ?? 0) + width })
    return fit.badges === plain.badges && fit.hasTasks === plain.hasTasks && fit.hasPriority === plain.hasPriority && fit.steps === plain.steps && fit.title >= Math.min(plain.title, 24)
  }
  // Where the title is gone already, there is no room to give away.
  return plain.title === 0 && parts.title > 0 ? null : (widths.find(fits) ?? null)
}

// ---------- Terminal ----------

/** One piece of text beside the ticket. The lower `rank`, the longer it stays, at last as `short`; the order on screen is that of the list. */
export type Detail = { text: string; rank: number; short?: string }
export type TerminalParts = {
  ticket: string
  title: string
  details: readonly Detail[]
  /** Names of the steps; empty when none are drawn. */
  steps: readonly string[]
  action: string
}
export type TerminalFit = { hasTicket: boolean; details: string[]; steps: 'names' | 'dots' | 'none'; title: number }

/** Columns between the groups, and " · " between details. */
const GROUP = 2
const DOT_GAP = 3
const TITLE_MIN = 12
const TITLE_MAX = 80
/** From this rank on a detail is only kept when the steps fit as well. */
const MINOR = 2

/** An extra button in the terminal: only if nothing but a few characters of the title has to go. */
export function hasTerminalExtra(columns: number, parts: TerminalParts, extra: string): boolean {
  const plain = fitTerminal(columns, parts)
  const fit = fitTerminal(columns - extra.length - GROUP, parts)
  return fit.hasTicket === plain.hasTicket && fit.steps === plain.steps && fit.details.join() === plain.details.join() && fit.title >= Math.min(plain.title, 24)
}

/**
 * The action always stays. Then, as long as there is room: the ticket number, what is broken (rank 0 and 1),
 * the steps as dots, the other details by rank, the names of the steps, and the title with at least 12 characters.
 */
export function fitTerminal(columns: number, parts: TerminalParts): TerminalFit {
  // The spacer before the action has a gap of its own.
  let left = columns - parts.action.length - GROUP
  const take = (cells: number): boolean => {
    if (cells > left) {
      return false
    }
    left -= cells
    return true
  }
  const hasTicket = parts.ticket === '' || take(parts.ticket.length + GROUP)
  const kept = new Map<Detail, string>()
  const keep = (wanted: (detail: Detail) => boolean): void => {
    for (const detail of [...parts.details].filter(wanted).sort((a, b) => a.rank - b.rank)) {
      const text = [detail.text, detail.short ?? ''].find(one => one !== '' && hasTicket && take(one.length + (kept.size === 0 ? 1 : DOT_GAP)))
      // Nothing less important in place of what does not fit.
      if (text === undefined) {
        return
      }
      kept.set(detail, text)
    }
  }
  keep(detail => detail.rank < MINOR)
  const count = parts.steps.length
  const hasDots = count > 0 && take(count * 2 - 1 + GROUP)
  keep(detail => detail.rank >= MINOR)
  // Each name brings a space, each step after the first also an arrow with its space.
  const hasNames = hasDots && take(parts.steps.reduce((sum, name) => sum + name.length, 0) + count * 3 - 2)
  const room = hasTicket ? Math.min(left - 1, TITLE_MAX) : 0
  return {
    hasTicket,
    details: parts.details.flatMap(detail => kept.get(detail) ?? []),
    steps: hasNames ? 'names' : hasDots ? 'dots' : 'none',
    title: parts.title === '' || room < Math.min(TITLE_MIN, parts.title.length) ? 0 : Math.min(room, parts.title.length),
  }
}
