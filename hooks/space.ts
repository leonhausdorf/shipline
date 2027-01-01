// The one scale for every distance between two things, on every surface. Pure values without $.
//
//   4 px  tight    a heading and its text, one-line entries of a list
//   8 px  near     neighbours in a row, parts of one group, entries of a list with two lines
//  12 px  group    above and below a line, parts that belong to one subject
//  16 px  apart    between clusters in a row, between blocks of a card
//  24 px  section  between the sections of a window
//
// No number of its own belongs next to a gap, margin or padding: dev/raster measures every distance against this scale.

export const PX = { tight: 4, near: 8, group: 12, apart: 16, section: 24 } as const

/** What a spacing prop takes: a number in the surface's own unit, or a named step of the desktop app. */
type Step = number | 'xs' | 'sm' | 'md'
export type Spacing = {
  /** Side by side. No 4 px step: the desktop app has none that holds in every font. */
  across: { near: Step; group: Step; apart: Step }
  /** One below the other. `entry` is `near` between list entries of two lines: in the terminal they need an empty line. */
  down: Record<keyof typeof PX | 'entry', number>
  /**
   * Look of the one title of a window. Below it every surface has the same roles: a name is bold, the heading of a
   * section bold and quiet, content plain, and what only accompanies it (status, date, hint) quiet.
   */
  title: { bold: true } | { size: 'heading'; weight: 'semibold' }
}

const down = (line: number): Spacing['down'] => ({
  tight: PX.tight / line,
  near: PX.near / line,
  entry: PX.near / line,
  group: PX.group / line,
  apart: PX.apart / line,
  section: PX.section / line,
})

/**
 * Each surface counts differently, read from its code in January 2027:
 * the desktop app takes numbers down in half lines (10 px) and across in the width of its font's "0", 7.6 px in Segoe UI
 * but 8.8 px on macOS. Its named steps are px in every font (8, 12, 16), so across only those are used.
 * VS Code knows no named steps, counts down in whole lines (18.2 px) and across in its "0" (7.1 to 8.2 px).
 */
const DESKTOP: Spacing = { across: { near: 'xs', group: 'sm', apart: 'md' }, down: down(10), title: { size: 'heading', weight: 'semibold' } }
const VSCODE_CHAR = 7.65
const VSCODE: Spacing = { across: { near: PX.near / VSCODE_CHAR, group: PX.group / VSCODE_CHAR, apart: PX.apart / VSCODE_CHAR }, down: down(18.2), title: { bold: true } }
/** Whole cells: a line is already 16 px or more, so what belongs together touches and sections get one empty line. */
const TERMINAL: Spacing = { across: { near: 1, group: 2, apart: 2 }, down: { tight: 0, near: 0, entry: 1, group: 1, apart: 1, section: 1 }, title: { bold: true } }

export const spacing = (surface: string): Spacing => (surface === 'desktop' ? DESKTOP : surface === 'vscode' ? VSCODE : TERMINAL)

/** A few px across on the desktop for hit areas and frames, where no step fits; the font moves it by up to 8 %. */
export const across = (px: number): number => px / 8.2
/** A height on the desktop: whole lines of 20 px. */
export const tall = (px: number): number => px / 20
