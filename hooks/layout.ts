// What the band shows: steps, the one next action and how much of it fits the width.

import type { Progress, PullRequest } from '../types'
import { t } from './i18n'
import { stateOf } from './track'
import type { StepState } from './track'

export type StepKind = 'check' | 'commit' | 'push' | 'note' | 'journal' | 'merge'
export type Tone = 'neutral' | 'warning' | 'danger' | 'accent' | 'success'

export type ViewStep = { kind: StepKind; label: string; state: StepState; isNext: boolean; hint: string }

/** The one action on the right: text in the band and suggestion for the prompt. */
export type Action = { text: string; tone: Tone; prompt: string }

export type View = {
  steps: ViewStep[]
  action: Action
  isComplete: boolean
  /** No code change yet: only ticket and a hint. */
  isIdle: boolean
  /** Ticket from the branch, if it differs from the active one. */
  branchHint: string | null
  /** Other tickets of the session besides the active one. */
  extraTickets: number
  /** Work is happening, but not on a ticket yet. */
  isTicketMissing: boolean
}

/** Steps that do not exist everywhere: no ticket without a ticket system, no notes without a notes tool. */
export type Parts = { tickets: boolean; journal: boolean }
const ALL: Parts = { tickets: true, journal: true }

function noteState(progress: Progress): { state: StepState; done: number; firstOpen: string | null } {
  const tickets = progress.tickets
  if (tickets.length === 0) {
    return { state: stateOf(progress.note, progress.lastEdit), done: 0, firstOpen: null }
  }
  const states = tickets.map(ticket => stateOf(progress.notes[ticket], progress.lastEdit))
  const done = states.filter(state => state === 'done').length
  const firstIndex = states.findIndex(state => state !== 'done')
  const firstOpen = firstIndex === -1 ? null : (tickets[firstIndex] ?? null)
  let state: StepState = 'done'
  if (states.includes('failed')) {
    state = 'failed'
  } else if (states.includes('open')) {
    state = 'open'
  } else if (states.includes('stale')) {
    state = 'stale'
  }
  return { state, done, firstOpen }
}

/** A PR problem only applies to what was pushed: after a new change the normal flow counts again. */
function pushState(progress: Progress): StepState {
  const pr = progress.pr
  const own = stateOf(progress.push, progress.lastEdit)
  if (pr === null) {
    return own
  }
  const hasNewWork = progress.edits > 0 && own !== 'done'
  if (pr.state === 'merged') {
    return hasNewWork ? 'stale' : 'done'
  }
  if (pr.state === 'closed') {
    return 'failed'
  }
  if (hasNewWork) {
    return own
  }
  if (pr.state === 'blocked' || pr.state === 'conflict' || pr.state === 'changes' || pr.checks === 'fail') {
    return 'failed'
  }
  return pr.checks === 'pending' ? 'running' : own
}

/** What is left between an open PR and the merge. */
export type MergeNeed = 'ready' | 'update' | 'review' | 'merge'

/** null: there is no open PR, or its state is not known yet. */
export function mergeNeed(pr: PullRequest | null): MergeNeed | null {
  switch (pr?.state ?? null) {
    case null:
    case 'merged':
    case 'closed':
      return null
    case 'draft':
      return 'ready'
    case 'behind':
      return 'update'
    case 'review':
      return 'review'
    default:
      return 'merge'
  }
}

/** Waiting for CI or for a reviewer is nothing Claude can do. */
function mergeState(pr: PullRequest | null): StepState {
  return pr?.checks === 'pending' || pr?.state === 'review' ? 'running' : 'open'
}

function toneOf(state: StepState): Tone {
  if (state === 'failed') {
    return 'danger'
  }
  if (state === 'stale') {
    return 'warning'
  }
  return state === 'running' ? 'accent' : 'neutral'
}

export function viewOf(progress: Progress, parts: Parts = ALL): View {
  const say = t()
  const note = noteState(progress)
  const pr = progress.pr
  const ticketCount = progress.tickets.length
  const push = pushState(progress)
  const all: Array<Omit<ViewStep, 'isNext'>> = [
    { kind: 'check', label: say.steps.label.check, state: stateOf(progress.check, progress.lastEdit), hint: say.steps.hint.check },
    { kind: 'commit', label: say.steps.label.commit, state: stateOf(progress.commit, progress.lastEdit), hint: say.steps.hint.commit },
    {
      kind: 'push',
      label: pr === null ? say.steps.label.push : pr.checks === null ? 'PR' : 'CI',
      state: push,
      hint: pr === null ? say.steps.hint.push : `PR #${pr.number}`,
    },
    {
      kind: 'note',
      label: ticketCount > 1 ? `${say.steps.label.note} ${note.done}/${ticketCount}` : say.steps.label.note,
      state: note.state,
      hint: say.steps.hint.note,
    },
    { kind: 'journal', label: say.steps.label.journal, state: stateOf(progress.journal, progress.lastEdit), hint: say.steps.hint.journal },
    { kind: 'merge', label: say.steps.label.merge, state: mergeState(pr), hint: say.steps.hint.merge },
  ]
  // Without a repository there is nothing to commit; after the merge without a ticket nothing is left to comment.
  const hasGit = progress.isRepo !== false || progress.commit !== null || progress.push !== null
  const isShipped = pr?.state === 'merged' && push === 'done'
  const raw = all.filter(step => {
    if (step.kind === 'commit' || step.kind === 'push') {
      return hasGit
    }
    if (step.kind === 'journal') {
      return parts.journal
    }
    if (step.kind === 'merge') {
      return mergeNeed(pr) !== null
    }
    return step.kind !== 'note' || progress.ticket !== null || (parts.tickets && !isShipped)
  })
  const isIdle = progress.edits === 0 && progress.commit === null && progress.push === null
  // A PR problem comes before everything; when idle only the PR counts.
  const prStep = pr !== null && (push === 'failed' || (isIdle && push === 'running')) ? raw.find(step => step.kind === 'push') : undefined
  const nextStep = prStep ?? raw.find(step => step.state !== 'done')
  const steps = raw.map(step => ({ ...step, isNext: step === nextStep }))
  const branchHint = progress.branch !== null && progress.ticket !== null && progress.branch !== progress.ticket ? progress.branch : null
  const extraTickets = Math.max(0, ticketCount - 1)
  const base = { steps, isIdle, branchHint, extraTickets, isTicketMissing: false }

  if (isIdle && prStep === undefined) {
    return { ...base, isComplete: false, action: { text: '', tone: 'neutral', prompt: '' } }
  }
  if (parts.tickets && !isIdle && progress.ticket === null && !isShipped && prStep === undefined) {
    return {
      ...base,
      isTicketMissing: true,
      isComplete: false,
      action: {
        text: pr === null ? say.action.createTicket : say.action.assignTicket,
        tone: 'warning',
        prompt: pr === null ? say.prompt.createTicket : say.prompt.assignTicket(pr.number),
      },
    }
  }
  const following = nextStep
  if (following === undefined) {
    return { ...base, isComplete: true, action: { text: say.action.done, tone: 'success', prompt: '' } }
  }
  let text = say.steps.verb[following.kind][following.state] ?? following.label
  let prompt = following.state === 'failed' ? say.prompt.repair : say.prompt.step[following.kind]
  if (following.kind === 'note' && note.firstOpen !== null) {
    // The number is already on the left; it only counts when several tickets can be open.
    if (ticketCount > 1) {
      text = say.action.comment(note.firstOpen)
    }
    prompt = say.prompt.comment(note.firstOpen)
  }
  if (following.kind === 'push' && pr !== null) {
    if (pr.state === 'closed') {
      text = say.action.prClosed
      prompt = say.prompt.prClosed(pr.number)
    } else if (pr.state === 'merged') {
      text = say.action.newPr
      prompt = say.prompt.prMerged(pr.number)
    } else if (following.state !== 'failed') {
      // The PR is fine, only the push is missing here.
    } else if (pr.state === 'conflict') {
      text = say.action.conflict
      prompt = say.prompt.prConflict(pr.number)
    } else if (pr.checks === 'fail') {
      text = say.action.red
      prompt = say.prompt.prRed(pr.number)
    } else if (pr.state === 'changes') {
      text = say.action.changes
      prompt = say.prompt.prChanges(pr.number)
    } else if (pr.state === 'blocked') {
      text = say.action.blocked
      prompt = say.prompt.prBlocked(pr.number)
    }
  }
  let tone = toneOf(following.state)
  const need = mergeNeed(pr)
  if (following.kind === 'merge' && pr !== null && need !== null) {
    text = say.merge.action[need]
    prompt = say.merge.prompt[need](pr.number)
    tone = need === 'review' ? 'warning' : tone
  }
  if (following.state === 'running') {
    prompt = ''
  }
  return { ...base, isComplete: false, action: { text, tone, prompt } }
}

// ---------- Width ----------

/**
 * full: ticket, steps with names, action.
 * dots: ticket, steps as dots only, action.
 * narrow: steps as dots and action.
 */
export type Density = 'full' | 'dots' | 'narrow'

const GAP = 2
const ICON = 2
/** Padding of the button on the right. */
const INSERT = 3
/** Arrow between two steps, including spacing. */
const SEPARATOR = 4

function widthOf(view: View, ticket: string, density: Density, extra: number): number {
  const action = view.action.text.length + (view.action.prompt === '' ? 0 : INSERT)
  const ticketWidth =
    density === 'narrow'
      ? 0
      : ICON + ticket.length + (view.branchHint === null ? 0 : view.branchHint.length + 8) + extra + GAP
  if (view.isComplete || view.isIdle) {
    return ticketWidth + action + 2
  }
  const steps =
    density === 'full'
      ? view.steps.reduce((sum, step) => sum + ICON + 1 + step.label.length, 0) + (view.steps.length - 1) * SEPARATOR
      : view.steps.length * ICON + (view.steps.length - 1)
  return ticketWidth + steps + GAP + action
}

/**
 * `extra`: further cells next to the ticket, such as the PR badge.
 * Desktop: icons are 16 px, gaps are wider than a cell and the font is
 * proportional; with this allowance the row stays on a single line.
 */
const DESKTOP_FACTOR = 1.0

/** The most detailed level that fits into `columns` cells; otherwise the most compact. */
export function densityFor(view: View, ticket: string, columns: number, isDesktop = false, extra = 0): Density {
  const order: Density[] = ['full', 'dots', 'narrow']
  const factor = isDesktop ? DESKTOP_FACTOR : 1
  return order.find(density => widthOf(view, ticket, density, extra) * factor <= columns) ?? 'narrow'
}

const TITLE_MIN = 12
const TITLE_MAX = 80
/** A title character takes about 0.87 cells on the desktop (measured), with some margin. */
const DESKTOP_CHAR = 0.9
/** Border and spacing of the title button. */
const TITLE_CHROME = 6

/** Characters the title gets at the chosen level; 0: no room. It only takes what is left. */
export function titleRoom(view: View, ticket: string, columns: number, density: Density, extra: number, isDesktop = false): number {
  const cells = density === 'narrow' ? 0 : Math.floor(columns - widthOf(view, ticket, density, extra) - TITLE_CHROME)
  const room = Math.floor(cells / (isDesktop ? DESKTOP_CHAR : 1))
  return room < TITLE_MIN ? 0 : Math.min(room, TITLE_MAX)
}
