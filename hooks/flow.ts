// "Now" and "up next", each as one word with an icon. Pure rules without $.

import type { ActKind, Last, Progress } from '../types'
import { ACTS, wordsOf } from './acts'
import type { FlowIcon } from './badges'
import { t } from './i18n'
import { mergeNeed } from './layout'
import type { MergeNeed, StepKind, View } from './layout'
import type { StepState } from './track'

export type FlowTone = 'active' | 'done' | 'failed' | 'next' | 'missing'
/** Mark for the outcome; null if there is none (implementation, done). */
export type FlowMark = 'running' | 'done' | 'failed' | 'blocked' | 'waiting' | null
export type FlowItem = { icon: FlowIcon; word: string; tone: FlowTone; hint: string; mark?: FlowMark }
export type Flow = { now: FlowItem | null; next: FlowItem | null }

const ENDED: Record<'aborted' | 'error' | 'refusal', { icon: FlowIcon; tone: FlowTone }> = {
  aborted: { icon: 'stop', tone: 'missing' },
  error: { icon: 'alert', tone: 'failed' },
  refusal: { icon: 'alert', tone: 'failed' },
}

/** What of it the band shows: reading, searching and delegating only as long as nothing has been changed yet. */
export function activeOf(view: View, running: ActKind | null): ActKind | null {
  if (running === null) {
    return null
  }
  const { mode } = ACTS[running]
  return mode === 'edit' || (mode === 'quiet' && !view.isIdle) ? null : running
}

/** A failure that belongs to no shipping step, such as an installation. */
export function brokenOf(last: Last | null): ActKind | null {
  return last !== null && last.kind !== null && last.outcome === 'failed' && ACTS[last.kind].mode === 'keep' ? last.kind : null
}

/** An eye for the reviewer, otherwise the icon of what Git does. */
const MERGE_ICON: Record<MergeNeed, FlowIcon> = { comments: 'comment', ready: 'pr', update: 'pull', review: 'review', merge: 'merge' }

/** What to do after a problem with the PR; the PR pill says which problem. */
function prWord(progress: Progress): string {
  switch (progress.pr?.state) {
    case 'conflict':
      return t().flow.resolve
    case 'changes':
      return t().flow.address
    case 'closed':
      return t().flow.clarify
    default:
      return progress.pr?.checks === 'fail' ? t().action.fix : mergeNeed(progress.pr) === 'comments' ? t().merge.word.comments : t().flow.clarify
  }
}

/** `active`: what is running right now, from `activeOf`. `last`: the last activity, turns "Checked" into "Tested". `suggestion`: button label when it does not come from the steps (Claude, "Continue", "Start"). */
export function flowOf(view: View, progress: Progress, active: ActKind | null, suggestion: string | null, last: Last | null = null): Flow {
  const say = t()
  const suggested: FlowItem | null = suggestion === null ? null : { icon: 'go', word: suggestion, tone: 'next', hint: suggestion }
  const stepNext = (kind: StepKind, hint: string): FlowItem => {
    const need = kind === 'merge' ? mergeNeed(progress.pr) : null
    if (need !== null) {
      return { icon: MERGE_ICON[need], word: say.merge.word[need], tone: need === 'review' ? 'missing' : 'next', hint }
    }
    const isStale = view.steps.find(step => step.kind === kind)?.state === 'stale'
    return { icon: kind, word: (isStale ? say.steps.again : say.steps.next)[kind], tone: 'next', hint }
  }
  const isOpen = (state: StepState): boolean => state !== 'done' && state !== 'running'

  const detailed = (kind: StepKind): ActKind => (last !== null && last.kind !== null && ACTS[last.kind].step === kind ? last.kind : kind)

  // Running CI is shown by the mark on the PR; here only what Claude is running itself counts.
  if (active !== null) {
    const act = ACTS[active]
    const { running } = wordsOf(active)
    const index = view.steps.findIndex(step => step.kind === act.step)
    const isWaiting = act.mode === 'wait'
    const following = view.isIdle || isWaiting ? undefined : act.step === null ? view.steps.find(step => step.isNext) : view.steps.find((step, at) => at > index && isOpen(step.state))
    return {
      now: { icon: active, word: running, tone: isWaiting ? 'missing' : 'active', hint: isWaiting ? running : say.action.now(running), mark: isWaiting ? 'waiting' : 'running' },
      next: suggested ?? (following === undefined ? null : stepNext(following.kind, following.hint)),
    }
  }
  if (last !== null && last.kind === null) {
    const [word, hint] = say.flow[last.outcome]
    return { now: { ...ENDED[last.outcome], word, hint }, next: suggested }
  }
  const broken = brokenOf(last)
  if (broken !== null) {
    const word = wordsOf(broken).failed
    const hint = say.flow.failed(word)
    return { now: { icon: broken, word, tone: 'failed', hint, mark: 'failed' }, next: { icon: 'fix', word: say.action.fix, tone: 'next', hint } }
  }
  if (view.isComplete) {
    return { now: { icon: 'finish', word: say.action.done, tone: 'done', hint: say.flow.allDone }, next: suggested }
  }

  const marked = view.steps.find(step => step.isNext)
  const nextStep =
    marked?.kind === 'push' && marked.state === 'running'
      ? view.steps.find((step, at) => at > view.steps.indexOf(marked) && isOpen(step.state))
      : marked
  if (nextStep?.kind === 'push' && nextStep.state === 'failed' && progress.pr !== null) {
    return { now: null, next: { icon: 'fix', word: prWord(progress), tone: 'next', hint: view.action.text } }
  }
  // Results without their own step, and anything not allowed, stay until something new happens.
  let recent: FlowItem | null = null
  if (last !== null && last.kind !== null) {
    const { done, failed } = wordsOf(last.kind)
    if (last.outcome === 'blocked') {
      recent = { icon: last.kind, word: failed, tone: 'missing', hint: say.flow.denied(failed), mark: 'blocked' }
    } else if (last.outcome === 'done' && ACTS[last.kind].mode === 'keep') {
      recent = { icon: last.kind, word: done, tone: 'done', hint: say.flow.last(done), mark: 'done' }
    }
  }
  if (view.isIdle && nextStep?.kind === 'merge') {
    return { now: recent, next: stepNext('merge', nextStep.hint) }
  }
  if (view.isIdle) {
    return { now: recent, next: suggested }
  }
  if (nextStep?.state === 'failed') {
    const failed = detailed(nextStep.kind)
    const word = wordsOf(failed).failed
    return {
      now: { icon: failed, word, tone: 'failed', hint: say.flow.failed(word), mark: 'failed' },
      next: suggested ?? { icon: 'fix', word: say.action.fix, tone: 'next', hint: view.action.text },
    }
  }

  const lastStep = (['check', 'commit', 'push', 'note', 'journal'] as const)
    .map(kind => ({ kind, mark: progress[kind] }))
    .filter(item => item.mark !== null && item.mark.ok && item.mark.seq >= progress.lastEdit)
    .sort((a, b) => (b.mark?.seq ?? 0) - (a.mark?.seq ?? 0))[0]
  const lastKind = lastStep === undefined ? null : detailed(lastStep.kind)
  const edited = last !== null && last.kind !== null && last.outcome === 'active' ? last.kind : 'code'
  const now: FlowItem =
    recent ??
    (lastKind === null
      ? { icon: edited, word: wordsOf(edited).running, tone: 'active', hint: say.flow.unchecked(wordsOf(edited).running) }
      : { icon: lastKind, word: wordsOf(lastKind).done, tone: 'done', hint: say.flow.last(wordsOf(lastKind).done), mark: 'done' })
  if (suggested !== null) {
    return { now, next: suggested }
  }
  if (view.isTicketMissing) {
    return { now, next: { icon: 'ticket', word: say.flow.ticket, tone: 'missing', hint: view.action.text } }
  }
  if (nextStep === undefined) {
    return { now, next: null }
  }
  const isNewPr = nextStep.kind === 'push' && progress.pr?.state === 'merged'
  return { now, next: isNewPr ? { icon: 'push', word: say.flow.newPr, tone: 'next', hint: view.action.text } : stepNext(nextStep.kind, view.action.text) }
}
